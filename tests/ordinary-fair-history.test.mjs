import test from 'node:test';
import assert from 'node:assert/strict';
import {ordinaryRoundMeta,ordinaryFairHistory,ordinaryTableRows} from '../src/ordinaryFairHistory.mjs';

const members=[{id:1,nazwa:'A'},{id:2,nazwa:'B'},{id:3,nazwa:'C'}];
const season={id:'s1',start:1000};
const meta=(ids=['1','2','3'],s=season)=>({v:1,seasonId:s.id,seasonStart:s.start,receivers:ids.map(id=>({id,nick:members[id-1].nazwa}))});
const round=(n,got,{kind='złote',confirmed=true,fairRound=meta(),...rest}={})=>({id:n*10000,idRozpiski:'r'+n,data:new Date(n*10000).toISOString(),typWymiany:kind,
 wymiany:got.map((to,i)=>({od:'D'+i,do:to})),potwierdzone:Object.fromEntries(got.map((_,i)=>['D'+i,confirmed])),...(fairRound?{fairRound}:{}),...rest});
const run=(history,extra={})=>ordinaryFairHistory({history,ready:true,members,season,kind:'złote',...extra});
const streaks=r=>({...r.waitStreak});

test('counts rounds without a confirmed card, per member',()=>{
 const r=run([round(2,['A']),round(1,['A','B'])]);
 assert.equal(r.rounds,2);assert.deepEqual(streaks(r),{1:0,2:1,3:2});
});
test('gold and diamond are counted separately',()=>{
 const history=[round(1,['A']),round(2,['B'],{kind:'diamentowe'})];
 assert.deepEqual(streaks(run(history)),{1:0,2:1,3:1});
 assert.deepEqual(streaks(run(history,{kind:'diamentowe'})),{1:1,2:0,3:1});
});
test('unconfirmed send is not a received card; round without any confirmation is skipped',()=>{
 assert.deepEqual(streaks(run([round(1,['A','B'],{potwierdzone:{D0:true,D1:false}})])),{1:0,2:1,3:1});
 const none=run([round(1,['A'],{confirmed:false})]);
 assert.equal(none.rounds,0);assert.deepEqual(streaks(none),{});assert.match(none.reason,/Brak zakończonych/);
});
const war=(at,...names)=>({data:new Date(at).toISOString(),gracze:names.map(nazwa=>({nazwa}))});
test('old rounds are counted from nicknames and marked as estimates',()=>{
 const old={fairRound:null};
 const r=run([round(1,['A'],old),round(2,['B'],old)],{walki:[war(2000,'A','B','C')]});
 assert.equal(r.rounds,2);assert.equal(r.estimatedRounds,2);assert.equal(r.since,10000);
 assert.deepEqual(streaks(r),{1:1,2:0,3:2});
 assert.deepEqual({...r.estimated},{1:true,3:true});
});
test('old rounds are not counted before the first trace of a member',()=>{
 const old={fairRound:null},history=[round(1,['A'],old),round(2,['A'],old)];
 assert.deepEqual(streaks(run(history,{walki:[war(2000,'A','B'),war(15000,'C')]})),{1:0,2:2,3:1});
 assert.deepEqual(streaks(run(history)),{1:0},'no trace at all means no history');
 assert.deepEqual(streaks(run(history,{walki:[war(500,'C')]})),{1:0},'previous season is not a trace');
});
test('date-only war entry is a valid trace',()=>{
 assert.deepEqual(streaks(run([round(1,['A'],{fairRound:null})],{season:{id:'s1',start:null},walki:[{data:'1970-01-01',gracze:[{nazwa:'C'}]}]})),{1:0,3:1});
});
const day=n=>Date.UTC(2026,11,n),back=day(30);
const roster=[{id:1,nazwa:'A'},{id:back,nazwa:'Wraca'}],dec={id:'s1',start:day(1)};
const old=(d,to,rest={})=>round(day(d)/10000,[to],{fairRound:null,...rest});
const returning=(history,extra={})=>run(history,{members:roster,season:dec,...extra}).waitStreak[back];
test('a member who left and came back starts from zero despite old battles and exchanges',()=>{
 const walki=[war(day(2),'A','Wraca')],before=[3,5,7,9,11,13,15,17].map(d=>old(d,'A'));
 assert.equal(returning([...before,old(4,'Wraca')],{walki}),0);
 assert.equal(returning([...before,old(31,'A')],{walki}),1);
 assert.equal(returning([...before,old(31,'A'),old(32,'A')],{walki}),2);
 assert.equal(returning([...before,old(31,'A'),old(32,'Wraca')],{walki}),0);
 assert.equal(run(before,{members:roster,season:dec,walki}).waitStreak[1],0,'others are unchanged');
});
test('a new member without any trace starts from zero, then counts saved rounds',()=>{
 const fairRound={v:1,seasonId:'s1',seasonStart:day(1),receivers:roster.map(p=>({id:String(p.id),nick:p.nazwa}))};
 assert.equal(returning([]),0);
 assert.equal(returning([old(3,'A')]),0);
 assert.equal(returning([old(3,'A'),old(31,'A',{fairRound})]),1);
});
test('new member is not given a zero when evidence after joining is unclear',()=>{
 assert.equal(returning([old(31,'A')]),undefined,'no trace before an estimated round');
 assert.equal(returning([old(31,'A',{potwierdzone:'x'})]),undefined,'unreadable round after joining');
 assert.equal(returning([old(29,'A',{potwierdzone:'x'})]),0,'unreadable round before joining');
});
test('old entry without plan ID is still counted',()=>{
 const r=run([round(1,['A'],{fairRound:null,idRozpiski:undefined})],{walki:[war(2000,'B')]});
 assert.equal(r.rounds,1);assert.deepEqual(streaks(r),{1:0,2:1});
});
test('old confirmation key with different letter case still counts as received',()=>{
 const r=run([round(1,['a'],{fairRound:null,potwierdzone:{d0:true}})],{walki:[war(2000,'A')]});
 assert.deepEqual(streaks(r),{1:0});
});
test('a broken round restarts counting after it',()=>{
 const r=run([round(1,[]),round(2,['B'],{potwierdzone:'x'}),round(3,['A'])]);
 assert.equal(r.rounds,1);assert.deepEqual(streaks(r),{1:0,2:1,3:1});
 assert.equal(run([round(1,['A']),round(2,['B'],{kind:'?'})]).rounds,0);
});
test('other season, before season start, other kind, event and active round are ignored',()=>{
 const r=run([round(1,['A']),round(2,['B'],{fairRound:meta(undefined,{id:'old',start:1000})}),round(3,['B'],{kind:'event'}),round(4,['C'])],{activeId:'r4'});
 assert.equal(r.rounds,1);assert.deepEqual(streaks(r),{1:0,2:1,3:1});
 assert.equal(run([round(1,['A'])],{season:{id:'s1',start:99999}}).rounds,0);
});
test('excluded member does not collect waiting rounds; changed nickname is not carried over',()=>{
 assert.deepEqual(streaks(run([round(1,['A'],{fairRound:meta(['1','2'])})])),{1:0,2:1});
 const renamed=[{id:1,nazwa:'A'},{id:2,nazwa:'Nowy'},{id:3,nazwa:'C'}];
 assert.deepEqual(streaks(run([round(1,['A'])],{members:renamed})),{1:0,3:1});
});
test('duplicates count once, conflicting copies and missing source are neutral',()=>{
 assert.equal(run([round(1,['A']),round(1,['A'])]).rounds,1);
 assert.equal(run([round(1,['A']),round(1,['B'])]).ready,false);
 assert.equal(run([],{ready:false}).ready,false);
 assert.equal(run([],{season:null}).ready,false);
 assert.equal(run(null).ready,false);
});
test('legacy season without start date works',()=>{
 const legacy={id:'legacy',start:null};
 assert.equal(run([round(1,['A'],{fairRound:meta(undefined,legacy)})],{season:legacy}).rounds,1);
});

const deck={id:'t',karty:[...Array.from({length:6},(_,i)=>({nazwa:'g'+i,typ:'złota'})),...Array.from({length:3},(_,i)=>({nazwa:'d'+i,typ:'diamentowa'}))]};
const owned=(p,missing)=>Object.fromEntries(deck.karty.filter(c=>!missing.includes(c.nazwa)).map(c=>[`${p}_t_${c.nazwa}`,true]));
test('round data lists only members who can receive this kind',()=>{
 const data={czlonkowie:members,talie:[deck],posiadane:{...owned(1,['g0']),...owned(2,['d0']),...owned(3,['g1'])}};
 const m=ordinaryRoundMeta({kind:'złote',season,data});
 assert.deepEqual(m.receivers.map(r=>r.id),['1','3']);
 assert.deepEqual(ordinaryRoundMeta({kind:'złote',season,data,policy:{receiverIds:['1','2','3'],receiveLimits:{3:0}}}).receivers.map(r=>r.id),['1']);
 assert.equal(ordinaryRoundMeta({kind:'event',season,data}),null);
 assert.equal(ordinaryRoundMeta({kind:'złote',season:null,data}),null);
 assert.equal(ordinaryRoundMeta({kind:'złote',season,data:{...data,czlonkowie:[members[0],members[0]]}}),null);
});
test('table rows follow EVENT V4: skipped or nearly complete, longest waiting first',()=>{
 const five=['g0','g1','g2','g3','d0'];
 const posiadane={...owned(1,five),...owned(2,['d0','d1']),...owned(3,[])};
 const duplikaty={'3_t_g0':true,'3_t_g1':true,'3_t_d0':true};
 const input={allDecks:[{...deck,nazwa:'T'}],allMembers:members,params:{posiadane,duplikaty},policy:null};
 const pick=(kind,waitStreak)=>ordinaryTableRows({input,kind,waitStreak}).map(r=>[r.id,r.missing,r.available,r.streak,r.near]);
 // Gold: only member 1 misses gold among the skipped or nearly complete.
 assert.deepEqual(pick('złote',{2:4}),[['1',5,2,null,true]]);
 // Diamond: longest waiting first; member 1 stays as 5 cards from a circle.
 assert.deepEqual(pick('diamentowe',{2:4}),[['2',2,1,4,false],['1',5,1,null,true]]);
 // A member who just received and is not near a circle is not listed.
 assert.deepEqual(pick('diamentowe',{2:0}),[['1',5,1,null,true]]);
});
