import test from 'node:test';
import assert from 'node:assert/strict';
import {buildRoundRecord,buildScanRecord,buildCloseRecord,recordBytes} from '../src/seasonRecorder.mjs';
import {validateRecord,persistRecord,auditSeason,WARN_BYTES,STOP_BYTES} from '../src/seasonRecorderSafety.mjs';
const START=1796500000000,NOW=START+86400000;
const copy=x=>JSON.parse(JSON.stringify(x));
const data=()=>({talie:Array.from({length:15},(_,i)=>({id:'t'+i,nazwa:'T'+i,numer:i+1,karty:Array.from({length:9},(_,j)=>({nazwa:'C'+j,typ:j===8?'diamentowa':'złota'})),nagroda_amunicja:500})),czlonkowie:['a','b','c'].map(id=>({id,nazwa:id.toUpperCase(),krag:1})),posiadane:{a_t0_C0:true,a_t0_C8:true},duplikaty:{a_t0_C0:true,a_t0_C8:true}});
const scope={donorIds:['a','b','c'],receiverIds:['a','b','c'],deckIds:Array.from({length:15},(_,i)=>'t'+i),maxReceive:0,limits:{}};
const row={od:'A',do:'B',talia:'T0',karta:'C0'};
const pub=(x={})=>buildRoundRecord({seasonId:'current',roundId:'r1',at:START+1000,data:data(),kind:'złote',plans:{v1:[row],v4:[row]},selected:'v4',algorithmVersion:'sha',scope,...x});
const close=(x={})=>buildCloseRecord({seasonId:'current',roundId:'r1',at:START+2000,kind:'złote',finalRows:[row],confirmedSenders:['A'],...x});
const scan=(x={})=>buildScanRecord({seasonId:'current',scanId:'s1',at:START+3000,data:data(),...x});
const manifest=(x={})=>({seasonId:'current',roundId:'r1',kind:'złote',at:START+1000,status:'closed',...x});
const audit=(records,extra={})=>auditSeason({seasonId:'current',seasonStart:START,now:NOW,records,expectedRounds:[manifest()],complete:true,...extra});
const err=code=>Object.assign(Error(code),{code});
// Test double only: serialises concurrent transactions, stages writes and supports injected failures.
function store(control={enabled:true,seasonId:'current',seasonStart:START,usedBytes:0}){
 let tail=Promise.resolve();const records=new Map(),failures=[],stats={transactions:0,recordWrites:0,usageWrites:0};
 return {records,control,failures,stats,transact(fn){
  const job=tail.then(async()=>{stats.transactions++;const failure=failures.shift();if(failure?.when==='before')throw err(failure.code);
   let pending=null,usage=null;
   const result=await fn({readControl:async()=>control&&copy(control),readRecord:async k=>records.has(k)?copy(records.get(k)):null,createRecord(k,r){assert(!records.has(k));pending=[k,copy(r)];},setUsedBytes(n){usage=n;}});
   if(failure?.when==='precommit')throw err(failure.code);
   if(pending){records.set(...pending);stats.recordWrites++;}if(usage!==null){control.usedBytes=usage;stats.usageWrites++;}
   if(failure?.when==='aftercommit')throw err(failure.code);
   return result;
  });tail=job.catch(()=>{});return job;
 }};
}
const save=(s,r,opts={})=>persistRecord(s,r,{now:NOW,...opts});
test('full validation accepts all three phases and retains quality metadata',()=>{const d=data();d.posiadane.legacy=true;delete d.czlonkowie[2].krag;for(const r of [pub({data:d}),close(),scan({data:d})])assert.deepEqual(validateRecord(r),r);});
test('tampered eligible list, illegal plan, extra field and malformed timestamp rejected',()=>{const r=pub();for(const x of [{...r,eligible:['a']},{...r,plans:{v4:[{...row,do:'A'}]}},{...r,pin:'secret'},{...r,at:'bad'},{...r,settings:{budgetMs:NaN}}])assert.throws(()=>validateRecord(x));});
test('exact canonical validation ignores object field order but not array order',()=>{const r=pub();assert.deepEqual(validateRecord(Object.fromEntries(Object.entries(r).reverse())),r);assert.throws(()=>validateRecord({...r,eligible:[...r.eligible].reverse()}));});
test('initial write and usage are committed together; exact retry adds no writes',async()=>{const s=store(),r=pub();assert.equal((await save(s,r)).status,'created');assert.equal(s.control.usedBytes,recordBytes(r));assert.equal((await save(s,copy(r))).status,'duplicate');assert.equal(s.stats.recordWrites,1);assert.equal(s.stats.usageWrites,1);});
test('conflicting retry never replaces first record',async()=>{const s=store(),r=pub();await save(s,r);assert.equal((await save(s,pub({selected:'v1'}))).status,'conflict');assert.deepEqual(s.records.get(r.recordId),r);});
test('two devices same record produce one write',async()=>{const s=store(),r=pub();const results=await Promise.all([save(s,r),save(s,copy(r))]);assert.deepEqual(results.map(x=>x.status).sort(),['created','duplicate']);assert.equal(s.stats.recordWrites,1);});
test('two devices compete for one remaining budget; neither bypasses cap',async()=>{const s=store(),r=pub(),q=pub({roundId:'r2'}),stopBytes=Math.max(recordBytes(r),recordBytes(q));const results=await Promise.all([save(s,r,{warnBytes:1,stopBytes}),save(s,q,{warnBytes:1,stopBytes})]);assert.deepEqual(results.map(x=>x.status).sort(),['created','limit']);assert.equal(s.records.size,1);});
test('warn at threshold; duplicate still recognized after limit',async()=>{const s=store(),r=pub(),size=recordBytes(r);const a=await save(s,r,{warnBytes:1,stopBytes:size});assert.equal(a.warning,true);assert.equal((await save(s,r,{warnBytes:1,stopBytes:size})).status,'duplicate');assert.equal((await save(s,scan(),{warnBytes:1,stopBytes:size})).status,'limit');});
test('budget is global across season reset; old new writes rejected',async()=>{const s=store(),r=pub();await save(s,r);const used=s.control.usedBytes;s.control.seasonId='next';s.control.seasonStart=START+4000;assert.equal((await save(s,r)).status,'duplicate');assert.equal((await save(s,close())).status,'stale-season');assert.equal((await save(s,pub({seasonId:'next',at:START+5000}))).status,'created');assert.ok(s.control.usedBytes>used);});
test('old timestamp and future timestamp rejected even with active season id',async()=>{const s=store();assert.equal((await save(s,pub({at:START-1}))).status,'stale-season');assert.equal((await save(s,pub({at:NOW+1}))).status,'stale-season');assert.equal(s.records.size,0);});
test('disabled and malformed control block new writes',async()=>{for(const [ctrl,status] of [[{enabled:false,usedBytes:0},'disabled'],[{enabled:true,usedBytes:-1},'control-unavailable'],[null,'control-unavailable']]){const s=store(ctrl);assert.equal((await save(s,pub())).status,status);assert.equal(s.records.size,0);}});
test('transient failure before commit retries without partial writes',async()=>{const s=store(),r=pub();s.failures.push({when:'precommit',code:'aborted'});const x=await save(s,r);assert.equal(x.status,'created');assert.equal(x.attempts,2);assert.equal(s.stats.recordWrites,1);assert.equal(s.control.usedBytes,recordBytes(r));});
test('lost acknowledgement after successful commit retries as duplicate',async()=>{const s=store(),r=pub();s.failures.push({when:'aftercommit',code:'unavailable'});const x=await save(s,r);assert.equal(x.status,'duplicate');assert.equal(x.attempts,2);assert.equal(s.stats.recordWrites,1);assert.equal(s.control.usedBytes,recordBytes(r));});
test('persistent network failure stops after three attempts and can be retried explicitly',async()=>{const s=store(),r=pub();s.failures.push(...Array.from({length:3},()=>({when:'before',code:'unavailable'})));assert.equal((await save(s,r)).status,'pending');assert.equal(s.stats.transactions,3);assert.equal(s.records.size,0);assert.equal((await save(s,r)).status,'created');});
test('permission denied and quota errors do not loop',async()=>{for(const code of ['permission-denied','resource-exhausted']){const s=store();s.failures.push({when:'before',code});assert.equal((await save(s,pub())).status,'failed');assert.equal(s.stats.transactions,1);}});
test('invalid input or retry settings do not call storage',async()=>{const s=store();assert.equal((await save(s,{...pub(),eligible:[]})).status,'invalid');assert.equal((await save(s,pub(),{maxAttempts:4})).status,'invalid');assert.equal((await save(s,pub(),{stopBytes:STOP_BYTES+1})).status,'invalid');assert.equal(s.stats.transactions,0);assert.ok(WARN_BYTES<STOP_BYTES);});
test('history strictly scoped to current season even if same timestamp and round id',()=>{const x=audit([pub(),close(),pub({seasonId:'old'}),close({seasonId:'old'})]);assert.equal(x.coverage,'complete');assert.equal(x.ignoredOtherSeason,2);assert.equal(x.observed.length,1);assert.deepEqual(x.observed[0].skipped,['c']);assert.deepEqual(x.observed[0].declaredRecipients,['b']);});
test('without independent complete manifest, observed data cannot drive priority',()=>{const x=audit([pub(),close()],{complete:false});assert.equal(x.usableForPriority,false);assert.equal(x.observed.length,1);});
test('missing publication or closure creates gap, no fabricated skip',()=>{for(const records of [[pub()],[close()],[]]){const x=audit(records);assert.equal(x.coverage,'incomplete');assert.equal(x.observed.length,0);assert.equal(x.gaps.length,1);}});
test('open round is not a missed opportunity',()=>{const x=audit([pub()],{expectedRounds:[manifest({status:'open'})]});assert.equal(x.observed.length,0);assert.equal(x.coverage,'complete');});
test('unconfirmed assignment is distinct from omission',()=>{const x=audit([pub(),close({confirmedSenders:[]})]);assert.deepEqual(x.observed[0].skipped,['c']);assert.deepEqual(x.observed[0].unconfirmedAssigned,['b']);assert.deepEqual(x.observed[0].declaredRecipients,[]);});
test('edited plan or unknown eligibility suppresses priority',()=>{for(const r of [[pub(),close({finalRows:[{...row,do:'C'}]})],[pub({scope:null}),close()]]){const x=audit(r);assert.equal(x.usableForPriority,false);assert.equal(x.observed.length,0);}});
test('duplicate exact records not double-counted; conflicts invalidate audit',()=>{const r=pub(),c=close();assert.equal(audit([r,copy(r),c]).observed.length,1);const x=audit([r,pub({selected:'v1'}),c]);assert.equal(x.conflicts.length,1);assert.equal(x.usableForPriority,false);});
test('new season does not inherit old skipped players or declarations',()=>{const x=auditSeason({seasonId:'next',seasonStart:START+4000,now:NOW,records:[pub(),close()],expectedRounds:[],complete:true});assert.equal(x.coverage,'complete');assert.equal(x.ignoredOtherSeason,2);assert.equal(x.observed.length,0);});
test('unmatched manifest, out of season record or hidden round suppress priority',()=>{assert.equal(audit([pub(),close(),pub({roundId:'r2'})]).usableForPriority,false);assert.equal(audit([pub(),close(),scan({at:START-1})]).usableForPriority,false);assert.throws(()=>audit([pub(),close()],{expectedRounds:[manifest({seasonId:'old'})]}));});
test('gold and diamond outcomes remain separately labelled',()=>{const drow={...row,karta:'C8'},p=pub({roundId:'d',kind:'diamentowe',plans:{v4:[drow]},at:START+4000}),c=close({roundId:'d',kind:'diamentowe',at:START+5000,finalRows:[drow]});const x=audit([pub(),close(),p,c],{expectedRounds:[manifest(),manifest({roundId:'d',kind:'diamentowe',at:START+4000})]});assert.equal(x.coverage,'complete');assert.deepEqual(x.observed.map(r=>r.kind),['złote','diamentowe']);});
