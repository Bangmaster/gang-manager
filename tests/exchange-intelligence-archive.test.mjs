import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {exchangeRowSignature,exchangeRowCounts,analyticsPlan,analyticsComparison,exchangeAnalyticsRequest,captureExchangeAfterCommit,finalizeExchangeAfterCommit} from '../src/exchangeIntelligenceCapture.mjs';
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
 assert.equal(list.records[0].final.confirmed,1);assert.equal(list.recentUntracked,1);assert.equal(writes.length,2);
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
 const originalLocation=Object.getOwnPropertyDescriptor(globalThis,'location'),originalFetch=globalThis.fetch;
 let calls=0;
 try{
  Object.defineProperty(globalThis,'location',{value:{origin:ORIGIN},configurable:true});
  globalThis.fetch=async()=>{calls++;throw Error('analytics network unavailable');};
  assert.equal(captureExchangeAfterCommit(roundId,rows,false,body.telemetry),undefined);
  assert.equal(finalizeExchangeAfterCommit(roundId),undefined);
  assert.equal(calls,0);
  await new Promise(resolve=>setTimeout(resolve,30));
  assert.equal(calls,2);
 }finally{
  globalThis.fetch=originalFetch;
  if(originalLocation)Object.defineProperty(globalThis,'location',originalLocation);else delete globalThis.location;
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
