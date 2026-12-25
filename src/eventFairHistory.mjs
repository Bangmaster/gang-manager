import {historyTime} from './historySeason.mjs';
import {normalizeContinuitySource,reconcileContinuity} from './eventV4Continuity.mjs';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.trim().length>0;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const neutral=reason=>({ready:false,reason,rounds:0,waitStreak:{}});
// History measures completed rounds without a confirmed send to a member,
// NOT historical availability of a legal donation. No write or guessed identity.
export function eventFairHistory({history,ready,source,members,approvals,eventEpoch,activeId}={}){
 const s=normalizeContinuitySource(source);
 if(ready!==true||!s||!Array.isArray(history)||history.length>50||!text(eventEpoch)||!Array.isArray(members))return neutral('Brak potwierdzonej historii.');
 const ids=new Map(members.map(p=>[String(p.id),p.nazwa]));
 if(ids.size!==members.length)return neutral('Niejednoznaczny skład.');
 const approved=reconcileContinuity(approvals,members).filter(a=>a.seasonId===s.seasonId&&a.seasonStart===s.seasonStart&&Number.isSafeInteger(a.since)&&a.since>=s.seasonStart&&a.since<=s.now);
 const rounds=new Map();
 for(const row of history){
  if(row?.typWymiany!=='event'||row.algorytm!=='event-v4'||row.eventEpoch!==eventEpoch||row.seasonId!==s.seasonId||row.idRozpiski===activeId)continue;
  if(!['zamkniecie','zamkniecie_niepelnej'].includes(row.powodZamkniecia))continue;
  const at=historyTime(row.data),id=row.idRozpiski,eligible=row.eventPolicy?.receiverIds;
  if(!text(id)||at===null||at>s.now||!Array.isArray(eligible)||eligible.length>20||!eligible.every(text)||new Set(eligible).size!==eligible.length||!Array.isArray(row.wymiany)||row.wymiany.length>20||!obj(row.potwierdzone)||Object.values(row.potwierdzone).some(v=>typeof v!=='boolean'))return neutral('Niejednoznaczne archiwum EVENT.');
  if(at<s.seasonStart)continue;
  const donors=new Set(),donorNames=new Set(),received=new Set(),slots=new Set();let sent=0;
  for(const w of row.wymiany){
   if(!obj(w)||![w.donorId,w.receiverId,w.od,w.do,w.deckId,w.karta].every(text)||w.donorId===w.receiverId||w.rowId!==w.donorId||donors.has(w.donorId)||donorNames.has(w.od)||!eligible.includes(w.receiverId))return neutral('Niejednoznaczne pozycje archiwum EVENT.');
   const slot=JSON.stringify([w.receiverId,w.deckId,w.karta]);if(slots.has(slot))return neutral('Powtórzona karta w archiwum EVENT.');
   slots.add(slot);donors.add(w.donorId);donorNames.add(w.od);
   if(row.potwierdzone[w.od]===true&&own(row.potwierdzone,w.od)){sent++;received.add(w.receiverId);}
   // A historic ID with a different nickname is not evidence for the current player.
   if(ids.has(w.receiverId)&&ids.get(w.receiverId)!==w.do)return neutral('Niejednoznaczna tożsamość w archiwum EVENT.');
  }
  if(Object.keys(row.potwierdzone).some(n=>!donorNames.has(n)&&row.potwierdzone[n]===true)||row.potwierdzonychCount!==sent||row.lacznieWymian!==row.wymiany.length)return neutral('Niespójne potwierdzenia archiwum EVENT.');
  const record={at,eligible:[...eligible].sort(),received:[...received].sort(),sent};
  const signature=JSON.stringify(record);
  if(rounds.has(id)&&rounds.get(id).signature!==signature)return neutral('Sprzeczne kopie rozpiski EVENT.');
  rounds.set(id,{...record,signature});
 }
 const sorted=[...rounds.values()].filter(r=>r.sent>0).sort((a,b)=>a.at-b.at);
 if(new Set(sorted.map(r=>r.at)).size!==sorted.length)return neutral('Niejednoznaczna kolejność wymian EVENT.');
 const waitStreak=Object.create(null);
 for(const a of approved){
  let observed=false,n=0;
  for(const r of sorted){if(r.at<a.since||!r.eligible.includes(a.memberId))continue;observed=true;n=r.received.includes(a.memberId)?0:n+1;}
  if(observed)waitStreak[a.memberId]=n;
 }
 return {ready:true,reason:null,rounds:sorted.length,waitStreak};
}
// Current snapshot only: count actual missing slots and any permitted donor.
export function eventFairPlayers(input){
 const allowed=new Set(input.receiverIds??input.czlonkowie.map(p=>String(p.id))),donors=new Set(input.donorIds??input.czlonkowie.map(p=>String(p.id))),decks=new Set(input.activeDeckIds??input.talieEvent.map(t=>String(t.id)));
 return input.czlonkowie.map(p=>{
  const id=String(p.id);let missing=0,available=0;
  for(const t of input.talieEvent)for(const card of t.karty){const suffix='_'+t.id+'_'+card.nazwa;
   if(input.posiadaneEvent[id+suffix]===true)continue;missing++;
   if(allowed.has(id)&&(input.receiveLimits?.[id]??1)>0&&decks.has(String(t.id))&&[...donors].some(d=>d!==id&&input.duplikatyEvent[d+suffix]===true))available++;
  }
  return {id,missing,available};
 });
}
