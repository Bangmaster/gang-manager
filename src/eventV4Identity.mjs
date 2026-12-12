// IDENTITY GUARD: local owner review, not authentication or automatic identity proof.
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&v.trim()&&v.length<=200?v:Number.isSafeInteger(v)?String(v):null;
const canonical=s=>s.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/ł/g,'l');
const cmp=(a,b)=>a<b?-1:a>b?1:0;
// Historical date-only or timezone-less timestamps cannot establish membership at a precise time.
function instant(v){
 if(typeof v==='number')return Number.isSafeInteger(v)&&Number.isFinite(new Date(v).getTime())?v:null;
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v))return null;
 const n=Date.parse(v),d=new Date(v.slice(0,10)+'T00:00:00Z');
 return Number.isFinite(n)&&Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v.slice(0,10)?n:null;
}
const count=(map,k)=>map.set(k,(map.get(k)||0)+1);
// The exact review payload is a deterministic string, not a cryptographic signature.
// A caller must obtain explicit owner approval of this visible set; never auto-approve from a backup.
export function reviewEventIdentity({members,walki,seasonStart,now,ready=false,memberSince={}}={}){
 const issues=new Set(),candidates=[];
 const result=()=>({candidates,issues:[...issues].sort(cmp)});
 const start=instant(seasonStart),end=instant(now);
 if(ready!==true||start===null||end===null||start>end||!Array.isArray(walki)||!Array.isArray(members)||members.length<1||members.length>20||!obj(memberSince)){issues.add('SOURCE_NOT_READY');return result();}
 const people=members.map(p=>({id:id(p?.id),name:typeof p?.nazwa==='string'&&p.nazwa.trim()?p.nazwa:null}));
 if(people.some(p=>p.id===null||p.name===null)){issues.add('INVALID_ROSTER');return result();}
 const ids=new Map(),names=new Map();
 for(const p of people){count(ids,p.id);count(names,canonical(p.name));}
 if([...ids.values()].some(n=>n>1)){issues.add('DUPLICATE_MEMBER_ID');return result();}
 const roster=people.map(p=>[p.id,p.name]).sort((a,b)=>cmp(a[0],b[0]));
 const warIds=new Map();
 for(const w of walki){const k=id(w?.id);if(k!==null)count(warIds,k);}
 const validWars=[];
 for(const w of walki){
  const k=id(w?.id),at=instant(w?.data);
  if(k===null||at===null||!Array.isArray(w?.gracze)){issues.add('INVALID_BATTLE');continue;}
  if(warIds.get(k)!==1){issues.add('DUPLICATE_BATTLE_ID');continue;}
  if(at<start||at>end)continue;
  const counts=new Map();
  for(const g of w.gracze)if(typeof g?.nazwa==='string')count(counts,canonical(g.nazwa));
  validWars.push({k,at,gracze:w.gracze,counts});
 }
 for(const p of people.slice().sort((a,b)=>cmp(a.id,b.id))){
  if(names.get(canonical(p.name))!==1){issues.add('AMBIGUOUS_ROSTER_NAME');continue;}
  if(!own(memberSince,p.id))continue;
  const since=instant(memberSince[p.id]);
  if(since===null||since>end){issues.add('INVALID_MEMBERSHIP_BOUND');continue;}
  const from=Math.max(start,since),observations=[];
  for(const w of validWars){
   if(w.at<from)continue;
   const exact=w.gracze.find(g=>g?.nazwa===p.name);
   if(!exact)continue;
   // Check the whole unfiltered historical roster, including unapproved aliases.
   if(w.counts.get(canonical(p.name))!==1||exact.konfliktOdczytu||exact.sugestiaNicku||(exact.memberId!=null&&id(exact.memberId)!==p.id)){issues.add('AMBIGUOUS_BATTLE_ROW');continue;}
   const attendance=exact.bylNaWalce===true||exact.bylNaWalce===false?exact.bylNaWalce:null;
   const level=exact.poziomAktNiepewny!==true&&Number.isSafeInteger(exact.poziomAkt)&&exact.poziomAkt>0?exact.poziomAkt:null;
   observations.push({battleId:w.k,at:w.at,nickname:p.name,attendance,level});
  }
  // Two records at the same instant are not independent observations. Discard both,
  // even when identical, rather than choosing an arbitrary battle or double-counting.
  const times=new Map();for(const o of observations)count(times,o.at);
  if([...times.values()].some(n=>n>1))issues.add('DUPLICATE_OBSERVATION_TIME');
  const rows=observations.filter(o=>times.get(o.at)===1).sort((a,b)=>a.at-b.at||cmp(a.battleId,b.battleId));
  const snapshot=JSON.stringify(['owner-reviewed-v1',roster,p.id,p.name,since,start,end,rows]);
  candidates.push({memberId:p.id,nickname:p.name,from,through:end,observations:rows,snapshot});
 }
 return result();
}
export function guardEventIdentity(args={}){
 const {candidates,issues}=reviewEventIdentity(args);
 const approvals=Array.isArray(args.identityApprovals)?args.identityApprovals:[];
 const counts=new Map(),byId=new Map(),reasons=new Set(issues),wars=new Map(),approvedIds=[];
 for(const a of approvals){
  const k=id(a?.memberId);if(k===null)continue;count(counts,k);byId.set(k,a);
 }
 for(const c of candidates){
  const a=byId.get(c.memberId);
  if(!a)continue;
  if(counts.get(c.memberId)!==1||a.approved!==true||a.snapshot!==c.snapshot){reasons.add('STALE_OR_AMBIGUOUS_APPROVAL');continue;}
  approvedIds.push(c.memberId);
  for(const o of c.observations){
   if(!wars.has(o.battleId))wars.set(o.battleId,{id:o.battleId,data:o.at,gracze:[]});
   wars.get(o.battleId).gracze.push({nazwa:c.nickname,bylNaWalce:o.attendance,poziomAkt:o.level});
  }
 }
 return {walki:[...wars.values()].sort((a,b)=>a.data-b.data||cmp(a.id,b.id)),approvedIds,verifiedMembers:approvedIds.length,acceptedRows:[...wars.values()].reduce((n,w)=>n+w.gracze.length,0),issues:[...reasons].sort(cmp)};
}
