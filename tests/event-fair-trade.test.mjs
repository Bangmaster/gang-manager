import test from 'node:test';
import assert from 'node:assert/strict';
import {solveEventV4,validateEventV4} from '../src/eventV4Priority.mjs';
import {eventFairHistory,eventFairPlayers} from '../src/eventFairHistory.mjs';
import {startEventPreview} from '../src/eventV4PreviewController.mjs';
const ids=['D1','D2','D3','D4','A','B','Z'];
const members=ids.map(id=>({id,nazwa:id,kragEvent:1}));
function fixture(){
 const talieEvent=[12000,11000,10000,4000,3000,2000,1000].map((nagroda_amunicja,i)=>({id:'T'+(i+1),numer:i+1,nazwa:'T'+(i+1),nagroda_amunicja,karty:Array.from({length:9},(_,j)=>({nazwa:'C'+(j+1),typ:'diamentowa'}))}));
 const posiadaneEvent={},duplikatyEvent={};for(const p of ids)for(const t of talieEvent)for(const c of t.karty)posiadaneEvent[`${p}_${t.id}_${c.nazwa}`]=true;
 return {eventEpoch:'epoch',talieEvent,czlonkowie:members,posiadaneEvent,duplikatyEvent,strategy:'balanced',receiverIds:['A','B','Z'],donorIds:['D1','D2','D3','D4']};
}
const gap=(f,p,t,c)=>delete f.posiadaneEvent[`${p}_T${t}_C${c}`];
const dup=(f,p,t,c)=>f.duplikatyEvent[`${p}_T${t}_C${c}`]=true;
const gaps=(f,p,n,t=7)=>{for(let i=1;i<=n;i++)gap(f,p,t,i);};
const run=(f,waitStreak={})=>{const out=solveEventV4(f,{waitStreak});assert.deepEqual(validateEventV4(f,out.rows),out.score);return out;};
const count=(r,id)=>r.score.received.find(x=>x.memberId===id)?.count??0;
// A near circle competing with a one-card 4k closure; no circle can close yet.
function near(n=5){const f=fixture();gaps(f,'A',n);gap(f,'B',4,1);gaps(f,'B',8,6);dup(f,'D1',7,1);dup(f,'D1',4,1);if(n===6)dup(f,'D2',7,2);return f;}
test('SMART BALANCE protects 12k, 11k, 10k and any tier above 4k even with waiting history',()=>{
 for(const t of [1,2,3,4]){
  const f=fixture();if(t===4)f.talieEvent[3].nagroda_amunicja=5000;
  gaps(f,'A',5);gap(f,'B',t,1);gaps(f,'B',8,6);dup(f,'D1',7,1);dup(f,'D1',t,1);
  for(const lastRound of [false,true])for(const waiting of [{},{A:50}]){
   const r=run({...f,lastRound},waiting);assert.equal(count(r,'A'),0);assert.equal(count(r,'B'),1);assert.equal(r.score.closures[0].priority,f.talieEvent[t-1].nagroda_amunicja);
  }
 }
});
test('regression from audit: competing 11k closure plus 5→4 cannot replace 12k',()=>{
 const f=fixture();gap(f,'A',2,1);gaps(f,'A',4);gap(f,'B',1,1);gaps(f,'B',8);
 dup(f,'D1',2,1);dup(f,'D1',1,1);
 for(const waiting of [{},{A:50}]){
  const r=run(f,waiting);assert.equal(count(r,'A'),0);assert.equal(count(r,'B'),1);assert.equal(r.score.closures[0].priority,12000);
 }
});
test('SMART CIRCLE 5→4 may spend one 4k closure; final round preserves it',()=>{
 const f=near(),r=run(f);assert.equal(count(r,'A'),1);assert.equal(count(r,'B'),0);assert.equal(r.score.closures.length,0);assert.equal(r.score.sends,1);
 const fin=run({...f,lastRound:true});assert.equal(count(fin,'B'),1);assert.equal(fin.score.closures[0].priority,4000);
});
test('6→4 then four distinct donors close the entire circle next round',()=>{
 const f=near(6),r=run(f);assert.equal(count(r,'A'),2);assert.equal(r.score.sends,2);
 for(const row of r.rows)f.posiadaneEvent[`${row.receiverId}_${row.deckId}_${row.card}`]=true;
 f.duplikatyEvent={};for(let i=3;i<=6;i++)dup(f,'D'+(i-2),7,i);
 const next=run(f);assert.equal(count(next,'A'),4);assert.deepEqual(next.score.circleRecipients,['A']);
});
test('one additional prepared circle cannot spend two low-tier closures',()=>{
 const f=near(6);gap(f,'Z',5,1);gaps(f,'Z',8,6);dup(f,'D2',5,1);
 const r=run(f,{A:50});assert.equal(count(r,'B'),1);assert.equal(count(r,'Z'),1);assert.equal(count(r,'A'),0);assert.deepEqual(r.score.closures.map(c=>c.priority).sort((a,b)=>b-a),[4000,3000]);
});
test('seven gaps do not activate SMART CIRCLE; 6 with one donor cannot sacrifice 4k',()=>{
 for(const f of [near(7),near(6)]){delete f.duplikatyEvent.D2_T7_C2;assert.equal(count(run(f),'B'),1);}
});
test('prepare with the best available deck combination rather than a cheap partial',()=>{
 const f=fixture();gap(f,'A',1,1);gap(f,'A',1,2);gap(f,'A',4,1);gaps(f,'A',3);dup(f,'D1',1,1);dup(f,'D2',1,2);dup(f,'D1',4,1);dup(f,'D2',7,1);
 const r=run(f);assert.equal(count(r,'A'),2);assert.equal(r.score.closures[0].priority,12000);
});
test('existing complete circle, manual requests, filters and caps prevail over preparation',()=>{
 const f=near();gap(f,'Z',3,1);dup(f,'D1',3,1);assert.deepEqual(run(f).score.circleRecipients,['Z']);
 const g=near(6);assert.equal(count(run({...g,requestedCounts:{B:1},receiveLimits:{B:1}}),'B'),1);assert.equal(count(run({...g,receiverIds:['B','Z']}),'A'),0);assert.equal(count(run({...g,receiveLimits:{A:1}}),'B'),1);
});
test('historical waiting wins comparable partial opportunities, not a 12000 closure',()=>{
 const f=fixture();gaps(f,'A',9);gaps(f,'Z',9);dup(f,'D1',7,1);const neutral=run(f);assert.equal(neutral.score.sends,1);
 const r=run(f,{Z:3});assert.equal(count(r,'Z'),1);
 gap(f,'B',1,1);gaps(f,'B',8,6);dup(f,'D1',1,1);assert.equal(count(run(f,{Z:3}),'B'),1);
});
test('waiting may exchange an equivalent high-tier closure, never reduce the tier count',()=>{
 const f=fixture();for(const id of ['A','Z']){gap(f,id,2,1);gaps(f,id,8,7);}
 dup(f,'D1',2,1);const neutral=run(f),waiting=neutral.rows[0].receiverId==='A'?'Z':'A';
 const r=run(f,{[waiting]:3});assert.equal(r.rows[0].receiverId,waiting);
 assert.deepEqual(r.score.closedByPriority,neutral.score.closedByPriority);assert.equal(r.score.sends,neutral.score.sends);assert.equal(r.score.receivers,neutral.score.receivers);
});
test('waiting may exchange equivalent 5→4 preparations without changing strategic results',()=>{
 const f=fixture();for(const id of ['A','Z'])gaps(f,id,5);dup(f,'D1',7,1);
 const neutral=run(f),waiting=neutral.rows[0].receiverId==='A'?'Z':'A',r=run(f,{[waiting]:3});
 assert.equal(r.rows[0].receiverId,waiting);assert.deepEqual(r.score.closedByPriority,neutral.score.closedByPriority);assert.equal(r.score.sends,1);assert.equal(r.score.receivers,1);
});
test('MAX PROFIT and FAIR PLAY ignore waiting; same output with or without history',()=>{
 for(const strategy of ['max-profit','fair-play']){const f={...near(6),strategy};assert.deepEqual(run(f,{A:5}),run(f));}
});
const start=Date.UTC(2026,11,1),now=start+1000000,source={seasonId:'season',seasonStart:start,now,walki:[],ready:true};
const approval=id=>({memberId:id,nickname:id,since:start,seasonId:'season',seasonStart:start});
function row(id,at,receiver,confirmed=true){return {idRozpiski:id,data:new Date(at).toISOString(),typWymiany:'event',algorytm:'event-v4',eventEpoch:'epoch',seasonId:'season',powodZamkniecia:'zamkniecie_niepelnej',eventPolicy:{receiverIds:['A','B','Z']},wymiany:[{rowId:'D1',donorId:'D1',receiverId:receiver,deckId:'T1',od:'D1',do:receiver,karta:'C1'},{rowId:'D2',donorId:'D2',receiverId:'B',deckId:'T2',od:'D2',do:'B',karta:'C1'}],potwierdzone:{D1:confirmed,D2:true},potwierdzonychCount:confirmed?2:1,lacznieWymian:2};}
const historyArgs={ready:true,source,members,approvals:['A','B','Z'].map(approval),eventEpoch:'epoch'};
test('history uses only confirmed sends, latest streak, same epoch, archive dedup, excludes active',()=>{
 const r1=row('a',start+1000,'A'),r2=row('b',start+2000,'A',false),r3=row('c',start+3000,'Z');
 const result=eventFairHistory({...historyArgs,history:[r3,r2,r1,structuredClone(r2),{...row('old',start+500,'Z'),eventEpoch:'old'},row('active',start+4000,'A')],activeId:'active'});
 assert.equal(result.ready,true);assert.equal(result.rounds,3);assert.deepEqual({...result.waitStreak},{A:2,B:0,Z:0});
});
test('history does not credit unverified, new, excluded members or unread cache',()=>{
 const r=row('a',start+1000,'B');r.eventPolicy.receiverIds=['B','Z'];
 const result=eventFairHistory({...historyArgs,history:[r],approvals:[approval('A'),{...approval('Z'),since:start+2000}]});assert.deepEqual({...result.waitStreak},{});
 assert.equal(eventFairHistory({...historyArgs,history:[r],ready:false}).ready,false);
});
test('history conflicting duplicate, malformed confirmations and unknown identity neutralize',()=>{
 const r=row('a',start+1000,'A');for(const history of [[r,{...r,potwierdzone:{D1:false,D2:true},potwierdzonychCount:1}],[{...r,potwierdzone:{D1:'true',D2:true}}],[{...r,wymiany:[{...r.wymiany[0],do:'Other'},r.wymiany[1]]}]])assert.equal(eventFairHistory({...historyArgs,history}).ready,false);
});
test('current availability honors filters, not inference about previous rounds',()=>{
 const f=near(6);assert.deepEqual(eventFairPlayers(f).find(p=>p.id==='A'),{id:'A',missing:6,available:2});assert.equal(eventFairPlayers({...f,donorIds:[]}).find(p=>p.id==='A').available,0);
});
test('controller transfers only derived history to balanced worker; retains independent legality validation',async()=>{
 const f=fixture();gaps(f,'A',9);gaps(f,'Z',9);dup(f,'D1',7,1);let captured;
 const workerFactory=()=>({terminate(){},postMessage(msg){captured=msg;this.onmessage({data:{type:'result',result:solveEventV4(msg.input,{maxStates:msg.maxStates,waitStreak:msg.waitStreak})}});}});
 const result=await startEventPreview(f,{workerFactory,waitStreak:{Z:3}}).promise;assert.equal(result.status,'done');assert.deepEqual(captured.waitStreak,{Z:3});assert.equal(result.result.rows[0].receiverId,'Z');
});
