import {STRATEGIES,exactTargets} from './tradeStrategyCore.mjs';
// Dedicated client-side EVENT V4 lifecycle. No Firebase dependency.
import {prepareEventCollections} from './eventV4LiveData.mjs';
import {eventRoundBinding,isGuardedEventPlan} from './eventV4Publication.mjs';
import {prepareEventV4Validator} from './eventV4Priority.mjs';
const fail=m=>{throw Error(m)};
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const text=v=>typeof v==='string'&&v.trim()&&v.length<=200;
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const cardKey=(p,t,c)=>p+'_'+t+'_'+c;
const rowKeys=['rowId','donorId','receiverId','deckId','od','do','talia','karta'];
const admin=a=>a.rola==='admin'||a.rola==='zastepca';
const confirmed=(w,r)=>own(w.potwierdzone,r.od)&&w.potwierdzone[r.od]===true;
function round(main,request,actor){
 const w=main?.aktywnaWymiana;
 if(!obj(w)||!isGuardedEventPlan(w)||w.eventV4Schema!==1||w.algorytm!=='event-v4'||w.typWymiany!=='event'||!text(w.idRozpiski)||!Number.isSafeInteger(w.wersjaRozpiski)||w.wersjaRozpiski<0||w.wersjaRozpiski>=Number.MAX_SAFE_INTEGER||!text(w.eventEpoch)||w.eventEpoch==='legacy'||typeof w.eventBinding!=='string'||!obj(w.eventPolicy)||!Array.isArray(w.wymiany)||w.wymiany.length>20||!obj(w.potwierdzone)||!obj(w.potwierdzoneTs)||!obj(w.logiPotwierdzen))fail('Brak prawidłowej aktywnej rozpiski EVENT V4.');
 if(request?.id!==w.idRozpiski||request?.revision!==w.wersjaRozpiski)fail('Rozpiska zmieniła się. Odśwież widok.');
 if(!obj(actor)||!text(actor.login)||!['admin','zastepca','czlonek'].includes(actor.rola))fail('Brak uprawnień operatora.');
 const rows=w.wymiany;
 if(rows.some(r=>!obj(r)||Object.keys(r).length!==rowKeys.length||!rowKeys.every(k=>own(r,k)&&text(r[k]))||r.rowId!==r.donorId||r.donorId===r.receiverId)||new Set(rows.map(r=>r.rowId)).size!==rows.length||new Set(rows.map(r=>r.od)).size!==rows.length||new Set(rows.map(r=>cardKey(r.receiverId,r.deckId,r.karta))).size!==rows.length)fail('Nieprawidłowe pozycje rozpiski.');
 if(Object.entries(w.potwierdzone).some(([nick,v])=>v!==true||!rows.some(r=>r.od===nick)))fail('Niespójne potwierdzenia.');
 if(Object.keys(w.potwierdzoneTs).some(nick=>!own(w.potwierdzone,nick))||Object.keys(w.potwierdzone).some(nick=>!own(w.potwierdzoneTs,nick)))fail('Niespójne znaczniki potwierdzeń.');
 return w;
}
function current(main,event,season,w){
 if(event?.eventEpoch!==w.eventEpoch||season?.seasonId!==w.seasonId||season?.seasonStart!==w.seasonStart)fail('Event lub sezon zmienił się. Zamknij rozpiskę po weryfikacji.');
 const {data}=prepareEventCollections({gangData:main,eventData:event});
 if(eventRoundBinding(data)!==w.eventBinding)fail('Skład, kręgi lub katalog zmieniły się. Zamknij rozpiskę po weryfikacji.');
 return data;
}
function checkedPolicy(p){
 const legacy=['lastRound','receiverIds','donorIds','activeDeckIds','receiveLimits'],fields=p.strategy===undefined?legacy:[...legacy,'strategy','requestedCounts'];
 if(Object.keys(p).length!==fields.length||!fields.every(k=>own(p,k))||typeof p.lastRound!=='boolean'||!obj(p.receiveLimits)||Object.values(p.receiveLimits).some(v=>!Number.isSafeInteger(v)||v<0||v>4)||fields.slice(1,4).some(k=>!Array.isArray(p[k])||p[k].some(v=>!text(v))))fail('Nieprawidłowa polityka rozpiski.');
 if(p.strategy!==undefined){
  if(!STRATEGIES.includes(p.strategy))fail('Nieprawidłowa strategia rozpiski.');
  const targets=exactTargets(p.requestedCounts,p.receiverIds,4);
  if(Object.entries(targets).some(([id,n])=>p.receiveLimits[id]!==n))fail('Niespójna wymagana liczba kart.');
 }
 return p;
}
function displayRow(data,rowId,replacement){
 if(!obj(replacement)||Object.keys(replacement).length!==3||!['receiverId','deckId','card'].every(k=>own(replacement,k)&&text(replacement[k])))fail('Nieprawidłowa podmiana.');
 const d=data.members.find(p=>String(p.id)===rowId),p=data.members.find(p=>String(p.id)===replacement.receiverId),t=data.eventData.talieEvent.find(t=>String(t.id)===replacement.deckId);
 if(!d||!p||!t||!t.karty.some(c=>c.nazwa===replacement.card&&c.typ==='diamentowa'))fail('Nieznana karta lub członek.');
 return {rowId,donorId:rowId,receiverId:replacement.receiverId,deckId:replacement.deckId,od:d.nazwa,do:p.nazwa,talia:t.nazwa,karta:replacement.card};
}
function prepareRowsVerification(data,w,rows){
 const e=data.eventData,has={...e.posiadaneEvent},dup={...e.duplikatyEvent};
 for(const r of rows.filter(r=>confirmed(w,r))){
  const canonical=displayRow(data,r.rowId,{receiverId:r.receiverId,deckId:r.deckId,card:r.karta});
  if(rowKeys.some(k=>r[k]!==canonical[k]))fail('Tożsamość pozycji zmieniła się.');
  if(confirmed(w,r)){
   const receive=cardKey(r.receiverId,r.deckId,r.karta),donate=cardKey(r.donorId,r.deckId,r.karta);
   if(has[receive]!==true)fail('Potwierdzona karta nie jest już w kolekcji. Wymaga ręcznej weryfikacji.');
   // Counterfactual ONLY for validating the complete round cap including
   // already executed rows. Never write these reconstructed flags to Firebase.
   has[receive]=false;dup[receive]=false;has[donate]=true;dup[donate]=true;
  }
 }
 const validate=prepareEventV4Validator({...checkedPolicy(w.eventPolicy),eventEpoch:e.eventEpoch,talieEvent:e.talieEvent,czlonkowie:data.members,posiadaneEvent:has,duplikatyEvent:dup});
 return next=>{
  for(const r of next){
   const canonical=displayRow(data,r.rowId,{receiverId:r.receiverId,deckId:r.deckId,card:r.karta});
   if(rowKeys.some(k=>r[k]!==canonical[k]))fail('Tożsamość pozycji zmieniła się.');
  }
 // Check pending rows against actual current stock too, independently of
 // reconstruction (a confirmed recipient may also appear as a donor).
 for(const r of next.filter(r=>!confirmed(w,r))){
  if(e.duplikatyEvent[cardKey(r.donorId,r.deckId,r.karta)]!==true||e.posiadaneEvent[cardKey(r.receiverId,r.deckId,r.karta)]===true)fail('Karta nadawcy lub odbiorcy zmieniła się. Sprawdź rozpiskę.');
 }
  return validate(next.map(r=>({donorId:r.donorId,receiverId:r.receiverId,deckId:r.deckId,card:r.karta})));
 };
}
function verifyRows(data,w,rows){return prepareRowsVerification(data,w,rows)(rows);}
// One immutable read-only context for a single row's alternatives. Actual
// transaction still rebuilds current data and verifies the selected row.
export function prepareEventReplacementEvaluator({main,event,season,request,actor,ready=false}={}){
 if(ready!==true)fail('Brak aktualnych danych serwera.');
 const w=round(main,request,actor),row=w.wymiany.find(r=>r.rowId===request.rowId);
 if(request.action!=='replace'||!row||!admin(actor))fail('Nieprawidłowa podmiana lub brak uprawnień.');
 if(confirmed(w,row))fail('Potwierdzona wysyłka jest niezmienna.');
 if(Object.keys(w.logiPotwierdzen).length>=200)fail('Limit operacji rozpiski. Zamknij wymianę.');
 const data=current(main,event,season,w),verify=prepareRowsVerification(data,w,w.wymiany);
 return replacement=>{
  const nextRow=displayRow(data,row.rowId,replacement),rows=w.wymiany.map(r=>r.rowId===row.rowId?nextRow:r);
  return {kind:'replace',row,replacement:nextRow,rows,revision:w.wersjaRozpiski+1,score:verify(rows)};
 };
}
export function planEventLifecycle({main,event,season,request,actor,ready=false}={}){
 if(ready!==true)fail('Brak aktualnych danych serwera.');
 const w=round(main,request,actor),rows=w.wymiany;
 if(request.action==='close'){
  if(!admin(actor))fail('Tylko administrator może zamknąć wymianę.');
  const completed=rows.filter(r=>confirmed(w,r)).length;
  if(completed!==rows.length&&request.allowIncomplete!==true)fail('Potwierdź zamknięcie niepełnej wymiany.');
  return {kind:'close',round:w,completed};
 }
 if(!['confirm','replace','remove'].includes(request.action))fail('Nieobsługiwana operacja. Potwierdzonej wysyłki nie cofamy automatycznie.');
 const row=rows.find(r=>r.rowId===request.rowId);if(!row)fail('Nieznana pozycja rozpiski.');
 if(request.action==='confirm'){
  if(!admin(actor)&&actor.login!==row.od)fail('Możesz potwierdzić tylko własną wysyłkę.');
 }else{
  if(!admin(actor))fail('Tylko administrator może zmienić rozpiskę.');
  if(confirmed(w,row))fail('Potwierdzona wysyłka jest niezmienna.');
 }
 const data=current(main,event,season,w);
 if(request.action==='confirm'){
  verifyRows(data,w,rows);
  if(confirmed(w,row))return {kind:'noop'};
  if(Object.keys(w.logiPotwierdzen).length>=200)fail('Limit operacji rozpiski. Zamknij wymianę.');
  return {kind:'confirm',row,cardKey:cardKey(row.receiverId,row.deckId,row.karta),revision:w.wersjaRozpiski+1};
 }
 if(Object.keys(w.logiPotwierdzen).length>=200)fail('Limit operacji rozpiski. Zamknij wymianę.');
 const replacement=request.action==='replace'?displayRow(data,row.rowId,request.replacement):null;
 const next=replacement?rows.map(r=>r.rowId===row.rowId?replacement:r):rows.filter(r=>r.rowId!==row.rowId);
 const score=verifyRows(data,w,next);
 return {kind:request.action,row,replacement,rows:next,revision:w.wersjaRozpiski+1,score};
}
export function guardEventRestore(current,imported){
 if(isGuardedEventPlan(current)||isGuardedEventPlan(imported))fail('Nie przywracamy backupu z aktywnym EVENT V4 ani podczas takiej wymiany. Najpierw zakończ i zweryfikuj rozpiskę.');
}
