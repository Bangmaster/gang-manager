// Presentation-only history. Never use these statistics to mutate the archive or trade policy.
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const name=v=>typeof v==='string'&&v.trim().length>0;
const id=v=>name(v)?v:Number.isSafeInteger(v)?String(v):null;
const seasonId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v)&&v!=='legacy';
const canonical=v=>v.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/ł/g,'l');
// ISO timestamp with explicit timezone or epoch in milliseconds. Date-only values
// cannot safely be classified at a reset boundary; they remain in the full archive.
export function historyTime(v){
 if(typeof v==='number')return Number.isSafeInteger(v)&&v>0&&Number.isFinite(new Date(v).getTime())?v:null;
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/.test(v))return null;
 const day=new Date(v.slice(0,10)+'T00:00:00Z'),n=Date.parse(v);
 return Number.isFinite(n)&&n>0&&Number.isFinite(day.getTime())&&day.toISOString().slice(0,10)===v.slice(0,10)?n:null;
}
export function historyPeriods(index,now){
 const all={key:'all',kind:'all'},start=historyTime(index?.rozpoczeto);
 const current={key:'current',kind:'current',id:seasonId(index?.aktywny)?index.aktywny:null,start,end:now,available:seasonId(index?.aktywny)&&start!==null&&start<=now};
 if(!current.available)return [current,all];
 const ends=(Array.isArray(index.historia)?index.historia:[]).filter(s=>obj(s)&&!s.odzyskany&&!s.importKey&&(seasonId(s.id)||s.id==='legacy')&&s.id!==current.id&&historyTime(s.zakonczono)!==null&&s.zakonczono<=start).sort((a,b)=>a.zakonczono-b.zakonczono);
 // Recovered GANGI backups are not card-season boundaries. Missing resets cannot
 // be reconstructed: historical date ranges are labelled as recorded boundaries.
 const unique=ends.filter(s=>ends.filter(q=>q.id===s.id||q.zakonczono===s.zakonczono).length===1);
 const past=unique.map((s,i)=>({key:'past:'+s.id,kind:'past',id:s.id,start:i?unique[i-1].zakonczono:null,end:s.zakonczono,available:true})).reverse();
 return [current,all,...past];
}
export function inHistoryPeriod(row,period){
 if(period?.kind==='all')return true;
 if(!period?.available)return false;
 const t=historyTime(row?.data),tag=row?.seasonId;
 if(t===null||t>period.end||(period.kind==='past'&&t===period.end)||(period.start!==null&&t<period.start))return false;
 if(tag!==undefined&&tag!==null&&tag!=='')return tag===period.id;
 return period.start!==null;
}
const explicit=r=>id(r?.idRozpiski)!==id(r?.data)?id(r?.idRozpiski):null;
const temporalKey=r=>{
 const t=historyTime(r?.data);return t!==null&&name(r?.typWymiany)?JSON.stringify([t,r.typWymiany]):null;
};
const final=r=>['zamkniecie','zamkniecie_niepelnej','nowa_rozpiska'].includes(r?.powodZamkniecia);
const revision=r=>Number.isSafeInteger(r?.id)?r.id:typeof r?.id==='string'&&/^\d+$/.test(r.id)&&Number.isSafeInteger(Number(r.id))?Number(r.id):null;
// A copy from a live round is not finalized. Exact IDs win; a legacy date/type
// can match only one explicit session. Preserve every physical entry for deletion/audit.
export function prepareHistory(history,active=null){
 const rows=(Array.isArray(history)?history:[]).filter(obj).map((row,i)=>({row,i,status:'counted'}));
 const byTime=new Map();
 for(const row of [...rows.map(x=>x.row),active]){
  const t=temporalKey(row),e=explicit(row);if(!t||!e)continue;
  if(!byTime.has(t))byTime.set(t,new Set());byTime.get(t).add(e);
 }
 const key=r=>{
  const e=explicit(r);if(e)return 'id:'+e;
  const t=temporalKey(r),matches=byTime.get(t);
  if(matches?.size>1)return null;
  if(matches?.size===1)return 'id:'+Array.from(matches)[0];
  if(t)return 'date:'+t;
  return id(r?.id)!==null?'archive:'+id(r.id):null;
 };
 const groups=new Map(),activeKey=key(active);
 for(const item of rows){
  const k=key(item.row);
  if(!k){item.status='uncertain';continue;}
  if(activeKey&&k===activeKey){item.status='active';continue;}
  if(!groups.has(k))groups.set(k,[]);groups.get(k).push(item);
 }
 for(const group of groups.values()){
  if(group.length===1)continue;
  // Conflicting timestamps/types/explicit season tags for the same identity: do not guess.
  const dates=new Set(group.map(x=>temporalKey(x.row)).filter(Boolean));
  const tags=new Set(group.map(x=>x.row.seasonId).filter(name));
  if(dates.size>1||tags.size>1){group.forEach(x=>x.status='uncertain');continue;}
  const closed=group.filter(x=>final(x.row)),candidates=closed.length?closed:group;
  const sorted=[...candidates].sort((a,b)=>(revision(b.row)??-1)-(revision(a.row)??-1));
  const first=sorted[0],signature=x=>JSON.stringify([x.row.data,x.row.seasonId,x.row.wymiany,x.row.potwierdzone]);
  if(sorted.length>1&&sorted.slice(1).some(x=>(revision(first.row)===null||revision(x.row)===null||revision(first.row)===revision(x.row))&&signature(first)!==signature(x))){group.forEach(x=>x.status='uncertain');continue;}
  group.forEach(x=>{if(x!==first)x.status='duplicate';});
 }
 return rows;
}
export function historyConfirmation(row,nick){
 const p=row?.potwierdzone;
 if(!name(nick)||!obj(p)||Object.keys(p).some(k=>k!==nick&&canonical(k)===canonical(nick)))return null;
 return own(p,nick)?p[nick]===true?true:p[nick]===false?false:null:false;
}
export function historyStats(items,roster,approvals=[],period){
 let rounds=0,planned=0,confirmed=0,unknown=0,excluded=0,invalid=0;
 const grouped=[],counts=new Map(),scheduled=new Map();
 for(const item of items){
  if(item.status!=='counted'){excluded++;continue;}
  const row=item.row;if(!Array.isArray(row.wymiany)){invalid++;continue;}
  rounds++;
  const per=new Map();let unsure=false;
  for(const send of row.wymiany){
   if(!obj(send)||!name(send.od)||!name(send.do)){invalid++;unsure=true;continue;}
   planned++;scheduled.set(send.do,(scheduled.get(send.do)||0)+1);
   const ok=historyConfirmation(row,send.od);
   if(ok===null){unknown++;unsure=true;}
   if(ok!==true)continue;
   confirmed++;counts.set(send.do,(counts.get(send.do)||0)+1);per.set(send.do,(per.get(send.do)||0)+1);
  }
  grouped.push({time:historyTime(row.data),per,unsure});
 }
 const source=(Array.isArray(roster)?roster:[]).filter(m=>name(m?.nazwa));
 const members=source.filter(m=>source.filter(x=>canonical(x.nazwa)===canonical(m.nazwa)).length===1);
 const verified=new Map();
 if(period?.kind==='current'&&period.available){
  for(const m of members){
   const a=(Array.isArray(approvals)?approvals:[]).filter(a=>a?.memberId===id(m.id)&&a.nickname===m.nazwa&&a.seasonId===period.id&&a.seasonStart===period.start&&historyTime(a.since)!==null&&a.since>=period.start&&a.since<=period.end);
   if(a.length===1)verified.set(m.nazwa,a[0].since);
  }
 }
 const ranking=members.map(m=>{
  const since=verified.get(m.nazwa)??null;
  let gap=null,compared=0;
  // Compare only with peers confirmed present from the same start or earlier.
  // Do not call a missing membership record a debt; no guessed join dates.
  if(since!==null){
   const peers=[...verified].filter(([,v])=>v<=since).map(([k])=>k);
   const sample=grouped.filter(s=>s.time!==null&&s.time>=since&&!s.unsure);
   if(peers.length>=2&&sample.length){
    const subtotal=nick=>sample.reduce((s,r)=>s+(r.per.get(nick)||0),0);
    gap=peers.reduce((s,n)=>s+subtotal(n),0)/peers.length-subtotal(m.nazwa);compared=sample.length;
   }
  }
  return {name:m.nazwa,confirmed:counts.get(m.nazwa)||0,planned:scheduled.get(m.nazwa)||0,since,gap,compared};
 }).sort((a,b)=>a.confirmed-b.confirmed||a.name.localeCompare(b.name,'pl'));
 const currentTotal=ranking.reduce((s,r)=>s+r.confirmed,0);
 return {rounds,planned,confirmed,unknown,excluded,invalid,ranking,average:ranking.length?currentTotal/ranking.length:null,outside:confirmed-currentTotal,ambiguous:source.length-members.length};
}
