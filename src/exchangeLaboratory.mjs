// FAMILY LAB v1 — local, read-only exchange trials. This is not a publish API.
import {comparisonInput} from './v4Safety.mjs';
import {unknownRewards} from './circleRewards.mjs';
import {analyze} from './v4Analysis.mjs';
import {V4_COMPARISON_DEFAULTS} from './v4Controller.mjs';
export const LAB_FORMAT='family-exchange-lab';
export const LAB_MAX_BYTES=2*1024*1024;
export const LAB_MAX_TRIALS=30;
const fail=()=>{throw Error('Nieprawidłowa lub nieobsługiwana próba laboratoryjna.');};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&(Object.getPrototypeOf(x)===Object.prototype||Object.getPrototypeOf(x)===null);
const safe=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200&&!['__proto__','constructor','prototype'].includes(x);
const sha=x=>typeof x==='string'&&/^[a-f0-9]{40}$/.test(x);
const date=x=>Number.isSafeInteger(x)&&x>0&&x<=8640000000000000;
const exact=(x,fields)=>obj(x)&&Object.keys(x).length===fields.length&&fields.every(k=>Object.hasOwn(x,k));
// Arrays retain ordering, object key order is irrelevant. Reject dangerous keys,
// non-JSON values and pathological nesting before touching any solver/adapter.
function canonical(x,depth=0){
 if(depth>16)fail();
 if(x===null||typeof x==='boolean'||typeof x==='string'||(typeof x==='number'&&Number.isFinite(x)))return JSON.stringify(x);
 if(Array.isArray(x))return '['+x.map(v=>canonical(v,depth+1)).join(',')+']';
 if(!obj(x))fail();
 return '{'+Object.keys(x).sort().map(k=>{if(['__proto__','constructor','prototype'].includes(k))fail();return JSON.stringify(k)+':'+canonical(x[k],depth+1);}).join(',')+'}';
}
const same=(a,b)=>canonical(a)===canonical(b);
const checkedSize=s=>{if(typeof s!=='string'||new TextEncoder().encode(s).length>LAB_MAX_BYTES)throw Error('Próba przekracza 2 MB.');return s;};
function validateInput(input){
 if(!obj(input)||input.strategy!=='balanced'||!obj(input.params)||!obj(input.policy)||!obj(input.engagement)||!Array.isArray(input.allMembers)||!Array.isArray(input.allDecks))fail();
 const {allMembers,allDecks,params,policy,engagement}=input;
 if(!['złote','diamentowe'].includes(params.typWymiany)||allMembers.some(p=>!obj(p)||!safe(String(p.id))||!safe(p.nazwa)))fail();
 const ids=new Set(allMembers.map(p=>String(p.id)));
 if(Object.entries(engagement).some(([p,v])=>!ids.has(p)||typeof v!=='number'||!Number.isFinite(v)||v<0||v>1))fail();
 const expected=comparisonInput({talie:allDecks,czlonkowie:allMembers,posiadane:params.posiadane,duplikaty:params.duplikaty},params.typWymiany,{engagement},policy);
 if(!same(expected,input))fail(); // no silently dropped inputs or changed policy
 if(unknownRewards(expected.allDecks,expected.allMembers,expected.params.posiadane).length)throw Error('Brak wartości AMMO nagród K6+ — próba niekompletna.');
 return expected;
}
const rowFields=['od','do','talia','karta'];
function normalizeRows(input,rows,fromWorker=false){
 if(!Array.isArray(rows)||rows.length>20)fail();
 const people=new Map(input.allMembers.map(p=>[p.nazwa,String(p.id)])),decks=new Map(input.allDecks.map(t=>[t.nazwa,String(t.id)]));
 const clean=rows.map(r=>{
  if(!obj(r)||!rowFields.every(k=>safe(r[k]))||(!fromWorker&&!exact(r,rowFields)))fail();
  if(fromWorker&&[['odId',people.get(r.od)],['doId',people.get(r.do)],['taliaId',decks.get(r.talia)]].some(([k,id])=>Object.hasOwn(r,k)&&String(r[k])!==id))fail();
  return Object.fromEntries(rowFields.map(k=>[k,r[k]]));
 });
 analyze(input,clean); // existing independent legality gate including zero plans
 return clean;
}
export function labMetrics(input,rows){
 const {players,metrics}=analyze(input,normalizeRows(input,rows,true));
 // The new SMART AMMO 5/6→≤4 preparation is distinct from legacy "prepared".
 const preparedNew=players.filter(p=>[5,6].includes(p.before)&&p.after<=4&&p.after>0).length;
 const targets=input.policy.requestedCounts;
 const covered=players.reduce((sum,p)=>sum+Math.min(targets[p.id]??0,p.cards.length),0);
 return {ammo:metrics.ammo,ammoDecks:metrics.ammo_decks,circles:metrics.circles,priorityCircles:metrics.priority_circles,decks:metrics.decks,sends:metrics.sends,receivers:metrics.receivers,preparedNew,covered};
}
const validTime=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const settings={...V4_COMPARISON_DEFAULTS};
export function validateLabTrial(raw){
 checkedSize(canonical(raw));
 if(!exact(raw,['format','version','capturedAt','seasonId','build','run','input','observed'])||raw.format!==LAB_FORMAT||raw.version!==1||!date(raw.capturedAt)||!(raw.seasonId===null||safe(raw.seasonId)))fail();
 if(!exact(raw.build,['id','sourceSha'])||!(raw.build.id===null||safe(raw.build.id))||!(raw.build.sourceSha===null||sha(raw.build.sourceSha)))fail();
 const run=raw.run;
 if(!exact(run,['status','baselineMs','wallMs','settings'])||run.status!=='done'||!validTime(run.baselineMs)||!validTime(run.wallMs)||run.baselineMs>run.wallMs||!same(run.settings,settings))fail();
 const input=validateInput(raw.input);
 if(!exact(raw.observed,['v1','v4']))fail();
 const observed={v1:normalizeRows(input,raw.observed.v1),v4:normalizeRows(input,raw.observed.v4)};
 return {...raw,input,observed};
}
// Gate the local action on the same live result/season, independently of publication.
export function canExportLab({enabled,seasonId,result,key,status,strategy,missingRewards,publishing}){
 return !!(enabled&&seasonId!=null&&result?.labSeasonId===seasonId&&result?.key===key&&status==='done'&&result.status==='done'&&result.result?.v1?.valid===true&&result.result?.v4?.valid===true&&strategy==='balanced'&&missingRewards===0&&!publishing);
}
// Freeze only the actual completed preview, no active-exchange or backup object.
export function createLabTrial({input,result,capturedAt,seasonId,buildId,sourceSha}){
 if(result?.status!=='done'||result.result?.v1?.valid!==true||result.result?.v4?.valid!==true)fail();
 const checked=validateInput(input),r=result.result;
 const observed={v1:normalizeRows(checked,r.rows1,true),v4:normalizeRows(checked,r.rows4,true)};
 for(const name of ['v1','v4']){const m=labMetrics(checked,observed[name]),worker=r[name];if([['ammo','ammo'],['ammoDecks','ammo_decks'],['circles','circles'],['decks','decks'],['sends','sends'],['receivers','receivers']].some(([k,w])=>m[k]!==worker[w]))fail();}
 return validateLabTrial({format:LAB_FORMAT,version:1,capturedAt,seasonId:seasonId==null?null:String(seasonId),build:{id:buildId||null,sourceSha:sha(sourceSha)?sourceSha:null},run:{status:'done',baselineMs:result.baselineMs,wallMs:result.wallMs,settings:{...settings}},input:checked,observed});
}
export function serializeLabTrial(trial){return checkedSize(JSON.stringify(validateLabTrial(trial)));}
export function parseLabTrial(text){
 const raw=JSON.parse(checkedSize(text));
 // v1 exporter emits compact JSON. Reject ambiguous duplicate keys / reformatted
 // or hand-edited encodings rather than silently accepting a last-key override.
 if(text.trim()!==JSON.stringify(raw))fail();
 return validateLabTrial(raw);
}
// A user action only; no fetch/localStorage/DB. Revoke after the browser consumes it.
export function downloadLabTrial(trial){
 const content=serializeLabTrial(trial),url=URL.createObjectURL(new Blob([content],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download='FAMILY-LAB-'+new Date(trial.capturedAt).toISOString().replace(/[:.]/g,'-')+'.json';
 try{document.body.appendChild(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}
}
// Deduplicate repeated input, flag conflicting records rather than silently
// choosing one. Different season/type/source contexts must run separately.
export function labBatch(trials){
 if(!Array.isArray(trials)||trials.length>LAB_MAX_TRIALS)throw Error('Maksymalnie 30 prób jednocześnie.');
 const unique=new Map(),conflicts=new Set();let duplicates=0;
 for(const raw of trials){const t=validateLabTrial(raw),key=canonical(t.input);
  if(unique.has(key)){const old=unique.get(key);if(!same(old.observed,t.observed)||!same(old.build,t.build)||old.seasonId!==t.seasonId)conflicts.add(key);else duplicates++;}
  else unique.set(key,t);
 }
 const values=[...unique].filter(([k])=>!conflicts.has(k)).map(([,t])=>t);
 const contexts=new Set(values.map(t=>JSON.stringify([t.input.params.typWymiany,t.seasonId,t.build.sourceSha])));
 return {trials:values,duplicates,conflicts:conflicts.size,compatible:contexts.size===1&&values.every(t=>t.seasonId!==null&&!!t.build.sourceSha&&!!t.build.id)};
}
const metricsKeys=['ammo','ammoDecks','circles','priorityCircles','decks','sends','receivers','preparedNew','covered'];
// All deltas are from independent completed reruns on each identical input.
// A favorable result cannot hide a loss in another round or metric.
export function labVerdict(trials,pairs,{baseSha,candidateSha}={}){
 const batch=labBatch(trials),empty={status:'insufficient',reason:'Za mało zgodnych i kompletnych prób.',count:0,changes:null};
 if(!batch.compatible||batch.conflicts||!sha(baseSha)||!sha(candidateSha)||!Array.isArray(pairs)||pairs.length!==batch.trials.length||batch.trials.some(t=>t.build.sourceSha!==baseSha))return empty;
 const changes=Object.fromEntries(metricsKeys.map(k=>[k,0]));let gain=false,loss=false,drift=0,targetLoss=0,tierLoss=0;const positiveCounts=Object.fromEntries(metricsKeys.map(k=>[k,0]));
 const byInput=new Map();
 try{for(const p of pairs){const key=canonical(validateInput(p.input));if(byInput.has(key)||p.status!=='done')return empty;byInput.set(key,p);}
  for(const t of batch.trials){const p=byInput.get(canonical(t.input));if(!p)return empty;
   const a=labMetrics(t.input,p.baseRows),b=labMetrics(t.input,p.candidateRows),stored=labMetrics(t.input,t.observed.v4);
   if(metricsKeys.some(k=>a[k]!==stored[k]))drift++;
   const tiers=rows=>analyze(t.input,rows).players.flatMap(p=>p.closedDecks.map(d=>d.ammo));
   const oldTiers=tiers(p.baseRows),newTiers=tiers(p.candidateRows);
   if([...new Set(oldTiers)].some(n=>oldTiers.filter(v=>v>=n).length>newTiers.filter(v=>v>=n).length)){loss=true;tierLoss++;}
   for(const k of metricsKeys){const d=b[k]-a[k];changes[k]+=d;gain||=d>0;loss||=d<0;if(d>0)positiveCounts[k]++;}
   // A global fulfilled-count tie must not hide a lost individual manual target.
   const targetCount=(rows,name,n)=>Math.min(n,rows.filter(r=>r.do===name).length);
   for(const member of t.input.allMembers){const n=t.input.policy.requestedCounts[String(member.id)]??0;if(n>0&&targetCount(p.candidateRows,member.nazwa,n)<targetCount(p.baseRows,member.nazwa,n)){loss=true;targetLoss++;}}
  }
 }catch{return empty;}
 const count=batch.trials.length;
 if(baseSha===candidateSha)return {status:'parity',reason:gain||loss?'Ta sama wersja: wynik obliczeń się różni.':'Ta sama wersja: zgodne metryki.',count,changes,drift,targetLoss,tierLoss};
 if(count<3)return {...empty,count,changes,drift,targetLoss,tierLoss};
 if(drift)return {status:'insufficient',reason:'Ponowne obliczenia różnią się od zapisanej bazy. Sprawdź stabilność.',count,changes,drift,targetLoss,tierLoss};
 if(gain&&!loss&&!Object.values(positiveCounts).some(n=>n>=3))return {status:'insufficient',reason:'Korzyść nie powtórzyła się w co najmniej trzech próbach.',count,changes,drift,targetLoss,tierLoss};
 return {status:gain?(loss?'tradeoff':'worth'):'not-worth',reason:gain?(loss?'Zyski i straty w badanych próbach.':'Zysk bez pogorszenia badanych metryk.'):'Brak poprawy badanych metryk.',count,changes,drift,targetLoss,tierLoss};
}
