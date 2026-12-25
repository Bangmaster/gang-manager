import React,{useMemo,useState} from 'react';
import ReactDOM from 'react-dom/client';
import {Controls} from '../src/EventV4Live';
import {prepareEventCollections} from '../src/eventV4LiveData.mjs';
import {demoFixture} from '../src/eventV4Demo.mjs';
/* global __EVENT_OFFLINE_WORKER__, __FAMILY_CANDIDATE_SHA__ */
function makeWorker(){
 const url=URL.createObjectURL(new Blob([__EVENT_OFFLINE_WORKER__],{type:'text/javascript'}));
 try{return new Worker(url);}finally{URL.revokeObjectURL(url);}
}
const scenarios={
 six:['6 → 4 kart · koszt 4k','TEST 1 potrzebuje dwóch kart, TEST 2 konkuruje o zamknięcie 4k. BALANCED może przygotować krąg TEST 1 kosztem jednego domknięcia 4k.'],
 five:['5 → 4 kart · koszt 4k','TEST 1 brakuje jednej karty do przygotowania kręgu. W finale pierwszeństwo ma zamknięcie 4k TEST 2.'],
 protect12:['Ochrona 12k kontra 11k','TEST 1 może zamknąć 11k i przygotować krąg. TEST 2 zamyka 12k tym samym nadawcą. Wygrywa 12k.'],
 protect11:['Ochrona 11k','TEST 1 może przygotować krąg, ale TEST 2 zamknąć 11k. Wygrywa 11k.'],
 protect10:['Ochrona 10k','TEST 1 może przygotować krąg, ale TEST 2 zamknąć 10k. Wygrywa 10k.'],
 budget:['Koszt dwóch talii zabroniony','Do przygotowania kręgu TEST 1 potrzeba dwóch kart. Obaj nadawcy mogą zamknąć talie 4k i 3k dla TEST 2 i TEST 3. Wygrywają oba domknięcia.'],
 circle:['Następna wymiana: 4 → 0','Po przygotowaniu TEST 1 ma cztery brakujące karty i czterech różnych nadawców. Pełny krąg powinien zostać zamknięty.'],
 seven:['7 brakujących kart','TEST 1 nie kwalifikuje się do przygotowania; zamknięcie 4k TEST 2 pozostaje priorytetem.'],
 scarce:['6 brakujących, tylko jeden nadawca','TEST 1 nie może zejść do czterech. Nie poświęcamy zamknięcia 4k TEST 2.'],
 fair:['Równoważna okazja po 3 wymianach','TEST 1 oraz TEST 2 mają po 9 brakujących kart. TEST 2 nie dostał kart w trzech rundach; przy tej samej dostępnej karcie powinien wygrać.'],
 fairTier:['Remis dwóch domknięć 11k','Dwa identyczne domknięcia 11k, jeden nadawca. TEST 2 czekał trzy wymiany i powinien dostać kartę bez utraty nagrody.'],
 profit:['Dochodowa talia kontra czekanie','TEST 1 czekał trzy rundy, ale karta tylko częściowo uzupełni mu tanią talię. TEST 2 zamyka 12k.']
};
function fixture(kind){
 const d=demoFixture();const e=d.eventData,p=e.posiadaneEvent,dup=e.duplikatyEvent;
 for(const k of Object.keys(p))delete p[k];for(const k of Object.keys(dup))delete dup[k];
 e.talieEvent.forEach((t,i)=>{t.nagroda_amunicja=[12000,11000,10000,4000,3000,2000,1000][i];});
 for(const m of d.members)for(const t of e.talieEvent)for(const c of t.karty)p[m.id+'_'+t.id+'_'+c.nazwa]=true;
 const key=(id,t,c)=>'P'+id+'_T'+t+'_Karta '+c;
 const gap=(id,t,c)=>delete p[key(id,t,c)],gaps=(id,t,n)=>{for(let c=1;c<=n;c++)gap(id,t,c);},gift=(id,t,c)=>{dup[key(id,t,c)]=true;};
 let historyReceiver=2;
 if(kind==='circle'){
  for(let c=2;c<=5;c++){gap(1,7,c);gift(c+3,7,c);}
 }else if(kind==='fair'){
  gaps(1,7,9);gaps(2,7,9);gift(5,7,1);historyReceiver=1;
 }else if(kind==='fairTier'){
  for(const id of [1,2]){gap(id,2,1);gaps(id,7,8);}gift(5,2,1);historyReceiver=1;
 }else if(kind==='profit'){
  gaps(1,7,9);gap(2,1,1);gaps(2,6,8);gift(5,7,1);gift(5,1,1);
 }else if(kind==='protect12'){
  gap(1,2,1);gaps(1,7,4);gap(2,1,1);gaps(2,7,8);gift(5,2,1);gift(5,1,1);
 }else if(kind==='protect11'||kind==='protect10'){
  const tier=kind==='protect11'?2:3;
  gaps(1,7,5);gap(2,tier,1);gaps(2,6,8);gift(5,7,1);gift(5,tier,1);
 }else{
  const n=kind==='five'?5:kind==='seven'?7:6;
  gaps(1,7,n);gap(2,4,1);gaps(2,6,8);gift(5,7,1);gift(5,4,1);
  if(kind==='six'||kind==='budget')gift(6,7,2);
  if(kind==='budget'){gap(3,5,1);gaps(3,6,8);gift(6,5,1);}
 }
 const source={seasonId:'synthetic-season',seasonStart:d.seasonStart,now:d.now,walki:d.walki,ready:true};
 const approvals=d.members.map(m=>({memberId:m.id,nickname:m.nazwa,since:d.seasonStart,seasonId:source.seasonId,seasonStart:d.seasonStart}));
 const history=[1,2,3].map(i=>({idRozpiski:'fair-'+i,data:new Date(d.seasonStart+i*86400000).toISOString(),typWymiany:'event',algorytm:'event-v4',eventEpoch:e.eventEpoch,seasonId:source.seasonId,powodZamkniecia:'zamkniecie',eventPolicy:{receiverIds:d.members.map(m=>m.id)},wymiany:[{rowId:'P8',donorId:'P8',receiverId:'P'+historyReceiver,deckId:'T2',od:'TEST 8',do:'TEST '+historyReceiver,talia:'Talia 2',karta:'Karta '+i}],potwierdzone:{'TEST 8':true},potwierdzonychCount:1,lacznieWymian:1}));
 const prepared=prepareEventCollections({gangData:{czlonkowie:d.members,walki:d.walki},eventData:e});
 return {prepared,source,approvals,history};
}
function Demo(){
 const [kind,setKind]=useState('six'),[role,setRole]=useState('admin'),[ready,setReady]=useState(true),[reset,setReset]=useState(0);
 const f=useMemo(()=>fixture(kind),[kind]);
 return <main className="ev4-demo">
  <section className="ev4-preview fair-demo-controls">
   <h2>🛡️ FAMILY · SMART BALANCE 1.1</h2>
   <strong>TESTER OFFLINE — wyłącznie dane syntetyczne</strong>
   <small>Rzeczywiste komponenty i silnik EVENT. Wszystkie komunikaty o serwerze dotyczą symulacji; brak połączenia, publikacji i zapisu. Nie używaj do rzeczywistych wysyłek.</small>
   <label>Scenariusz<select aria-label="Scenariusz" value={kind} onChange={e=>{setKind(e.target.value);setReady(true);}}>{Object.entries(scenarios).map(([id,[label]])=><option key={id} value={id}>{label}</option>)}</select></label>
   <p>{scenarios[kind][1]}</p>
   <label>Rola<select aria-label="Rola" value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="gracz">Gracz</option></select></label>
   <button onClick={()=>setReady(v=>!v)}>{ready?'Odłącz historię':'Przywróć historię'}</button>
   <button onClick={()=>{setReset(n=>n+1);setReady(true);setRole('admin');}}>Reset scenariusza</button>
   <small>SHA: {__FAMILY_CANDIDATE_SHA__}</small>
  </section>
  <Controls key={kind+'-'+reset} prepared={f.prepared} historySource={f.source} approvals={f.approvals} fairHistory={{history:f.history,ready}} fairAdmin={role==='admin'} workerFactory={makeWorker}/>
 </main>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<Demo/>);
