import React,{useState,useMemo} from 'react';
import {attestContinuity,continuityEvidence,normalizeContinuitySource} from './eventV4Continuity.mjs';
import {StrategyPicker,PlayerDirectives} from './TradeStrategySettings';
import EventV4Preview from './EventV4Preview';
import {prepareLiveEventData,polishCount} from './eventV4LiveData.mjs';
import './eventV4Preview.css';
import {eventFairHistory} from './eventFairHistory.mjs';
import {eventNonSenders} from './ordinaryDonorCheck.mjs';

export function Controls({prepared,source='live',workerFactory,baselineWorkerFactory,historySource,approvals:externalApprovals,onApprovals,membership,publication,fairHistory,fairAdmin=false}){
 const {data,ignored,active}=prepared;
 const [localApprovals,setLocalApprovals]=useState([]),[manualStart,setManualStart]=useState('');
 const [membershipBusy,setMembershipBusy]=useState(false);
 const approvals=membership?.approvals??externalApprovals??localApprovals,setApprovals=onApprovals??setLocalApprovals;
 const engagementSource=useMemo(()=>source==='backup'?normalizeContinuitySource({seasonId:'offline-manual',seasonStart:Date.parse(manualStart),now:Date.parse(prepared.date),walki:prepared.history,ready:!!manualStart}):normalizeContinuitySource(historySource),[source,manualStart,prepared.date,prepared.history,historySource]);
 const evidence=useMemo(()=>continuityEvidence({members:data.members,source:engagementSource,approvals}),[data.members,engagementSource,approvals]);
 const [excludedReceivers,setReceivers]=useState([]);
 const [excludedDonors,setDonors]=useState([]);
 const [excludedDecks,setDecks]=useState([]);
 const [limits,setLimits]=useState({}),[strategy,setStrategy]=useState('balanced');
 const toggle=(setter,id)=>setter(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id]);
 const toggleReceiver=id=>{toggle(setReceivers,id);if(!excludedReceivers.includes(id))setLimits(old=>{const next={...old};delete next[id];return next;});};
 const members=data.members,decks=data.eventData.talieEvent;
 const ids=members.map(p=>String(p.id));
 const fairTrade=useMemo(()=>eventFairHistory({history:fairHistory?.history,ready:source==='live'&&fairHistory?.ready===true,source:engagementSource,members,approvals,eventEpoch:data.eventData.eventEpoch,activeId:fairHistory?.activeId}),[fairHistory,source,engagementSource,members,approvals,data.eventData.eventEpoch]);
 const input={...data,continuity:{source:engagementSource,approvals},receiverIds:ids.filter(id=>!excludedReceivers.includes(id)),donorIds:ids.filter(id=>!excludedDonors.includes(id)),activeDeckIds:decks.map(t=>String(t.id)).filter(id=>!excludedDecks.includes(id)),receiveLimits:limits,strategy,requestedCounts:limits};
 const donorCheck=fairAdmin?{players:eventNonSenders(input),excluded:excludedReceivers,onToggle:toggleReceiver}:null;
 return <div className="ev4-live">
  <section className="ev4-preview">
   <h2>Rzeczywiste kolekcje EVENT</h2>
   <p role="status">{source==='backup'?'Dane z pliku backupu — bez połączenia z serwerem. Stan może być nieaktualny; eksport nie jest atomową migawką obu dokumentów.':'Ostatnie migawki gangu i eventu potwierdzone przez serwer. Podgląd nie jest rezerwacją kart ani atomową migawką obu dokumentów.'}</p>
   <p>{members.length} / 20 członków · 7 talii · 63 karty</p>
   {active&&<p role="alert">Istnieje aktywna rozpiska. Podgląd nie uwzględnia rezerwacji jej niewysłanych kart i nie może jej zastąpić.</p>}
   {ignored>0&&<p>{polishCount(ignored,'wpis','wpisy','wpisów')} spoza bieżącego katalogu i składu pominięto.</p>}
   <details className="ev4-review-panel"><summary>Zaangażowanie ({evidence.verifiedMembers}/{members.length} potwierdzonych)</summary>
    {source==='backup'&&<label className="ev4-review-field">Początek sezonu (czas lokalny)<input type="datetime-local" value={manualStart} onChange={e=>{setManualStart(e.target.value);setApprovals([]);}}/></label>}
    {!engagementSource?<p>Brak potwierdzonego początku sezonu lub historii WALK. Wynik neutralny.</p>:<IdentityReview key={JSON.stringify([engagementSource.seasonId,engagementSource.seasonStart,members.map(p=>[p.id,p.nazwa])])} members={members} source={engagementSource} approvals={approvals} setApprovals={setApprovals} evidence={evidence} membership={membership} onBusy={setMembershipBusy}/>}
   </details>
   <StrategyPicker strategy={strategy} onStrategy={setStrategy}/>
   <details className="ev4-filters"><summary>Filtry wymiany ({input.receiverIds.length} odbiorców / {input.donorIds.length} nadawców)</summary>
    <p>Maksymalnie 3 karty. Wyjątek: dokładnie 4 brakujące karty, jeśli wszystkie 4 domkną cały krąg. Ręczne dyspozycje nie mogą przekroczyć tych zasad.</p>
    <PlayerDirectives members={members} excludedReceivers={excludedReceivers} excludedDonors={excludedDonors} targets={limits} maximum={4}
     onReceiver={toggleReceiver}
     onDonor={id=>toggle(setDonors,id)} onTarget={(id,value)=>setLimits(prev=>{const next={...prev};if(value==='auto')delete next[id];else Object.defineProperty(next,id,{value:Number(value),enumerable:true,writable:true,configurable:true});return next;})}/>
    <h3>Aktywne talie</h3>{decks.map(t=>{const id=String(t.id);return <label className="ev4-filter-deck" key={id}><input type="checkbox" checked={!excludedDecks.includes(id)} onChange={()=>toggle(setDecks,id)}/> {t.numer}. {t.nazwa}</label>})}
    <button onClick={()=>{setReceivers([]);setDonors([]);setDecks([]);setLimits({});}}>Wyczyść filtry</button>
   </details>
  </section>
  {membershipBusy?<section className="ev4-preview"><p role="status">Generowanie wstrzymane do zakończenia zapisu członkostwa.</p></section>:<EventV4Preview data={input} live source={source} fairTrade={fairTrade} fairAdmin={fairAdmin} donorCheck={donorCheck} workerFactory={workerFactory} baselineWorkerFactory={baselineWorkerFactory} publication={source==='live'&&!active&&engagementSource?publication:undefined}/>}
 </div>;
}
export default function EventV4Live({gangData,eventData,gangReady,eventReady,historySource,approvals,onApprovals,membership,onPublish,fairHistory,fairAdmin=false}){
 let prepared;
 try{prepared=prepareLiveEventData({gangData,eventData,gangReady,eventReady});}
 catch(e){return <section className="ev4-preview"><h2>🃏 FAMILY EVENT V4 — LIVE PREVIEW</h2><p role="alert">{e.message}</p><p>Generowanie wstrzymane. Po odzyskaniu poprawnych danych filtry i wynik zostaną wyzerowane.</p></section>}
 const {data}=prepared;
 const source=normalizeContinuitySource(historySource);
 const publication=onPublish&&source&&!prepared.active?{send:onPublish,source:{main:gangData,event:eventData,season:{seasonId:source.seasonId,seasonStart:source.seasonStart},signalAt:source.now,ready:true},revision:JSON.stringify([gangData.czlonkowie,gangData.eventMembershipV1??null,gangData.walki,source.seasonId,source.seasonStart])}:undefined;
 const scope=JSON.stringify([data.eventData.eventEpoch,data.members.map(p=>String(p.id)).sort(),data.eventData.talieEvent.map(t=>String(t.id)).sort()]);
 return <Controls key={scope} prepared={prepared} historySource={historySource} approvals={approvals} onApprovals={onApprovals} membership={membership} publication={publication} fairHistory={fairHistory?{...fairHistory,activeId:gangData.aktywnaWymiana?.idRozpiski}:null} fairAdmin={fairAdmin}/>;
}

function IdentityReview({members,source,approvals,setApprovals,evidence,membership,onBusy}){
 const [selected,setSelected]=useState([]),[since,setSince]=useState(''),[error,setError]=useState('');
 const approved=new Set(evidence.approvedIds),picked=members.filter(p=>selected.includes(String(p.id))&&!approved.has(String(p.id)));
 const [busy,setBusy]=useState(false);
 const change=async(action,ids,since)=>{
  if(!membership||busy)return;
  setBusy(true);onBusy(true);setError('');
  try{const ok=await membership.change({action,memberIds:ids,since,expected:membership.expected,seasonId:source.seasonId,seasonStart:source.seasonStart});if(ok!==true)throw Error('Nie udało się zapisać.');setSelected([]);}
  catch(e){setError(e.message||'Nie udało się zapisać.');}finally{setBusy(false);onBusy(false);}
 };
 const confirm=()=>{try{
  const at=since?Date.parse(since):source.seasonStart;
  const next=picked.map(p=>attestContinuity({members,source,memberId:p.id,since:at}));
  if(!next.length)return;
  // Explicit attestation for the chosen members and exact current nicknames.
  if(membership){void change('confirm',next.map(n=>n.memberId),at);return;}
  setApprovals(old=>[...old.filter(a=>!next.some(n=>n.memberId===a.memberId)),...next]);setSelected([]);setError('');
 }catch(e){setError(e.message)}};
 return <div className="ev4-review">
  <p>Potwierdź tylko osoby, które nieprzerwanie należały do FAMILY pod obecnym nickiem od wybranej daty. Nie trzeba potwierdzać każdej walki. W razie wątpliwości pozostaw neutralne 0,5.</p>
  <p>Sezon od: {new Date(source.seasonStart).toLocaleString('pl-PL')}. {membership?'Potwierdzenia zapisywane w danych gangu, ważne do zmiany sezonu lub tożsamości.':'Potwierdzenia tylko w tej sesji — nie są zapisywane do bazy ani pliku.'}</p>
  <label className="ev4-review-field">Członkostwo od (puste = początek sezonu)<input type="datetime-local" value={since} onChange={e=>setSince(e.target.value)}/></label>
  <button onClick={()=>setSelected(members.filter(p=>!approved.has(String(p.id))).map(p=>String(p.id)))}>Zaznacz niepotwierdzonych</button>
  {members.map(p=>{const id=String(p.id),a=approvals.find(a=>a.memberId===id);return <div className="ev4-review-member" key={id}>
   {approved.has(id)?<><span>{p.nazwa} · potwierdzony od {new Date(a.since).toLocaleString('pl-PL')}</span><button disabled={busy} onClick={()=>membership?void change('revoke',[id]):setApprovals(old=>old.filter(x=>x.memberId!==id))}>Cofnij {p.nazwa}</button></>:<label><input type="checkbox" checked={selected.includes(id)} onChange={e=>setSelected(old=>e.target.checked?[...old,id]:old.filter(x=>x!==id))}/> {p.nazwa}</label>}
  </div>})}
  <button disabled={busy||!picked.length} onClick={confirm}>Potwierdzam ciągłość ({picked.length})</button>
  <button disabled={busy} onClick={()=>{if(membership){void change('clear',[]);return;}setApprovals([]);setSelected([]);}}>Cofnij wszystkie potwierdzenia</button>
  {busy&&<p role="status">Zapisywanie potwierdzeń — oczekiwanie na serwer.</p>}
  <p role="status">Uwzględnione zapisy WALK: {evidence.acceptedRows}. Brak wystarczających danych pozostaje neutralny.</p>
  {evidence.issues.length>0&&<p>Niepewne lub sprzeczne zapisy pominięto ({evidence.issues.length} kategorii).</p>}
  {error&&<p role="alert">{error}</p>}
 </div>;
}
