// Ordinary (gold/diamond) exchanges: "rounds without cards" counter and table rows.
// Read-only reporting. It never changes how cards are assigned.
import {historyTime} from './historySeason.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.trim().length>0&&v.length<=200;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export const ORDINARY_KINDS={'złote':'złota','diamentowe':'diamentowa'};
const seasonKey=s=>{
 if(!s||typeof s.id!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(s.id))return null;
 const start=s.start==null?null:typeof s.start==='number'?s.start:Date.parse(s.start);
 return start!==null&&!Number.isFinite(start)?null:{id:s.id,start};
};

// Saved with a published round: who could receive in it. Returns null when in doubt,
// so publication itself is never blocked by this bookkeeping.
export function ordinaryRoundMeta({kind,season,data,policy}={}){
 const type=ORDINARY_KINDS[kind],s=seasonKey(season);
 if(!type||!s||!Array.isArray(data?.czlonkowie)||!Array.isArray(data?.talie)||!obj(data?.posiadane))return null;
 const members=data.czlonkowie;
 if(members.length<1||members.length>20||members.some(p=>p?.id==null||!text(p.nazwa))||new Set(members.map(p=>String(p.id))).size!==members.length||new Set(members.map(p=>p.nazwa)).size!==members.length)return null;
 const allowed=Array.isArray(policy?.receiverIds)?new Set(policy.receiverIds.map(String)):null;
 const receivers=members.filter(p=>{
  const id=String(p.id);
  if(allowed&&!allowed.has(id))return false;
  if(policy?.receiveLimits&&own(policy.receiveLimits,id)&&!(policy.receiveLimits[id]>0))return false;
  return data.talie.some(t=>(t.karty||[]).some(c=>c.typ===type&&data.posiadane[`${p.id}_${t.id}_${c.nazwa}`]!==true));
 }).map(p=>({id:String(p.id),nick:p.nazwa}));
 return {v:1,seasonId:s.id,seasonStart:s.start,receivers};
}

function readRound(row){
 const m=row.fairRound;
 if(!obj(m)||m.v!==1||!Array.isArray(m.receivers)||m.receivers.length>20||!m.receivers.every(r=>text(r?.id)&&text(r?.nick)))return null;
 if(new Set(m.receivers.map(r=>r.id)).size!==m.receivers.length||new Set(m.receivers.map(r=>r.nick)).size!==m.receivers.length)return null;
 if(!Array.isArray(row.wymiany)||row.wymiany.length>20||!row.wymiany.every(w=>text(w?.od)&&text(w?.do)))return null;
 if(!obj(row.potwierdzone)||Object.values(row.potwierdzone).some(v=>typeof v!=='boolean'))return null;
 if(new Set(row.wymiany.map(w=>w.od)).size!==row.wymiany.length)return null;
 const received=new Set();let sent=0;
 for(const w of row.wymiany)if(own(row.potwierdzone,w.od)&&row.potwierdzone[w.od]===true){sent++;received.add(w.do);}
 return {season:m.seasonId,start:m.seasonStart,receivers:m.receivers,received,sent};
}

// Counts completed rounds of one kind, in the current season, in which an eligible
// member got no confirmed card. Gold and diamond are counted separately.
export function ordinaryFairHistory({history,ready,members,season,kind,activeId}={}){
 const neutral=reason=>({ready:false,reason,rounds:0,waitStreak:{}});
 const s=seasonKey(season);
 if(ready!==true||!s||!ORDINARY_KINDS[kind]||!Array.isArray(history)||history.length>50||!Array.isArray(members))return neutral('Brak potwierdzonej historii.');
 const rows=new Map();let cutoff=-Infinity;
 for(const row of history){
  if(!obj(row)||row.typWymiany!==kind||(activeId&&row.idRozpiski===activeId))continue;
  const at=historyTime(row.data)??historyTime(row.id);
  if(at===null)return neutral('Niejednoznaczna kolejność wymian w archiwum.');
  if(s.start!==null&&at<s.start)continue;
  const round=text(row.idRozpiski)?readRound(row):null;
  // A round we cannot read may hide a delivered card: count only what came after it.
  if(!round){cutoff=Math.max(cutoff,at);continue;}
  if(round.season!==s.id||round.start!==s.start)continue;
  const record={at,...round,signature:JSON.stringify([at,round.receivers,[...round.received].sort(),round.sent])};
  const old=rows.get(row.idRozpiski);
  if(old&&old.signature!==record.signature)return neutral('Sprzeczne kopie rozpiski w archiwum.');
  rows.set(row.idRozpiski,record);
 }
 const sorted=[...rows.values()].filter(r=>r.sent>0&&r.at>cutoff).sort((a,b)=>a.at-b.at);
 const waitStreak=Object.create(null);
 for(const p of members){
  const id=String(p.id);let seen=false,n=0;
  for(const r of sorted){
   const same=r.receivers.find(x=>x.id===id);
   if(!same)continue;
   // Another nickname under the same ID is not evidence about the current player.
   if(same.nick!==p.nazwa){seen=false;n=0;continue;}
   seen=true;n=r.received.has(same.nick)?0:n+1;
  }
  if(seen)waitStreak[id]=n;
 }
 const reason=sorted.length?null:'Licznik ruszy po pierwszej nowej, zakończonej wymianie tego rodzaju.';
 return {ready:true,reason,rounds:sorted.length,waitStreak};
}

// Current collections only. A circle needs gold and diamond cards, a round sends one kind.
export function ordinaryTableRows({input,kind,waitStreak={}}){
 const type=ORDINARY_KINDS[kind],{allDecks,allMembers,params:{posiadane,duplikaty},policy}=input;
 const receivers=new Set(policy?.receiverIds??allMembers.map(p=>String(p.id))),donors=new Set(policy?.donorIds??allMembers.map(p=>String(p.id)));
 return allMembers.map(p=>{
  const id=String(p.id);let gold=0,diamond=0,available=0;
  const open=receivers.has(id)&&(policy?.receiveLimits?.[id]??1)>0;
  for(const t of allDecks)for(const c of t.karty){
   const suffix=`_${t.id}_${c.nazwa}`;
   if(posiadane[p.id+suffix]===true)continue;
   if(c.typ==='złota')gold++;else diamond++;
   if(c.typ===type&&open&&allMembers.some(d=>d!==p&&donors.has(String(d.id))&&posiadane[d.id+suffix]===true&&duplikaty[d.id+suffix]===true))available++;
  }
  const missing=gold+diamond,streak=own(waitStreak,id)?waitStreak[id]:null;
  return {id,name:p.nazwa,gold,diamond,missing,ofKind:type==='złota'?gold:diamond,available,streak,near:missing===5||missing===6};
 }).filter(r=>r.ofKind>0&&(r.streak>0||r.missing<=6))
  .sort((a,b)=>(b.streak??-1)-(a.streak??-1)||a.missing-b.missing||a.name.localeCompare(b.name,'pl'));
}
