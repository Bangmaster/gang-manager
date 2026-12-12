import React,{useState} from 'react';
import EventV4Preview from './EventV4Preview';
import {prepareLiveEventData,polishCount} from './eventV4LiveData.mjs';
import './eventV4Preview.css';

export function Controls({prepared,source='live',workerFactory}){
 const {data,ignored,active}=prepared;
 const [excludedReceivers,setReceivers]=useState([]);
 const [excludedDonors,setDonors]=useState([]);
 const [excludedDecks,setDecks]=useState([]);
 const [limits,setLimits]=useState({});
 const toggle=(setter,id)=>setter(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id]);
 const members=data.members,decks=data.eventData.talieEvent;
 const ids=members.map(p=>String(p.id));
 const input={...data,receiverIds:ids.filter(id=>!excludedReceivers.includes(id)),donorIds:ids.filter(id=>!excludedDonors.includes(id)),activeDeckIds:decks.map(t=>String(t.id)).filter(id=>!excludedDecks.includes(id)),receiveLimits:limits};
 return <div className="ev4-live">
  <section className="ev4-preview">
   <h2>Rzeczywiste kolekcje EVENT</h2>
   <p role="status">{source==='backup'?'Dane z pliku backupu — bez połączenia z serwerem. Stan może być nieaktualny; eksport nie jest atomową migawką obu dokumentów.':'Ostatnie migawki gangu i eventu potwierdzone przez serwer. Podgląd nie jest rezerwacją kart ani atomową migawką obu dokumentów.'}</p>
   <p>{members.length} / 20 członków · 7 talii · 63 karty</p>
   {active&&<p role="alert">Istnieje aktywna rozpiska. Podgląd nie uwzględnia rezerwacji jej niewysłanych kart i nie może jej zastąpić.</p>}
   {ignored>0&&<p>{polishCount(ignored,'wpis','wpisy','wpisów')} spoza bieżącego katalogu i składu pominięto.</p>}
   <details className="ev4-filters"><summary>Filtry wymiany ({input.receiverIds.length} odbiorców / {input.donorIds.length} nadawców)</summary>
    <p>Maksymalnie 3 karty. Wyjątek: dokładnie 4 brakujące karty, jeśli wszystkie 4 domkną cały krąg. Własny limit może być niższy.</p>
    {members.map(p=>{const id=String(p.id);return <div className="ev4-filter-row" key={id}><strong>{p.nazwa} · K{p.kragEvent}</strong>
     <label><input type="checkbox" checked={!excludedReceivers.includes(id)} onChange={()=>toggle(setReceivers,id)}/> Odbiorca {p.nazwa}</label>
     <label><input type="checkbox" checked={!excludedDonors.includes(id)} onChange={()=>toggle(setDonors,id)}/> Nadawca {p.nazwa}</label>
     <label><span>Limit {p.nazwa}</span><select aria-label={'Limit '+p.nazwa} value={Object.prototype.hasOwnProperty.call(limits,id)?limits[id]:'auto'} onChange={e=>{const value=e.target.value;setLimits(prev=>{const next={...prev};if(value==='auto')delete next[id];else Object.defineProperty(next,id,{value:Number(value),enumerable:true,writable:true,configurable:true});return next;});}}><option value="auto">Automatyczny</option>{Array.from({length:5},(_,n)=><option key={n} value={n}>{n}</option>)}</select></label>
    </div>})}
    <h3>Aktywne talie</h3>{decks.map(t=>{const id=String(t.id);return <label className="ev4-filter-deck" key={id}><input type="checkbox" checked={!excludedDecks.includes(id)} onChange={()=>toggle(setDecks,id)}/> {t.numer}. {t.nazwa}</label>})}
    <button onClick={()=>{setReceivers([]);setDonors([]);setDecks([]);setLimits({});}}>Wyczyść filtry</button>
   </details>
  </section>
  <EventV4Preview data={input} live source={source} workerFactory={workerFactory}/>
 </div>;
}
export default function EventV4Live({gangData,eventData,gangReady,eventReady}){
 let prepared;
 try{prepared=prepareLiveEventData({gangData,eventData,gangReady,eventReady});}
 catch(e){return <section className="ev4-preview"><h2>🃏 FAMILY EVENT V4 — LIVE PREVIEW</h2><p role="alert">{e.message}</p><p>Generowanie wstrzymane. Po odzyskaniu poprawnych danych filtry i wynik zostaną wyzerowane.</p></section>}
 const {data}=prepared;
 const scope=JSON.stringify([data.eventData.eventEpoch,data.members.map(p=>String(p.id)).sort(),data.eventData.talieEvent.map(t=>String(t.id)).sort()]);
 return <Controls key={scope} prepared={prepared}/>;
}
