import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exchangeRowSignature,exchangeRowCounts,analyticsPlan,analyticsComparison,analyticsDiagnostics,exchangeAnalyticsRequest,captureExchangeAfterCommit,finalizeExchangeAfterCommit} from '../src/exchangeIntelligenceCapture.mjs';
import {analyticsEnabled,validAnalyticsOrigin,makeAnalyticsSession,readAnalyticsSession,analyticsCookie,ORIGIN} from '../server/exchangeIntelligenceSession.mjs';
import {captureArchiveRecord,closeArchiveRecord,findClosedRound,publicArchiveRecord,parseExchangeHistory,ARCHIVE_COLLECTION} from '../server/exchangeIntelligenceArchive.mjs';
import {createExchangeArchiveService} from '../server/exchangeIntelligenceService.mjs';
import {createExchangeHttpHandler} from '../server/exchangeIntelligenceHttp.mjs';
const date='2026-01-02T00:00:00.000Z',at=Date.parse(date),roundId='round123';
const rows=[{od:'Synthetic A',do:'Synthetic B',talia:'Deck',karta:'Card1'},{od:'Synthetic C',do:'Synthetic B',talia:'Deck',karta:'Card2'}];
const makeActive=(extra={})=>({idRozpiski:roundId,data:date,typWymiany:'diamentowe',algorytm:'v4',wersjaRozpiski:0,wymiany:rows,replacementPolicy:{strategy:'balanced'},...extra});
const season={aktywny:'season1',rozpoczeto:at-1000};
const hash=s=>createHash('sha256').update(s).digest('hex');
const digest=hash(exchangeRowSignature(rows));
const plan={sends:2,receivers:1,maxReceived:2,decks:1,circles:0,prepared:1,ammo:7000};
const cmp={v1:{...plan,ammo:4000},v4:plan};
const body={action:'capture',roundId,digest,buildId:'build-1',telemetry:{algorithm:'v4',plan,comparison:cmp}};
const final=(extra={})=>({...makeActive(),id:at+86400000,powodZamkniecia:'zamkniecie',potwierdzone:{'Synthetic A':true},...extra});
const secret='ab'.repeat(32),env={VERCEL_ENV:'production',EXCHANGE_INTELLIGENCE_ENABLED:'1',EXCHANGE_INTELLIGENCE_SECRET:secret};
test('separate session opt-in, origin, admin and deputy; no preview',()=>{
 assert.equal(analyticsEnabled(env),true);assert.equal(analyticsEnabled({...env,VERCEL_ENV:'preview'}),false);assert.equal(analyticsEnabled({...env,EXCHANGE_INTELLIGENCE_SECRET:'weak'}),false);
 assert.equal(analyticsEnabled({...env,EXCHANGE_INTELLIGENCE_ENABLED:'0'}),false);
 assert.equal(validAnalyticsOrigin({headers:{origin:ORIGIN}}),true);assert.equal(validAnalyticsOrigin({headers:{origin:'https://example.test'}}),false);
 assert.equal(makeAnalyticsSession('czlonek',secret,at),null);
 for(const role of ['admin','zastepca']){const cookie=analyticsCookie(makeAnalyticsSession(role,secret,at));assert.match(cookie,/Secure; HttpOnly; SameSite=Strict/);assert.equal(readAnalyticsSession(cookie,secret,at+1),role);}
});
test('forged, expired, duplicated and rotated cookie rejected',()=>{
 const token=makeAnalyticsSession('admin',secret,at),cookie=analyticsCookie(token);
 assert.equal(readAnalyticsSession(cookie,secret,at+7*24*3600000),null);
 assert.equal(readAnalyticsSession(cookie,secret,at-1),null);
 assert.equal(readAnalyticsSession(cookie,'cd'.repeat(32),at+1),null);
 assert.equal(readAnalyticsSession(analyticsCookie(token.slice(0,-1)+(token.endsWith('A')?'B':'A')),secret,at+1),null);
 assert.equal(readAnalyticsSession(cookie+'; '+cookie,secret,at+1),null);
 assert.match(analyticsCookie(null),/Max-Age=0/);
});
test('row binding and count validation',()=>{
 assert.deepEqual(exchangeRowCounts(exchangeRowSignature(rows)),{sends:2,receivers:1,maxReceived:2});
 assert.throws(()=>exchangeRowSignature([rows[0],{...rows[1],od:rows[0].od}]));
 assert.throws(()=>exchangeRowSignature([rows[0],{...rows[1],karta:rows[0].karta}]));
 assert.throws(()=>exchangeRowSignature([{od:'A',do:'A',talia:'T',karta:'K'}]));
});
test('event priority is not ammo; legacy missing awards not zero',()=>{
 const report={sends:2,receivers:1,maxReceived:2,circles:0,closures:[{}],players:[{total:63,before:57,after:59}],knownAmmo:7000,unknownAmmo:false};
 assert.deepEqual(analyticsPlan(report,'event'),{...plan,ammo:null});
 assert.equal(analyticsPlan({...report,unknownAmmo:true},'diamentowe').ammo,null);
 assert.equal(analyticsPlan(null,'event'),null);
 assert.equal(analyticsComparison(report,null,'event'),null);
});
test('capture binds committed ID, revision, row digest; persists no raw names or cards',()=>{
 const record=captureArchiveRecord(makeActive(),season,body);
 assert.deepEqual(record.comparison,cmp);assert.equal(record.seasonId,'season1');
 assert.equal(record.algorithm,'v4');assert.equal(record.plan.ammo,7000);
 assert.doesNotMatch(JSON.stringify(record),/Synthetic|Card1|Deck"/);
 assert.equal(captureArchiveRecord(makeActive({wersjaRozpiski:1}),season,body),null);
 assert.equal(captureArchiveRecord(makeActive({idRozpiski:'other'}),season,body),null);
 assert.equal(captureArchiveRecord(makeActive({wymiany:rows.slice(0,1)}),season,body),null);
});
test('legacy records counts only, unbound client metrics ignored',()=>{
 const a=captureArchiveRecord(makeActive({algorytm:undefined}),season,{...body,telemetry:{algorithm:'v3',plan,comparison:cmp}});
 assert.equal(a.algorithm,'v3');assert.equal(a.plan.sends,2);assert.equal(a.plan.ammo,null);assert.equal(a.comparison,null);
 const b=captureArchiveRecord(makeActive(),season,{...body,telemetry:{plan:{...plan,sends:3},comparison:cmp}});
 assert.equal(b.plan.ammo,null);assert.equal(b.comparison,null);
});
test('event binding uses IDs and preserves no AMMO',()=>{
 const input=[{donorId:'d',receiverId:'p',deckId:'t',card:'K'}];
 const eventRows=[{...input[0],od:'D',do:'P',talia:'T',karta:'K'}];delete eventRows[0].card;
 const a=makeActive({typWymiany:'event',algorytm:'event-v4',eventEpoch:'ep1',seasonId:'s1',wymiany:eventRows});
 const eventPlan={sends:1,receivers:1,maxReceived:1,decks:1,circles:0,prepared:0,ammo:null};
 const rec=captureArchiveRecord(a,season,{roundId,digest:hash(exchangeRowSignature(input,true)),telemetry:{plan:eventPlan,comparison:{v1:eventPlan,v4:eventPlan}}});
 assert.equal(rec.eventEpoch,'ep1');assert.equal(rec.plan.ammo,null);assert.deepEqual(rec.comparison.v4,eventPlan);
});
test('manual archival copy or still active is not final; duplicated final excluded',()=>{
 const row=final(),copy={...row,powodZamkniecia:undefined};
 assert.equal(findClosedRound([copy],null,roundId),null);
 assert.equal(findClosedRound([row],makeActive(),roundId),null);
 assert.equal(findClosedRound([row,row],null,roundId),null);
 assert.equal(findClosedRound([copy,row],null,roundId),row);
});
test('closure protects original plan and distinguishes final unconfirmed and unknown',()=>{
 const captured=captureArchiveRecord(makeActive(),season,body);
 const row=final({wymiany:[rows[0]],potwierdzone:{'Synthetic A':true,'synthetic a':true}});
 const closed=closeArchiveRecord(captured,row);assert.deepEqual(closed.plan,plan);assert.deepEqual(closed.final,{sends:1,confirmed:0,unknown:1});
 assert.equal(closeArchiveRecord(closed,row),closed);
 assert.equal(closeArchiveRecord(closed,final()),null);
 assert.equal(closeArchiveRecord({...captured,roundId:'different'},row),null);
});
test('closure without capture has unknown plan and no invented comparison',()=>{
 const result=closeArchiveRecord(null,final());assert.equal(result.plan,null);assert.equal(result.comparison,null);
 assert.deepEqual(result.final,{sends:2,confirmed:1,unknown:0});
 assert.equal(publicArchiveRecord({...result,private:'secret'}).private,undefined);
 assert.equal(parseExchangeHistory('not json'),null);
});
test('client analytics fetch rejects noncanonical origin, and failure is a result not exception',async()=>{
 let calls=0;const fail=async()=>{calls++;throw Error('offline');};
 assert.deepEqual(await exchangeAnalyticsRequest({action:'list'},{origin:'http://localhost',fetcher:fail}),{ok:false,code:'unavailable'});
 assert.equal(calls,0);
 assert.deepEqual(await exchangeAnalyticsRequest({action:'list'},{origin:ORIGIN,fetcher:fail}),{ok:false,code:'unavailable'});
 assert.equal(calls,1);
});
function mockDb(initial){
 const values=new Map(Object.entries(initial)),writes=[];
 const get=path=>({id:path.split('/').pop(),exists:values.has(path),data:()=>values.get(path)});
 const ref=path=>({path,get:async()=>get(path)});
 const db={doc:ref,collection:path=>({doc:id=>ref(path+'/'+id),orderBy:()=>({limit:n=>({get:async()=>({docs:[...values.keys()].filter(k=>k.startsWith(path+'/')).map(get).sort((a,b)=>b.data().publishedAt-a.data().publishedAt).slice(0,n)})})})}),
  runTransaction:async fn=>{const pending=[];const tx={get:async r=>get(r.path),create:(r,v)=>{if(values.has(r.path))throw Error('exists');pending.push([r.path,v]);},set:(r,v)=>pending.push([r.path,v])};const out=await fn(tx);for(const [p,v] of pending){writes.push(p);values.set(p,v);}return out;}};
 return {db,values,writes};
}
const init=()=>mockDb({'gang/main':{aktywnaWymiana:makeActive()},'gang/porownanie_sezony':season,'gang/historia':{historia:'[]'}});
test('archive service capture and close idempotent and only writes separate collection',async()=>{
 const {db,values,writes}=init(),service=createExchangeArchiveService(db,'a'.repeat(40));
 assert.equal((await service.perform(body)).ok,true);
 assert.equal((await service.perform(body)).ok,true);
 assert.equal(writes.length,1);
 assert.equal((await service.perform({action:'close',roundId})).ok,false);
 values.set('gang/main',{aktywnaWymiana:null});values.set('gang/historia',{historia:JSON.stringify([final()])});
 assert.equal((await service.perform({action:'close',roundId})).ok,true);
 assert.equal((await service.perform({action:'close',roundId})).ok,true);
 assert.equal(writes.length,2);assert.ok(writes.every(p=>p===ARCHIVE_COLLECTION+'/'+roundId));
 const list=await service.perform({action:'list'});assert.equal(list.records[0].final.confirmed,1);
 assert.equal(list.records[0].plan.ammo,7000);assert.equal(list.recentUntracked,0);
});
test('missed close reconciled on panel read, never refills unknown historic plans',async()=>{
 const {db,values,writes}=init(),service=createExchangeArchiveService(db);
 await service.perform(body);values.set('gang/main',{aktywnaWymiana:null});
 const old=final({idRozpiski:'old-round',id:at+1000});values.set('gang/historia',{historia:JSON.stringify([final(),old])});
 const list=await service.perform({action:'list'});
 assert.equal(list.records[0].final.confirmed,1);assert.equal(list.recentUntracked,0);assert.equal(list.recovered,1);assert.equal(writes.length,3);
 const recovered=list.records.find(r=>r.roundId==='old-round');assert.equal(recovered.plan,null);assert.equal(recovered.comparison,null);assert.deepEqual(recovered.details.final.loads,[2]);
 assert.equal((await service.perform({action:'list'})).recovered,0);assert.equal(writes.length,3);
});
test('reopened archived ID and conflicting final not silently overwritten',async()=>{
 const {db,values,writes}=init(),service=createExchangeArchiveService(db);
 await service.perform(body);values.set('gang/main',{aktywnaWymiana:null});values.set('gang/historia',{historia:JSON.stringify([final()])});
 await service.perform({action:'close',roundId});values.set('gang/main',{aktywnaWymiana:makeActive()});
 const list=await service.perform({action:'list'});assert.equal(list.records.length,0);assert.equal(list.rejected,1);assert.equal(writes.length,2);
 values.set('gang/main',{aktywnaWymiana:null});values.set('gang/historia',{historia:JSON.stringify([final({potwierdzone:{}})])});
 const conflict=await service.perform({action:'close',roundId});assert.equal(conflict.ok,false);assert.equal(writes.length,2);
});

test('postcommit capture is detached; denied network does not reject trade caller',async()=>{
 const originalWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
 let calls=0,resolveBoth,timer;const both=new Promise(resolve=>{resolveBoth=resolve;});
 try{
  Object.defineProperty(globalThis,'window',{value:{location:{origin:ORIGIN},crypto:globalThis.crypto,fetch:async()=>{calls++;if(calls===2)resolveBoth();throw Error('analytics network unavailable');}},configurable:true});
  assert.equal(captureExchangeAfterCommit(roundId,rows,false,body.telemetry),undefined);
  assert.equal(finalizeExchangeAfterCommit(roundId),undefined);
  assert.equal(calls,0);
  await Promise.race([both,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Detached calls not observed')),2000);})]);
  assert.equal(calls,2);
 }finally{
  clearTimeout(timer);
  if(originalWindow)Object.defineProperty(globalThis,'window',originalWindow);else delete globalThis.window;
 }
});

function response(){return {headers:{},code:0,result:null,setHeader(k,v){this.headers[k]=v;},status(c){this.code=c;return this;},json(x){this.result=x;return this;}};}
test('actual HTTP authorization denies untrusted origins, roles and preview before DB access',async()=>{
 let dbAccess=0;const getDb=()=>{dbAccess++;throw Error('must not fetch');};
 const handler=createExchangeHttpHandler({env,getDb,clock:()=>at+1});
 const call=async(headers,body={action:'list'},method='POST',h=handler)=>{const res=response();await h({method,headers,body},res);return res;};
 const standard={origin:ORIGIN,'content-type':'application/json'};
 assert.equal((await call({...standard,origin:'https://example.test'})).code,403);
 assert.equal((await call(standard,{action:'list',role:'admin',adminKey:'untrusted'})).code,401);
 assert.equal((await call({...standard,'content-type':'application/jsonBAD'})).code,415);
 assert.equal((await call({...standard,cookie:analyticsCookie(makeAnalyticsSession('admin',secret,at))},{action:'unsupported'})).code,400);
 assert.equal((await call(standard,{action:'list'},'POST',createExchangeHttpHandler({env:{...env,VERCEL_ENV:'preview'},getDb}))).code,503);
 assert.equal(dbAccess,0);
});
test('HTTP session renews after authorized capture and absolute expiry remains enforced',async()=>{
 const {db}=init();
 let now=at+6*24*3600000;
 const handler=createExchangeHttpHandler({env,getDb:()=>db,clock:()=>now});
 let token=makeAnalyticsSession('zastepca',secret,at);
 const headers={origin:ORIGIN,'content-type':'application/json',cookie:analyticsCookie(token)};
 let res=response();await handler({method:'POST',headers,body},res);
 assert.equal(res.code,200);assert.equal(res.result.ok,true);
 assert.equal(readAnalyticsSession(res.headers['Set-Cookie'],secret,at+8*24*3600000),'zastepca');
 assert.equal(readAnalyticsSession(analyticsCookie(makeAnalyticsSession('admin',secret,at+29*24*3600000,at)),secret,at+30*24*3600000),null);
 res=response();await handler({method:'POST',headers,body:{action:'logout'}},res);assert.match(res.headers['Set-Cookie'],/Max-Age=0/);
});

test('1.1 observed distribution distinguishes identical 1.0 totals, no player or card data',()=>{
 const make=loads=>loads.flatMap((n,i)=>Array.from({length:n},(_,j)=>({od:`PrivateDonor${i}-${j}`,do:`PrivateReceiver${i}`,talia:'PrivateDeck',karta:`PrivateCard${j}`})));
 const collect=loads=>{const wymiany=make(loads);return captureArchiveRecord(makeActive({wymiany}),season,{roundId,digest:hash(exchangeRowSignature(wymiany))});};
 const a=collect([4,4,1,1]),b=collect([4,2,2,2]);assert.deepEqual(a.plan,b.plan);
 assert.deepEqual(a.details.plan.loads,[4,4,1,1]);assert.deepEqual(b.details.plan.loads,[4,2,2,2]);
 assert.doesNotMatch(JSON.stringify([a,b]),/PrivateDonor|PrivateReceiver|PrivateDeck|PrivateCard/);
 assert.equal(a.details.plan.targets,null);assert.equal(a.details.plan.previewTiers,null);assert.equal(a.schema,2);
});
test('1.1 guarded ordinary targets are observed via roster; zeros, partial and unserved kept distinct',()=>{
 const members=[{id:'a',nazwa:'Synthetic A'},{id:'b',nazwa:'Synthetic B'},{id:'c',nazwa:'Synthetic C'},{id:'d',nazwa:'Synthetic D'},{id:'e',nazwa:'Synthetic E'}];
 const policy={strategy:'balanced',donorIds:['a','c'],receiverIds:['b','d','e'],requestedCounts:{b:3,d:2,e:0}};
 const source=makeActive({replacementPolicy:policy});
 const a=captureArchiveRecord(source,season,{...body,members});
 assert.deepEqual(a.details.plan.targets,{players:2,cards:5,fulfilled:0,allocated:2,zeroLimits:1});
 assert.equal(a.details.plan.scope.allowedDonors,2);assert.equal(a.details.plan.scope.allowedReceivers,3);
 const empty=captureArchiveRecord({...source,replacementPolicy:{...policy,requestedCounts:{}}},season,{...body,members});assert.deepEqual(empty.details.plan.targets,{players:0,cards:0,fulfilled:0,allocated:0,zeroLimits:0});
 assert.equal(captureArchiveRecord(source,season,{...body,members:[...members,{id:'x',nazwa:'Synthetic B'}]}).details.plan.targets,null);
 assert.equal(captureArchiveRecord(source,season,body).details.plan.targets,null);
});
test('1.1 paired previews are anonymous, aligned to observed distribution and manual totals',()=>{
 const members=[{id:'a',nazwa:'Synthetic A'},{id:'b',nazwa:'Synthetic B'},{id:'c',nazwa:'Synthetic C'}];
 const policy={strategy:'balanced',donorIds:['a','c'],receiverIds:['b'],requestedCounts:{b:2}};
 const report=ammo=>({sends:2,receivers:1,maxReceived:2,circles:0,closures:[{}],players:[{id:'b',cards:[{},{}],total:63,before:57,after:59}],knownAmmo:ammo,unknownAmmo:false});
 const details=analyticsDiagnostics(report(4000),report(7000),'v4','diamentowe',policy.requestedCounts);
 const a=captureArchiveRecord(makeActive({replacementPolicy:policy}),season,{...body,members,telemetry:{...body.telemetry,details}});
 assert.deepEqual(a.details.plan.targets,{players:1,cards:2,fulfilled:1,allocated:2,zeroLimits:0});
 assert.deepEqual(a.details.previewComparison.v1.loads,[2]);assert.equal(a.details.previewComparison.v4.targets.fulfilled,1);
 const bad={...details,comparison:{...details.comparison,v4:{...details.comparison.v4,loads:[1,1]}}};
 assert.equal(captureArchiveRecord(makeActive({replacementPolicy:policy}),season,{...body,members,telemetry:{...body.telemetry,details:bad}}).details.previewComparison,null);
});
test('1.1 EVENT priority bins are preview-only, distinct from AMMO and preserve final-mode context',()=>{
 const input=[{donorId:'d',receiverId:'p',deckId:'t',card:'K'}],wymiany=[{...input[0],od:'Private D',do:'Private P',talia:'Private T',karta:'K'}];
 const report={sends:1,receivers:1,maxReceived:1,circles:0,closures:[{}],players:[{id:'p',cards:[{}],total:63,before:55,after:56}],score:{closedByPriority:[{priority:12000,count:1},{priority:4000,count:0}]}};
 const p=analyticsPlan(report,'event'),details=analyticsDiagnostics(report,report,'event-v4','event',{p:1});
 const a=makeActive({typWymiany:'event',algorytm:'event-v4',eventEpoch:'ep1',wymiany,eventPolicy:{receiverIds:['p'],donorIds:['d'],activeDeckIds:['t'],lastRound:true,requestedCounts:{p:1},strategy:'balanced'}});
 const meta={roundId,digest:hash(exchangeRowSignature(input,true)),telemetry:{plan:p,comparison:{v1:p,v4:p},details}};
 const rec=captureArchiveRecord(a,season,meta);assert.equal(rec.plan.ammo,null);assert.deepEqual(rec.details.plan.previewTiers,[{priority:12000,count:1},{priority:4000,count:0}]);
 assert.equal(rec.details.plan.scope.eventLastRound,true);assert.equal(rec.details.plan.scope.activeEventDecks,1);assert.equal(rec.details.plan.targets.fulfilled,1);assert.deepEqual(rec.details.previewComparison.v1.tiers,details.selected.tiers);
 const wrong={...details,selected:{...details.selected,tiers:[{priority:12000,count:2}]}};
 assert.equal(captureArchiveRecord(a,season,{...meta,telemetry:{...meta.telemetry,details:wrong}}).details.plan.previewTiers,null);
});
test('1.1 closure records final distribution and logged operations, not reward realization',()=>{
 const rec=captureArchiveRecord(makeActive(),season,body);
 const row=final({wymiany:[rows[0]],logiPotwierdzen:[{typ:'publikacja',nick:'Private A'},{typ:'podmiana',nick:'Private B'},{typ:'usuniecie_pozycji'},{typ:'cofniecie'},{typ:'potwierdzenie'}]});
 const closed=closeArchiveRecord(rec,row);assert.deepEqual(closed.details.final,{loads:[1],logged:{confirmations:1,reversals:1,replacements:1,removals:1},signatureChanged:true});
 assert.deepEqual(closed.details.plan.loads,[2]);assert.equal(closed.plan.ammo,7000);assert.equal(closed.final.ammo,undefined);assert.doesNotMatch(JSON.stringify(closed),/Private [AB]/);
 assert.equal(closeArchiveRecord(rec,final()).details.final.logged,null);assert.equal(closeArchiveRecord(rec,final()).details.final.signatureChanged,false);
 assert.equal(closeArchiveRecord(null,final()).details.final.signatureChanged,null);
 assert.equal(closeArchiveRecord(rec,final({logiPotwierdzen:[{typ:'publikacja'},{typ:'unknown'}]})).details.final.logged,null);
});
test('1.1 legacy schema readable; close upgrades only observed final; public nested whitelist',()=>{
 const rec=captureArchiveRecord(makeActive(),season,body),v1={...rec,schema:1};delete v1.details;
 assert.equal(publicArchiveRecord(v1).details,null);const closed=closeArchiveRecord(v1,final());assert.equal(closed.schema,2);assert.equal(closed.details.plan,null);assert.deepEqual(closed.details.final.loads,[2]);
 const forged={...rec,details:{...rec.details,extra:'Private data',plan:{...rec.details.plan,loads:[2],extra:'Private data',scope:{allowedDonors:2,allowedReceivers:1,secret:'Private data'}},final:{loads:[2],secret:'Private data'}}};
 const out=publicArchiveRecord(forged);assert.doesNotMatch(JSON.stringify(out),/Private data/);assert.equal(out.details.final,null);
 assert.equal(publicArchiveRecord({...rec,details:{...rec.details,plan:{loads:[1,1]}}}).details.plan,null);
});
test('1.1 recovery shares five-write budget, never archives conflicts, manual copies or active round',async()=>{
 const {db,values,writes}=init(),service=createExchangeArchiveService(db);
 await service.perform(body);const hist=[final(),...Array.from({length:6},(_,i)=>final({idRozpiski:`recover-${i}`,data:new Date(at+i*1000).toISOString(),id:at+86400000+i*1000})),final({idRozpiski:'conflict'}),final({idRozpiski:'conflict'}),final({idRozpiski:'manual',powodZamkniecia:undefined}),final({idRozpiski:'active'}),final({idRozpiski:'invalid',wymiany:[rows[0],rows[0]]})];
 values.set('gang/main',{aktywnaWymiana:makeActive({idRozpiski:'active'})});values.set('gang/historia',{historia:JSON.stringify(hist)});
 const a=await service.perform({action:'list'});assert.equal(a.recovered,4);assert.equal(a.recentUntracked,4);assert.equal(a.conflicts,1);assert.equal(a.rejected,1);assert.equal(writes.length,6);
 const b=await service.perform({action:'list'});assert.equal(b.recovered,2);assert.equal(b.recentUntracked,2);assert.equal(writes.length,8);
 assert.equal((await service.perform({action:'list'})).recovered,0);assert.equal(writes.length,8);assert.ok(writes.every(p=>p.startsWith(ARCHIVE_COLLECTION+'/')));
 for(const row of b.records.filter(r=>r.roundId.startsWith('recover-'))){assert.equal(row.plan,null);assert.equal(row.comparison,null);assert.equal(row.details.plan,null);assert.equal(row.final.confirmed,1);}
});
test('1.1 list does not recover old rows outside truncated window, returns max 200',async()=>{
 const {db,values,writes}=init(),service=createExchangeArchiveService(db);values.set('gang/main',{aktywnaWymiana:null});
 for(let i=0;i<201;i++){const id='stored-'+i;const old=final({idRozpiski:id,data:new Date(at+i*1000).toISOString(),id:at+86400000+i*1000});values.set(ARCHIVE_COLLECTION+'/'+id,closeArchiveRecord(null,old));}
 values.set('gang/historia',{historia:JSON.stringify([final({idRozpiski:'before-window',data:new Date(at-2000).toISOString()}),final({idRozpiski:'new-missing',data:new Date(at+300000).toISOString()})])});
 const a=await service.perform({action:'list'});assert.equal(a.truncated,true);assert.equal(a.records.length,200);assert.equal(a.recovered,1);assert.equal(a.records[0].roundId,'new-missing');assert.equal(writes.length,1);
});

test('1.1 server takes target roster from committed main rather than request payload',async()=>{
 const {db,values}=init(),service=createExchangeArchiveService(db);
 const policy={strategy:'balanced',donorIds:['a','c'],receiverIds:['b'],requestedCounts:{b:2}};
 values.set('gang/main',{aktywnaWymiana:makeActive({replacementPolicy:policy}),czlonkowie:[{id:'a',nazwa:'Synthetic A'},{id:'b',nazwa:'Synthetic B'},{id:'c',nazwa:'Synthetic C'}]});
 await service.perform({...body,members:[{id:'b',nazwa:'Synthetic C'}]});
 const record=values.get(ARCHIVE_COLLECTION+'/'+roundId);assert.equal(record.details.plan.targets.fulfilled,1);assert.equal(record.details.plan.targets.allocated,2);
});
test('1.1 bounded worst-case EVENT preview fits existing HTTP body cap',()=>{
 const report={sends:1,receivers:1,maxReceived:1,circles:0,closures:[{}],players:[{id:'p',cards:[{}],total:63,before:55,after:56}],score:{closedByPriority:Array.from({length:140},(_,i)=>({priority:1000000-i,count:i===0?1:0}))}};
 const p=analyticsPlan(report,'event'),details=analyticsDiagnostics(report,report,'event-v4','event',{p:1});
 const body={action:'capture',roundId:'r'.repeat(128),digest:'a'.repeat(64),buildId:'b'.repeat(100),telemetry:{algorithm:'event-v4',plan:p,comparison:{v1:p,v4:p},details}};
 assert.equal(details.selected.tiers.length,140);assert.ok(JSON.stringify(body).length<16000);
});
