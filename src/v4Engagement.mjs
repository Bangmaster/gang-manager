// LAB proposal. All dates in milliseconds or ISO; no inferred historical opportunities.
const day=86400000;
const ts=v=>typeof v==='number'?v:Date.parse(v);
const good=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
const compare=(a,b)=>a.t-b.t;
function timeSeries(rows,from,to){return (rows??[]).map(r=>({...r,t:ts(r.at)})).filter(r=>Number.isFinite(r.t)&&r.t>=from&&r.t<=to).sort(compare);}
// Returns observed progress per day; insufficient observation is unknown, not zero.
function rate(rows,seasonStart,from,to,field){
 const all=timeSeries(rows,seasonStart,to).filter(r=>good(r[field]));
 const period=all.filter(r=>r.t>=from);
 // No extrapolation across the start boundary: use observations within period.
 // Exact boundary sample can be included; stale previous samples never invent a gain.
 const a=period[0],b=period.at(-1);
 if(!a||!b||b.t-a.t<day||b[field]<a[field])return null;
 // A downward correction anywhere is treated as unknown, not inactivity.
 if(period.some((r,i)=>i>0&&r[field]<period[i-1][field]))return null;
 return (b[field]-a[field])/((b.t-a.t)/day);
}
function attendance(rows,from,to){const all=timeSeries(rows,from,to).filter(r=>r.present===true||r.present===false);if(!all.length)return null;return all.filter(r=>r.present===true).length/all.length;}
// Relative rank of observed values, ties midrank; neutral if only one observation.
function normalize(raw,ids){const known=ids.filter(p=>raw[p]!==null),n=known.length;return Object.fromEntries(ids.map(p=>[p,raw[p]===null||n<2?.5:(known.filter(q=>raw[q]<raw[p]).length+(known.filter(q=>raw[q]===raw[p]).length-1)/2)/(n-1)]));}
export function engagementIndex({ids,seasonStart,now,collections={},levels={},wars={}}){const start=ts(seasonStart),end=ts(now);if(!Number.isFinite(start)||!Number.isFinite(end)||start>end||new Set(ids).size!==ids.length)throw Error('invalid season');
 const periods={};for(const [name,from] of [['season',start],['recent',Math.max(start,end-7*day)]]){
  const raw={K:{},W:{},L:{}};for(const p of ids){raw.K[p]=rate(collections[p],start,from,end,'progress');raw.L[p]=rate(levels[p],start,from,end,'level');raw.W[p]=attendance(wars[p],from,end);}
  const scores=Object.fromEntries(Object.entries(raw).map(([k,v])=>[k,normalize(v,ids)]));
  periods[name]={raw,scores,index:Object.fromEntries(ids.map(p=>[p,.4*scores.K[p]+.2*scores.W[p]+.4*scores.L[p]])),coverage:Object.fromEntries(ids.map(p=>[p,Object.values(raw).filter(v=>v[p]!==null).length/3]))};
 }
 return {values:Object.fromEntries(ids.map(p=>[p,(periods.season.index[p]+periods.recent.index[p])/2])),periods};
}
// Current archive format has sender confirmation but no reliable eligible list.
// This is evidence of confirmed sends to recipients, never proof of past eligibility.
export function confirmedHistory({members,history,seasonStart,now,kind}){
 const type=kind==='D'?'diamentowe':kind==='G'?'złote':null;if(!type)throw Error('invalid kind');const start=ts(seasonStart),end=ts(now);if(!Number.isFinite(start)||!Number.isFinite(end)||start>end)throw Error('invalid season');
 const names=new Map(members.map(p=>[p.nazwa,String(p.id)]));if(names.size!==members.length)throw Error('ambiguous names');
 const counts=Object.fromEntries(members.map(p=>[String(p.id),0])),seen=new Set();let rounds=0,unconfirmed=0;
 for(const row of [...history].sort((a,b)=>ts(b.data)-ts(a.data))){const t=ts(row.data),id=row.idRozpiski??row.id;if(row.typWymiany!==type||!Number.isFinite(t)||t<start||t>end||id==null||seen.has(String(id)))continue;seen.add(String(id));rounds++;
 const keys=new Set();for(const w of row.wymiany??[]){const p=names.get(w.do);if(p===undefined)continue;const k=JSON.stringify([w.od,w.do,w.talia,w.karta]);if(keys.has(k))continue;keys.add(k);if(row.potwierdzone?.[w.od]===true)counts[p]++;else unconfirmed++;}}
 return {counts,rounds,unconfirmed,opportunityHistoryAvailable:false};
}
// Future explicitly recorded rounds only. A non-eligible round does not increment streak.
// Unknown evidence breaks the known consecutive-opportunity chain, conservatively.
export function opportunityStreak({ids,rounds,kind,seasonStart,now}){const start=ts(seasonStart),end=ts(now);if(!['D','G'].includes(kind)||!Number.isFinite(start)||!Number.isFinite(end)||start>end)throw Error('invalid period');const streak=Object.fromEntries(ids.map(p=>[p,0])),seen=new Set();
 for(const r of [...rounds].filter(r=>r.kind===kind&&ts(r.at)>=start&&ts(r.at)<=end).sort((a,b)=>ts(a.at)-ts(b.at))){if(r.id==null||seen.has(String(r.id)))throw Error('duplicate or absent round ID');seen.add(String(r.id));if(!Array.isArray(r.eligible)||!Array.isArray(r.confirmedRecipients)){for(const p of ids)streak[p]=0;continue;}const e=new Set(r.eligible),got=new Set(r.confirmedRecipients);for(const p of ids){if(got.has(p))streak[p]=0;else if(e.has(p))streak[p]++;}}
 return streak;
}
