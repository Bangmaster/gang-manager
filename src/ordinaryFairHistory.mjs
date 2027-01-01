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

const norm=v=>String(v).trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/ł/g,'l');

// A round published with receiver data is exact. An older one (no fairRound) is
// read from nicknames and confirmations only, so its result is an estimate.
function readRound(row){
 const m=row.fairRound,old=m===undefined;
 if(!old){
  if(!obj(m)||m.v!==1||!Array.isArray(m.receivers)||m.receivers.length>20||!m.receivers.every(r=>text(r?.id)&&text(r?.nick)))return null;
  if(new Set(m.receivers.map(r=>r.id)).size!==m.receivers.length||new Set(m.receivers.map(r=>r.nick)).size!==m.receivers.length)return null;
 }
 if(!Array.isArray(row.wymiany)||row.wymiany.length>20||!row.wymiany.every(w=>text(w?.od)&&text(w?.do)))return null;
 if(!obj(row.potwierdzone)||Object.values(row.potwierdzone).some(v=>typeof v!=='boolean'))return null;
 if(new Set(row.wymiany.map(w=>w.od)).size!==row.wymiany.length)return null;
 const confirmed=new Set(Object.keys(row.potwierdzone).filter(k=>row.potwierdzone[k]===true).map(norm));
 const received=new Set();let sent=0;
 for(const w of row.wymiany)if(confirmed.has(norm(w.od))){sent++;received.add(norm(w.do));}
 return old?{estimated:true,received,sent}:{estimated:false,season:m.seasonId,start:m.seasonStart,receivers:m.receivers,received,sent};
}

// First trace of each nickname in this season (war rosters and exchanges). Old
// rounds are not counted against someone before that trace.
function firstSeen(history,walki,start){
 const seen=new Map();
 const mark=(nick,at)=>{if(!text(nick)||at===null||(start!==null&&at<start))return;const k=norm(nick);if(!seen.has(k)||at<seen.get(k))seen.set(k,at);};
 // War dates may be date-only, which is precise enough for a first trace.
 for(const w of Array.isArray(walki)?walki:[]){const v=w?.data,t=typeof v==='number'?v:Date.parse(v),at=Number.isFinite(t)?t:null;for(const g of Array.isArray(w?.gracze)?w.gracze:[])mark(g?.nazwa,at);}
 for(const row of history){const at=historyTime(row?.data)??historyTime(row?.id);for(const x of Array.isArray(row?.wymiany)?row.wymiany:[]){mark(x?.od,at);mark(x?.do,at);}}
 return seen;
}

// A member added in the app gets Date.now() as ID, so the ID tells when they joined
// or came back. Short IDs from the first roster are not times: null means unknown.
const addedAt=id=>{const n=Number(id);return Number.isSafeInteger(n)&&n>1.5e12&&n<1e13?n:null;};

// Counts completed rounds of one kind, in the current season, in which a member
// got no confirmed card. Gold and diamond are counted separately.
export function ordinaryFairHistory({history,ready,members,season,kind,activeId,walki}={}){
 const neutral=reason=>({ready:false,reason,rounds:0,estimatedRounds:0,since:null,waitStreak:{},estimated:{}});
 const s=seasonKey(season);
 if(ready!==true||!s||!ORDINARY_KINDS[kind]||!Array.isArray(history)||history.length>50||!Array.isArray(members))return neutral('Brak potwierdzonej historii.');
 const rows=new Map();let cutoff=-Infinity;
 for(const row of history){
  if(!obj(row)||(activeId&&row.idRozpiski===activeId))continue;
  const other=row.typWymiany==='event'||(row.typWymiany!==kind&&!!ORDINARY_KINDS[row.typWymiany]);
  if(other)continue;
  const at=historyTime(row.data)??historyTime(row.id);
  if(at===null)return neutral('Niejednoznaczna kolejność wymian w archiwum.');
  if(s.start!==null&&at<s.start)continue;
  const round=row.typWymiany===kind?readRound(row):null;
  // Very old entries have no plan ID: their publication time identifies them.
  const planId=text(row.idRozpiski)?row.idRozpiski:round?.estimated?'at:'+at:null;
  // A round we cannot read may hide a delivered card: count only what came after it.
  if(!round||planId===null){cutoff=Math.max(cutoff,at);continue;}
  if(!round.estimated&&(round.season!==s.id||round.start!==s.start))continue;
  const record={at,...round,signature:JSON.stringify([at,round.receivers??null,[...round.received].sort(),round.sent])};
  const old=rows.get(planId);
  if(old&&old.signature!==record.signature)return neutral('Sprzeczne kopie rozpiski w archiwum.');
  rows.set(planId,record);
 }
 const sorted=[...rows.values()].filter(r=>r.sent>0&&r.at>cutoff).sort((a,b)=>a.at-b.at);
 const seenAt=firstSeen(history,walki,s.start),waitStreak=Object.create(null),estimated=Object.create(null);
 for(const p of members){
  const id=String(p.id),key=norm(p.nazwa),added=addedAt(id);
  const unique=members.filter(q=>norm(q.nazwa)===key).length===1;
  // Nothing to wait for yet: added after every round that could not be read.
  let seen=added!==null&&added>cutoff,n=0,guess=false;
  for(const r of sorted){
   // Rounds from before joining (or coming back) are never counted against a member.
   if(added!==null&&r.at<added)continue;
   if(r.estimated){
    if(!unique||!(seenAt.get(key)<=r.at)){if(added!==null)seen=false;continue;}
   }else{
    const same=r.receivers.find(x=>x.id===id);
    if(!same)continue;
    // Another nickname under the same ID is not evidence about the current player.
    if(same.nick!==p.nazwa){seen=false;n=0;guess=false;continue;}
   }
   seen=true;
   if(r.received.has(key)){n=0;guess=false;}else{n++;guess=guess||r.estimated;}
  }
  if(seen){waitStreak[id]=n;if(guess)estimated[id]=true;}
 }
 const reason=sorted.length?null:'Brak zakończonych wymian tego rodzaju z potwierdzonymi wysyłkami w tym sezonie.';
 return {ready:true,reason,rounds:sorted.length,estimatedRounds:sorted.filter(r=>r.estimated).length,since:sorted[0]?.at??null,waitStreak,estimated};
}

// Current collections only, same row rules as EVENT V4: members who were passed
// over or are 5–6 cards from a circle. A round sends one kind of card.
export function ordinaryTableRows({input,kind,waitStreak={},estimated={}}){
 const type=ORDINARY_KINDS[kind],{allDecks,allMembers,params:{posiadane,duplikaty},policy}=input;
 const receivers=new Set(policy?.receiverIds??allMembers.map(p=>String(p.id))),donors=new Set(policy?.donorIds??allMembers.map(p=>String(p.id)));
 return allMembers.map(p=>{
  const id=String(p.id);let missing=0,ofKind=0,available=0;
  const open=receivers.has(id)&&(policy?.receiveLimits?.[id]??1)>0;
  for(const t of allDecks)for(const c of t.karty){
   const suffix=`_${t.id}_${c.nazwa}`;
   if(posiadane[p.id+suffix]===true)continue;
   missing++;
   if(c.typ!==type)continue;
   ofKind++;
   if(open&&allMembers.some(d=>d!==p&&donors.has(String(d.id))&&posiadane[d.id+suffix]===true&&duplikaty[d.id+suffix]===true))available++;
  }
  const streak=own(waitStreak,id)?waitStreak[id]:null;
  return {id,name:p.nazwa,missing,ofKind,available,streak,estimated:estimated[id]===true,near:missing===5||missing===6};
 }).filter(r=>r.ofKind>0&&((r.streak??0)>0||r.near))
  // Longest waiting first, then closest to closing the circle.
  .sort((a,b)=>(b.streak??0)-(a.streak??0)||a.missing-b.missing||a.id.localeCompare(b.id));
}
