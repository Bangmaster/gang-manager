import {STRATEGIES,exactTargets} from './tradeStrategyCore.mjs';
// Client consistency guard, not a server authorization boundary.
import {prepareLiveEventData} from './eventV4LiveData.mjs';
import {prepareEventPreview} from './eventV4PreviewInput.mjs';
import {normalizeContinuitySource} from './eventV4Continuity.mjs';
import {membershipExpectation,readMembership} from './eventV4Membership.mjs';
import {validateEventV4} from './eventV4Priority.mjs';
export const EVENT_V4_PUBLICATION_MAX_AGE=120000;
export const isGuardedEventPlan=w=>w!=null&&(w.eventV4Schema!==undefined||w.algorytm==='event-v4');
const fail=m=>{throw Error(m)};
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const stable=v=>Array.isArray(v)?v.map(stable):obj(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
const key=v=>JSON.stringify(stable(v));
const copy=v=>JSON.parse(JSON.stringify(v));
// Bind identities, circles and the catalogue for the life of this round.
// Sort roster/decks by stable ID; ordering alone does not invalidate a round.
export const eventRoundBinding=data=>key({
 members:data.members.slice().sort((a,b)=>String(a.id)<String(b.id)?-1:String(a.id)>String(b.id)?1:0),
 decks:data.eventData.talieEvent.slice().sort((a,b)=>a.numer-b.numer)
});
const text=v=>typeof v==='string'&&v.trim()&&v.length<=200;
const filterKeys=['receiverIds','donorIds','activeDeckIds','receiveLimits','lastRound','strategy','requestedCounts'];
function policy(filters){
 if(!obj(filters)||Object.keys(filters).some(k=>!filterKeys.includes(k))||typeof filters.lastRound!=='boolean')fail('Nieprawidłowe filtry EVENT V4.');
 const out={lastRound:filters.lastRound};
 for(const k of filterKeys.slice(0,3)){
  if(!Array.isArray(filters[k])||filters[k].length>20||filters[k].some(v=>!text(v))||new Set(filters[k]).size!==filters[k].length)fail('Nieprawidłowe filtry EVENT V4.');
  out[k]=filters[k].slice();
 }
 if(!obj(filters.receiveLimits)||Object.keys(filters.receiveLimits).length>20||Object.values(filters.receiveLimits).some(v=>!Number.isSafeInteger(v)||v<0||v>4))fail('Nieprawidłowy limit EVENT V4.');
 out.receiveLimits=copy(filters.receiveLimits);
 if(filters.strategy!==undefined){
  if(!STRATEGIES.includes(filters.strategy))fail('Nieprawidłowa strategia.');
  const requested=exactTargets(filters.requestedCounts??{},out.receiverIds,4);
  if(Object.entries(requested).some(([id,n])=>out.receiveLimits[id]!==n))fail('Niespójna wymagana liczba kart.');
  out.strategy=filters.strategy;out.requestedCounts={...requested};
 }else if(filters.requestedCounts!==undefined)fail('Brak strategii.');
 return out;
}
function state({main,event,season,at,filters,ready}){
 if(ready!==true||!obj(main)||!own(main,'czlonkowie')||!Array.isArray(main.walki))fail('Brak aktualnych danych gangu.');
 if(main.aktywnaWymiana!=null)fail('Aktywna rozpiska — najpierw zakończ poprzednią wymianę.');
 const source=normalizeContinuitySource({seasonId:season?.seasonId,seasonStart:season?.seasonStart,now:at,walki:main.walki,ready});
 if(!source)fail('Brak aktualnego sezonu lub historii WALK.');
 const {data}=prepareLiveEventData({gangData:main,eventData:event,gangReady:true,eventReady:true});
 if(data.members.some(p=>!text(p.nazwa))||data.eventData.talieEvent.some(t=>!text(t.nazwa))||new Set(data.eventData.talieEvent.map(t=>t.nazwa)).size!==7)fail('Niejednoznaczne nazwy talii lub graczy.');
 const prepared=prepareEventPreview({...data,...filters,continuity:{source,approvals:readMembership(main,source)}});
 const signal=prepared.signal;
 // Bind relevant source evidence and scores, not the advancing clock itself.
 const expected=key({input:prepared.input,members:data.members,rosterAndMemory:membershipExpectation(main),seasonId:source.seasonId,seasonStart:source.seasonStart,evidence:signal.identityEvidenceRevision,approved:signal.approvedIds,issues:signal.identityIssues,accepted:signal.acceptedIdentityRows,seasonDetails:signal.periods?.season?.details??null,recentDetails:signal.periods?.recent?.details??null});
 return {data,prepared,expected};
}
function checkedRows(input,rows){
 if(!Array.isArray(rows)||!rows.length||rows.length>20||rows.some(r=>!obj(r)||Object.keys(r).length!==4||!['donorId','receiverId','deckId','card'].every(k=>own(r,k)&&text(r[k]))))fail('Pusta lub nieprawidłowa rozpiska EVENT V4.');
 return validateEventV4(input,rows);
}
// Call only with a fresh real preview and its independently validated worker output.
// This function itself performs no writes; a caller must still explicitly publish.
export function makeEventPublicationRequest({main,event,season,signalAt,filters,previewInput,rows,ready=false}={}){
 const rules=policy(filters),s=state({main,event,season,at:signalAt,filters:rules,ready});
 if(key(previewInput)!==key(s.prepared.input))fail('Podgląd nie odpowiada aktualnym danym. Przelicz rozpiskę.');
 const score=checkedRows(s.prepared.input,rows);
 return {version:1,signalAt,seasonId:season.seasonId,seasonStart:season.seasonStart,filters:rules,expected:s.expected,rows:copy(rows),scoreVector:score.vector.slice()};
}
// Rebuild all relevant data inside the transaction. No reliance on request scores,
// display names, worker metadata, or the preflight server reads as write authority.
export function planEventPublication({main,event,season,request,now,ready=false}={}){
 if(!obj(request)||request.version!==1||!Number.isSafeInteger(now)||!Number.isSafeInteger(request.signalAt)||request.signalAt>now||now-request.signalAt>EVENT_V4_PUBLICATION_MAX_AGE)fail('Podgląd jest nieaktualny. Wygeneruj go ponownie.');
 if(season?.seasonId!==request.seasonId||season?.seasonStart!==request.seasonStart)fail('Sezon zmienił się. Przelicz rozpiskę.');
 const filters=policy(request.filters),s=state({main,event,season,at:request.signalAt,filters,ready});
 if(s.expected!==request.expected)fail('Dane eventu lub zaangażowania zmieniły się. Przelicz rozpiskę.');
 const current=state({main,event,season,at:now,filters,ready});
 if(current.expected!==s.expected)fail('Okno zaangażowania zmieniło się. Przelicz rozpiskę.');
 const score=checkedRows(s.prepared.input,request.rows);
 if(key(score.vector)!==key(request.scoreVector))fail('Wynik rozpiski nie zgadza się z walidacją.');
 const people=new Map(s.data.members.map(p=>[String(p.id),p])),decks=new Map(s.data.eventData.talieEvent.map(t=>[String(t.id),t]));
 const wymiany=request.rows.map(r=>({rowId:r.donorId,donorId:r.donorId,receiverId:r.receiverId,deckId:r.deckId,od:people.get(r.donorId).nazwa,do:people.get(r.receiverId).nazwa,talia:decks.get(r.deckId).nazwa,karta:r.card}));
 return {eventV4Schema:1,algorytm:'event-v4',typWymiany:'event',eventEpoch:s.data.eventData.eventEpoch,seasonId:season.seasonId,seasonStart:season.seasonStart,signalAt:request.signalAt,eventPolicy:filters,eventBinding:eventRoundBinding(s.data),wymiany,data:new Date(now).toISOString(),potwierdzone:{}};
}
