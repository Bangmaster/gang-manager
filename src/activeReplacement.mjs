import {seasonReward,unknownReward} from './circleRewards.mjs';
const types=['złote','diamentowe','event'];
const key=(p,t,c)=>p.id+'_'+t.id+'_'+c.nazwa;
const norm=s=>String(s??'').toLowerCase().replace(/ą/g,'a').replace(/ć/g,'c').replace(/ę/g,'e').replace(/ł/g,'l').replace(/ń/g,'n').replace(/ó/g,'o').replace(/ś/g,'s').replace(/[źż]/g,'z');
const same=(a,b)=>a&&b&&['od','do','talia','karta'].every(k=>a[k]===b[k]);
const thresholds=[[20,100],[40,250],[60,500],[80,1000],[100,2500],[110,3500],[120,5000],[135,2000]];
export function activeCollection(main,event,round=main?.aktywnaWymiana){
 const kind=round?.typWymiany,isEvent=kind==='event';
 const decks=isEvent?event?.talieEvent:main?.talie,owned=isEvent?event?.posiadaneEvent:main?.posiadane,duplicates=isEvent?event?.duplikatyEvent:main?.duplikaty;
 const valid=types.includes(kind)&&Array.isArray(main?.czlonkowie)&&Array.isArray(decks)&&decks.length>0&&owned!=null&&duplicates!=null;
 return {kind:valid?kind:null,isEvent,valid,czlonkowie:(main?.czlonkowie||[]).map(p=>isEvent?{...p,krag:p.kragEvent??1}:p),
  talie:(isEvent?event?.talieEvent:main?.talie)||[],posiadane:(isEvent?event?.posiadaneEvent:main?.posiadane)||{},duplikaty:(isEvent?event?.duplikatyEvent:main?.duplikaty)||{}};
}
export function activeCardWriter(ctx,ordinary,event){return ctx.valid?(ctx.isEvent?event:ordinary):undefined;}
export function replacementPolicy(params){return {kind:params.typWymiany,receiverIds:params.czlonkowie.map(p=>String(p.id)),deckIds:params.talie.map(t=>String(t.id)),receiveLimits:{...params.limitKartOsoby},...(params.maxKartNaOsobe>0?{maxReceived:params.maxKartNaOsobe}:{})};}
function confirmed(round,nick){return !!(round.potwierdzone?.[nick]??Object.entries(round.potwierdzone||{}).find(([n])=>norm(n)===norm(nick))?.[1]);}
function unique(xs,name){const a=xs.filter(x=>x.nazwa===name);return a.length===1?a[0]:null;}
function findRow(ctx,r){
 const d=unique(ctx.czlonkowie,r.od),p=unique(ctx.czlonkowie,r.do),t=unique(ctx.talie,r.talia),c=t&&unique(t.karty,r.karta);
 if(!d||!p||!t||!c||String(d.id)===String(p.id)||c.typ!==(ctx.kind==='złote'?'złota':'diamentowa'))return null;
 return {d,p,t,c,receive:key(p,t,c),donate:key(d,t,c)};
}
// Counterfactual: remove only the edited row, retain the actual collection and
// count only remaining pending gifts which are still backed by a known duplicate.
export function replacementAlternatives(ctx,round,index){
 if(!ctx.valid||!Number.isInteger(index)||!Array.isArray(round?.wymiany)||!round.wymiany[index]||(round.replacementPolicy?.kind&&round.replacementPolicy.kind!==ctx.kind))return [];
 const old=round.wymiany[index],donor=unique(ctx.czlonkowie,old.od);
 if(!donor||(Array.isArray(round.replacementPolicy?.donorIds)&&!round.replacementPolicy.donorIds.includes(String(donor.id))))return [];
 const {posiadane:owned,duplikaty:dup,talie:decks,czlonkowie:members}=ctx;
 const simulated={...owned},scheduled=new Set(),counts=new Map();
 for(let i=0;i<round.wymiany.length;i++){
  if(i===index)continue;
  const r=round.wymiany[i],resolved=findRow(ctx,r);
  if(!resolved)continue;
  const {p,receive,donate}=resolved;
  scheduled.add(receive);counts.set(String(p.id),(counts.get(String(p.id))||0)+1);
  if(!confirmed(round,r.od)&&owned[donate]===true&&dup[donate]===true)simulated[receive]=true;
 }
 const candidates=[],type=ctx.kind==='złote'?'złota':'diamentowa';
 for(const p of members){
  if(String(p.id)===String(donor.id)||(Array.isArray(round.replacementPolicy?.receiverIds)&&!round.replacementPolicy.receiverIds.includes(String(p.id))))continue;
  // Older published rounds do not store generator caps. Do not invent a cap.
  // If explicit limits are present, never exceed them.
  const cap=round.replacementPolicy?.receiveLimits?.[String(p.id)]??round.replacementPolicy?.maxReceived;
  if(Number.isInteger(cap)&&cap>=0&&(counts.get(String(p.id))||0)>=cap)continue;
  const total=decks.reduce((n,t)=>n+t.karty.length,0);
  const before=decks.reduce((n,t)=>n+t.karty.filter(c=>simulated[key(p,t,c)]===true).length,0);
  for(const t of decks){
   if(Array.isArray(round.replacementPolicy?.deckIds)&&!round.replacementPolicy.deckIds.includes(String(t.id)))continue;
   const gaps=t.karty.filter(c=>simulated[key(p,t,c)]!==true);
   const brakT=gaps.filter(c=>c.typ===type).length,brakO=gaps.length-brakT;
   for(const c of gaps){
    const row={od:old.od,do:p.nazwa,talia:t.nazwa,karta:c.nazwa};
    if(c.typ!==type||same(row,old)||scheduled.has(key(p,t,c))||owned[key(p,t,c)]===true||owned[key(donor,t,c)]!==true||dup[key(donor,t,c)]!==true)continue;
    // A donor can only send once per round; a malformed historic multi-row
    // donor cannot be safely assigned another card.
    if(round.wymiany.some((r,i)=>i!==index&&norm(r.od)===norm(old.od)))continue;
    const complete=gaps.length===1,circle=before+1===total,unknown=unknownReward(t,p.krag??1,ctx.isEvent);
    const prize=unknown?null:seasonReward(t,p.krag??1,ctx.isEvent);
    const reached=ctx.isEvent?null:thresholds.find(([n])=>before<n&&before+1>=n);
    const bonus=reached?.[1]??0,immediate=complete&&unknown?null:(complete?prize:0)+bonus;
    candidates.push({...row,nagroda:prize,zamknieTalie:complete,circle,progBonus:bonus,nastepnyProg:reached?{prog:reached[0]}:null,brakujeDoProg:reached?reached[0]-before:null,
     faza:brakT*10+brakO,brakTCount:brakT,brakOCount:brakO,trudna:[10,11,12,14,15].includes(t.numer),
     immediate,unknownReward:unknown,beforeDeck:t.karty.length-gaps.length,afterDeck:t.karty.length-gaps.length+1,deckSize:t.karty.length});
   }
  }
 }
 // Ordinary: known immediate AMMO descending, unknown reward not fabricated;
 // then actual closure / circle / readiness. Legacy EVENT retains circle and
 // completion priority, not a fictional sum of priority points.
 return candidates.sort((a,b)=>
  (ctx.isEvent?(Number(b.circle)-Number(a.circle)||Number(b.zamknieTalie)-Number(a.zamknieTalie)||(b.nagroda??-1)-(a.nagroda??-1)):
  ((b.immediate??-1)-(a.immediate??-1)||Number(b.circle)-Number(a.circle)||Number(b.zamknieTalie)-Number(a.zamknieTalie)))||
  a.faza-b.faza||(b.nagroda??-1)-(a.nagroda??-1)||a.do.localeCompare(b.do)||a.talia.localeCompare(b.talia)||a.karta.localeCompare(b.karta));
}
// Transaction reuses the same current-data gate, not stale UI metadata.
export function checkedReplacement(main,event,round,request){
 const {index,row}=request??{};
 const ctx=activeCollection(main,event,round),old=round?.wymiany?.[index];
 if(!ctx.valid||!old||!same(old,request.before)||!row||row.od!==old.od)throw Error('Rozpiska lub typ wymiany zmienił się.');
 const selected=replacementAlternatives(ctx,round,index).find(a=>same(a,row));
 if(!selected)throw Error('Podmiana nie jest już dostępna w aktualnej kolekcji.');
 // Keep row shape compatible with legacy readers, never persist UI estimates.
 const rows=round.wymiany.map((r,i)=>i===index?{od:selected.od,do:selected.do,talia:selected.talia,karta:selected.karta}:r);
 return {rows,donor:old.od};
}
