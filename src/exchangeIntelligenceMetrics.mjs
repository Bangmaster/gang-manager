// DATA CORE: pure read-only analytics over normalized summaries.
// Never called by or imported into the exchange engines. No persistence or network.
const KINDS=new Set(['złote','diamentowe','event']);
const int=(v,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const token=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=200;
const opt=(v,max)=>v===null||int(v,max);
const keys=(v,expected)=>obj(v)&&Object.keys(v).length===expected.length&&expected.every(k=>Object.hasOwn(v,k));
const PLAN=['sends','receivers','maxReceived','decks','circles','prepared','ammo'];
const FINAL=['sends','confirmed','unknown'];
const FIELDS=['roundId','kind','seasonId','eventEpoch','publishedAt','closedAt','plan','final'];
function validPlan(p,kind){
 if(!keys(p,PLAN)||!int(p.sends,20)||!int(p.receivers,p.sends)||!int(p.maxReceived,p.sends))return false;
 if(p.sends===0?(p.receivers!==0||p.maxReceived!==0):(p.receivers===0||p.maxReceived===0||p.maxReceived+p.receivers-1>p.sends||p.receivers*p.maxReceived<p.sends))return false;
 if(!opt(p.decks,p.sends)||!opt(p.circles,p.receivers)||!opt(p.prepared,p.receivers)||!opt(p.ammo,1000000000))return false;
 if(kind==='event'&&p.ammo!==null)return false; // event priority points are not AMMO
 return true;
}
export function normalizeExchangeSummary(r){
 if(!keys(r,FIELDS)||!token(r.roundId)||!KINDS.has(r.kind)||!(r.seasonId===null||token(r.seasonId))||
    !(r.eventEpoch===null||token(r.eventEpoch))||(r.kind!=='event'&&r.eventEpoch!==null)||
    !int(r.publishedAt)||r.publishedAt===0||!(r.closedAt===null||(int(r.closedAt)&&r.closedAt>=r.publishedAt))||
    !(r.plan===null||validPlan(r.plan,r.kind)))return null;
 const f=r.final;
 if(!(f===null||(keys(f,FINAL)&&int(f.sends,20)&&int(f.confirmed,f.sends)&&int(f.unknown,f.sends-f.confirmed))))return null;
 if(r.closedAt===null&&f!==null)return null;
 return {roundId:r.roundId,kind:r.kind,seasonId:r.seasonId,eventEpoch:r.eventEpoch,publishedAt:r.publishedAt,closedAt:r.closedAt,
  plan:r.plan===null?null:Object.fromEntries(PLAN.map(k=>[k,r.plan[k]])),
  final:f===null?null:Object.fromEntries(FINAL.map(k=>[k,f[k]]))};
}
// Scope is applied only after identity conflicts are quarantined. No last-write-wins.
export function summarizeExchanges(records,{kind,seasonId,eventEpoch}={}){
 if(!KINDS.has(kind)||!(seasonId===undefined||token(seasonId))||
   !(eventEpoch===undefined||(kind==='event'&&token(eventEpoch))))throw Error('Nieprawidłowy zakres wymian.');
 if(!Array.isArray(records))throw Error('Brak archiwum wymian.');
 const groups=new Map();
 let invalid=0,duplicates=0,conflicts=0;
 for(const raw of records){
  if(!obj(raw)||!token(raw.roundId)){invalid++;continue;}
  const r=normalizeExchangeSummary(raw);
  if(!r)invalid++;
  const group=groups.get(raw.roundId)||[];
  group.push(r);groups.set(raw.roundId,group);
 }
 const rows=[];
 for(const group of groups.values()){
  if(group.some(r=>r===null)){if(group.length>1)conflicts++;continue;}
  const first=group[0],signature=JSON.stringify(first);
  if(group.some(r=>JSON.stringify(r)!==signature)){conflicts++;continue;}
  duplicates+=group.length-1;
  if(first.kind===kind&&(seasonId===undefined||first.seasonId===seasonId)&&(eventEpoch===undefined||first.eventEpoch===eventEpoch))rows.push(first);
 }
 const completed=rows.filter(r=>r.closedAt!==null);
 const known=completed.filter(r=>r.final!==null);
 const finalSends=known.reduce((n,r)=>n+r.final.sends,0),confirmed=known.reduce((n,r)=>n+r.final.confirmed,0),
  unknown=known.reduce((n,r)=>n+r.final.unknown,0);
 const value=k=>{
  const sample=rows.filter(r=>r.plan?.[k]!=null);
  return {total:sample.length?sample.reduce((n,r)=>n+r.plan[k],0):null,covered:sample.length,rounds:rows.length};
 };
 const assessed=finalSends-unknown;
 return {rounds:rows.length,closed:completed.length,open:rows.length-completed.length,invalid,duplicates,conflicts,
  planned:{sends:value('sends'),receivers:value('receivers'),decks:value('decks'),circles:value('circles'),prepared:value('prepared'),ammo:value('ammo')},
  realization:{covered:known.length,closed:completed.length,finalSends:known.length?finalSends:null,confirmed:known.length?confirmed:null,
   unknown:known.length?unknown:null,unconfirmed:known.length?assessed-confirmed:null,
   rate:assessed?confirmed/assessed:null,coverage:finalSends?assessed/finalSends:null}};
}
