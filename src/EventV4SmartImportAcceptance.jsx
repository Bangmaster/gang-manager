import React,{useEffect,useRef,useState} from 'react';
import ReactDOM from 'react-dom/client';
import {Controls} from './EventV4Live';
import EventV4Active from './EventV4Active';
import {demoFixture} from './eventV4Demo.mjs';
import {prepareLiveEventData} from './eventV4LiveData.mjs';
import {normalizeContinuitySource} from './eventV4Continuity.mjs';
import {emptyMembership,membershipExpectation,readMembership,planMembershipChange} from './eventV4Membership.mjs';
import {planEventPublication} from './eventV4Publication.mjs';
import {planEventLifecycle,guardEventRestore} from './eventV4Lifecycle.mjs';
import {restoredMembership} from './eventV4Membership.mjs';
import SmartImportEventPanel from './SmartImportEventPanel';
import {planEventImport,selectEventImport,eventImportManifest,assertEventImportManifest,compareEventImportReadback} from './smartImportEvent.mjs';
/* global __EVENT_OFFLINE_WORKER__, __EVENT_OFFLINE_VERSION__ */
// Acceptance only: no App, Firebase, network, real credentials or imported backups.
function workerFactory(){
 const url=URL.createObjectURL(new Blob([__EVENT_OFFLINE_WORKER__],{type:'text/javascript'}));
 try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
const isAdmin=a=>a.rola==='admin'||a.rola==='zastepca';
const ownCount=e=>Object.values(e.posiadaneEvent).filter(v=>v===true).length;
function seed(){
 const d=demoFixture(),now=Date.now(),seasonStart=now-8*86400000;
 const main={czlonkowie:d.members,walki:d.walki.map(w=>({...w,data:new Date(Date.parse(w.data)-d.seasonStart+seasonStart).toISOString()})),aktywnaWymiana:null};
 return {main,event:d.eventData,season:{seasonId:'synthetic-season',seasonStart},history:[],backups:[],writes:0,initialOwned:ownCount(d.eventData)};
}
// Synthetic v101-shaped sample; never represents an actual scan.
function sampleReport(main,event,circle=false,at=Date.now()){
 const p=main.czlonkowie.find(x=>x.id==='P1'),stamp=n=>new Date(at+n).toISOString();
 const keyFor=(d,k)=>p.id+'_'+d.id+'_'+k.nazwa;
 const missing=event.talieEvent.flatMap(d=>d.karty.map(k=>keyFor(d,k))).find(k=>!event.posiadaneEvent[k]);
 if(!missing&&!circle)throw Error('Brak brakujących kart TEST 1. Zresetuj tester.');
 const base=structuredClone({data:stamp(-60000),eventEpoch:event.eventEpoch,eventImportVersion:1,czlonkowie:main.czlonkowie,talieEvent:event.talieEvent,posiadaneEvent:event.posiadaneEvent,duplikatyEvent:event.duplikatyEvent});
 const talie=event.talieEvent.map(d=>{
  const karty=d.karty.map((k,j)=>{const key=keyFor(d,k);return {nazwa:k.nazwa,status:circle?(d.numer===1&&j===0?'DUPLIKAT':'BRAK'):event.duplikatyEvent[key]?'DUPLIKAT':event.posiadaneEvent[key]||key===missing?'POSIADA':'BRAK'}});
  const values=karty.map(k=>k.status),f={tozsamosc:{ok:true},glowny:values,glowny_surowy:values,kontrolny:values,statusy:values,korekty:[]};
  return {numer:d.numer,talia_id:d.id,nazwa:d.nazwa,typ:'event',karty,precision:{klatki:[structuredClone(f),structuredClone(f)]}};
 });
 const count=talie.flatMap(d=>d.karty).filter(k=>k.status!=='BRAK').length,run=p.kragEvent+(circle?1:0);
 const album={tryb:'auto',klatki:[{klatka:1,shell:true,y:700,odczyt:[run,count]},{klatka:2,shell:true,y:701,odczyt:[run,count]}]};
 const player={id:p.id,nazwa:p.nazwa,czas_skanu:stamp(-30000),nick_tryb:'auto',runEvent:run,runEvent_po:run,licznikEvent:count,licznikEvent_po:count,odczytane:count,niepewne:0,kompletny:true,kontrola_licznikaEvent:'zgodny',album_przed:album,album_po:structuredClone(album),talie};
 return {program:'family-event-import',wersja_importu:1,wersja:'1.0.1',zakres:'event',gotowy_do_importu:true,kompletny:true,zrodlo_wznowienia:null,eventEpoch:event.eventEpoch,katalog_przed:base,cel_id:[p.id],pelny_gang:false,data_start:stamp(-50000),data:stamp(-1000),gracze:[player]};
}
function Session(){
 const [initial]=useState(seed),[data,setData]=useState(initial),store=useRef(initial);
 const [role,setRole]=useState('admin'),[login,setLogin]=useState('TEST 5'),[ready,setReady]=useState(true),[eventReady,setEventReady]=useState(true),[fault,setFault]=useState('none'),faultRef=useRef('none'),serial=useRef(0);
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),15000);return()=>clearInterval(t)},[]);
 const token=()=>String(++serial.current);
 const commit=next=>{store.current=next;setData(next);setNow(Date.now());};
 const actor={rola:role,login:role==='czlonek'?login:role==='admin'?'TEST ADMIN':'TEST ZASTĘPCA'};
 const chooseFault=value=>{faultRef.current=value;setFault(value)};
 const check=()=>{const f=faultRef.current;chooseFault('none');if(f==='write')throw Error('Symulowany błąd zapisu — nic nie zmieniono.');return f};
 const {main,event,season,history,writes,backups}=data,round=main.aktywnaWymiana;
 const [importKey,setImportKey]=useState(0),[importError,setImportError]=useState('');
 const source={...season,now,walki:main.walki,ready:ready&&eventReady};
 const log=(kind,extra={})=>({kind,actor:actor.login,at:Date.now(),...extra});
 const publish=async request=>{
  if(!isAdmin(actor))throw Error('Brak uprawnień.');
  const f=check(),s=store.current;
  const w=planEventPublication({main:s.main,event:s.event,season:s.season,request:f==='stale'?{...request,expected:'stale'}:request,now:Date.now(),ready:ready&&eventReady});
  const id='TEST-'+token(),next={...w,idRozpiski:id,wersjaRozpiski:0,potwierdzoneTs:{},logiPotwierdzen:{[token()]:log('publikacja')}};
  commit({...s,writes:s.writes+1,main:{...s.main,aktywnaWymiana:next}});return true;
 };
 const change=async request=>{
  const f=check(),s=store.current,w=s.main.aktywnaWymiana;
  const p=planEventLifecycle({main:s.main,event:s.event,season:s.season,request:f==='stale'?{...request,revision:request.revision-1}:request,actor,ready:ready&&(request.action==='close'||eventReady)});
  if(p.kind==='noop')return 'bez_zmian';
  if(p.kind==='close'){
   const entry={...p.round,potwierdzonychCount:p.completed,lacznieWymian:w.wymiany.length,zamknietaPrzez:actor.login,powodZamkniecia:p.completed===w.wymiany.length?'zamkniecie':'zamkniecie_niepelnej'};
   commit({...s,writes:s.writes+1,history:[entry,...s.history].slice(0,50),main:{...s.main,aktywnaWymiana:null}});return true;
  }
  let next={...w,wersjaRozpiski:p.revision,logiPotwierdzen:{...w.logiPotwierdzen,[token()]:log(p.kind,{rowId:p.row.rowId,before:p.row,after:p.replacement??null})}},nextEvent=s.event;
  if(p.kind==='confirm'){
   next={...next,potwierdzone:{...w.potwierdzone,[p.row.od]:true},potwierdzoneTs:{...w.potwierdzoneTs,[p.row.od]:Date.now()}};
   nextEvent={...s.event,posiadaneEvent:{...s.event.posiadaneEvent,[p.cardKey]:true}};
  }else next.wymiany=p.rows;
  // Atomic local state update: receiver ownership and confirmation change together.
  commit({...s,event:nextEvent,writes:s.writes+1,main:{...s.main,aktywnaWymiana:next}});return true;
 };
 const membershipChange=async request=>{
  if(!isAdmin(actor)||!ready||!eventReady)throw Error('Brak gotowości lub uprawnień.');
  const f=check(),s=store.current;
  if(f==='stale')throw Error('Symulowany konflikt członkostwa.');
  const memory=planMembershipChange({main:s.main,source:{...s.season,now:Date.now(),walki:s.main.walki,ready:true},request,revision:'test-'+token()});
  commit({...s,writes:s.writes+1,main:{...s.main,eventMembershipV1:memory}});return true;
 };
 const downloadSample=(circle=false)=>{
  setImportError('');
  try{
   const s=store.current;if(!isAdmin(actor)||s.main.aktywnaWymiana)throw Error('Najpierw zakończ wymianę.');
   const scan=sampleReport(s.main,s.event,circle);planEventImport(scan,s.main,s.event);
   const url=URL.createObjectURL(new Blob([JSON.stringify(scan)],{type:'application/json'})),a=document.createElement('a');
   a.href=url;a.download=circle?'FIKCYJNY-skan-krag.json':'FIKCYJNY-skan-event.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
  }catch(e){setImportError(e.message)}
 };
 const importScan=async(scan,selection,approved)=>{
  let s,result,manifest;
  try{
   if(!isAdmin(actor)||!ready||!eventReady)throw Error('Brak gotowości lub uprawnień.');
   const f=check();s=store.current;if(f==='stale')throw Error('Symulowany konflikt importu.');
   result=selectEventImport(planEventImport(scan,s.main,s.event),selection);manifest=eventImportManifest(scan,selection);
   assertEventImportManifest(manifest,approved,result);
  }catch(error){error.importOutcome='rejected';throw error;}
  if(!result.total)return {total:0,skipped:result.skipped};
  const nextEvent={...s.event,posiadaneEvent:{...s.event.posiadaneEvent},duplikatyEvent:{...s.event.duplikatyEvent}};
  for(const z of result.changes){if(z.value)nextEvent[z.pole][z.key]=true;else delete nextEvent[z.pole][z.key]}
  const nextMain={...s.main,czlonkowie:s.main.czlonkowie.map(c=>{const next=result.circles.find(k=>k.id===String(c.id));return next?{...c,kragEvent:next.run}:c})};
  const backup={id:token(),main:structuredClone(s.main),event:structuredClone(s.event)};
  commit({...s,main:nextMain,event:nextEvent,backups:[backup,...s.backups],writes:s.writes+1});
  return {total:result.total,skipped:result.skipped,verification:compareEventImportReadback(manifest,nextMain,nextEvent)};
 };
 const restore=()=>{
  setImportError('');
  try{
   const s=store.current,b=s.backups[0];if(!isAdmin(actor)||!ready||!eventReady||!b)throw Error('Brak gotowości lub kopii.');
   guardEventRestore(s.main.aktywnaWymiana,b.main.aktywnaWymiana);
   if(!window.confirm('Przywrócić fikcyjne kolekcje? Odrzuć poprzednie raporty i pobierz nowy.'))return;
   const f=check();if(f==='stale')throw Error('Symulowany konflikt przywracania.');
   const safety={id:token(),main:structuredClone(s.main),event:structuredClone(s.event)};
   commit({...s,main:restoredMembership(b.main,'restore-'+token()),event:structuredClone(b.event),backups:[safety,...s.backups],writes:s.writes+1});setImportKey(k=>k+1);
  }catch(e){setImportError(e.message)}
 };
 const drift=()=>{const s=store.current;commit({...s,main:{...s.main,eventMembershipV1:emptyMembership(s.main.czlonkowie,'changed-'+token())}})};
 let preview=null;
 if(!round&&isAdmin(actor)){
  try{
   const prepared=prepareLiveEventData({gangData:main,eventData:event,gangReady:ready,eventReady});
   const normalized=normalizeContinuitySource(source);
   const publication=normalized?{send:publish,source:{main,event,season,signalAt:normalized.now,ready:true},revision:JSON.stringify([main.czlonkowie,main.eventMembershipV1??null,main.walki,season.seasonId,season.seasonStart])}:undefined;
   preview=<Controls prepared={prepared} historySource={source} workerFactory={workerFactory} membership={{expected:membershipExpectation(main),approvals:readMembership(main,source),change:membershipChange}} publication={publication}/>;
  }catch(e){preview=<section className="ev4-preview"><p role="alert">{e.message}</p></section>}
 }
 return <main className="ev4-demo">
  <section className="ev4-preview ev4-acceptance">
   <h2>🛡️ FAMILY EVENT V4 × SMART IMPORT — ACCEPTANCE</h2><p className="ev4-gold">OFFLINE • DANE FIKCYJNE • {__EVENT_OFFLINE_VERSION__}</p>
   <p>To nie jest gra ani produkcja. Wszystkie komunikaty o serwerze oznaczają symulację. Zmiany tylko w pamięci, odświeżenie zeruje sesję. Nie wysyłaj prawdziwych kart.</p>
   <label>Rola<select aria-label="Rola EVENT V4" value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
   {role==='czlonek'&&<label>Gracz<select aria-label="Gracz testowy" value={login} onChange={e=>setLogin(e.target.value)}>{main.czlonkowie.map(p=><option key={p.id}>{p.nazwa}</option>)}</select></label>}
   <details><summary>Symulacja awarii i nieaktualnych danych</summary>
    <button onClick={()=>setReady(v=>!v)}>Gotowość gangu: {ready?'TAK':'NIE'}</button>
    <button onClick={()=>setEventReady(v=>!v)}>Gotowość EVENT: {eventReady?'TAK':'NIE'}</button>
    <button onClick={()=>chooseFault('write')}>Odrzuć następny zapis</button><button onClick={()=>chooseFault('stale')}>Konflikt następnego zapisu</button>
    <button onClick={drift} disabled={!!round}>Zmień źródło potwierdzeń</button>
    <p>Awaria: {fault}</p>
   </details>
   <div className="ev4-acceptance-stats"><span>Zapisy: <output data-testid="ev4-fixture-writes">{writes}</output></span><span>Nowe karty: <output data-testid="ev4-fixture-owned">{ownCount(event)-initial.initialOwned}</output></span><span>Historia: <output data-testid="ev4-fixture-history">{history.length}</output></span></div>
  </section>
  {isAdmin(actor)&&<section className="ev4-preview ev4-acceptance">
   <h2>SMART IMPORT EVENT — test integracji</h2>
   <p>Używaj WYŁĄCZNIE fikcyjnych raportów z poniższych przycisków. Nie uruchamiaj prawdziwego skanera na tych danych. Backup i zapis to symulacja w pamięci, nie Firebase. Po przywróceniu odrzuć stare pliki.</p>
   <button disabled={!!round} onClick={()=>downloadSample(false)}>Pobierz fikcyjny raport (+1 karta)</button>
   <button disabled={!!round} onClick={()=>downloadSample(true)}>Pobierz fikcyjny raport (nowy krąg)</button>
   <p>Krąg TEST 1: <output data-testid="combined-circle">{main.czlonkowie.find(p=>p.id==='P1').kragEvent}</output> · Kopie: <output data-testid="combined-backups">{backups.length}</output></p>
   <button disabled={!backups.length} onClick={restore}>Przywróć ostatnią kopię testową</button>
   {importError&&<p role="alert">{importError}</p>}
   <SmartImportEventPanel key={importKey} main={main} event={event} onSave={importScan} onVerify={async manifest=>compareEventImportReadback(manifest,store.current.main,store.current.event)}/>
  </section>}
  {round?<EventV4Active key={round.idRozpiski} round={round} members={main.czlonkowie} eventData={event} gangReady={ready} eventReady={eventReady} actor={actor} change={change}/>:preview||<section className="ev4-preview">Brak aktywnej wymiany.</section>}
  <section className="ev4-preview"><h2>Historia wymian (symulacja)</h2>{history.length===0&&<p>Brak zakończonych rozpisek.</p>}{history.map(h=><details key={h.idRozpiski} className="ev4-row"><summary>{h.idRozpiski} · {h.potwierdzonychCount}/{h.lacznieWymian} wysłanych · {h.eventPolicy.lastRound?'FINAŁ':'STANDARD'}</summary><p>{h.powodZamkniecia==='zamkniecie'?'Zakończona':'Zamknięta niepełna'} przez {h.zamknietaPrzez}</p>{h.wymiany.map(r=><p key={r.rowId}>{r.od} → {r.do} · {r.talia} / {r.karta} · {h.potwierdzone[r.od]?'WYSŁANO':'NIEWYSŁANA'}</p>)}<h3>Log operacji</h3>{Object.entries(h.logiPotwierdzen).map(([id,l])=><p key={id}>{l.kind} · {l.actor} {l.rowId||''}</p>)}</details>)}</section>
  <section className="ev4-preview"><details><summary>Stan kolekcji testowych</summary>{main.czlonkowie.map(p=><details key={p.id}><summary>{p.nazwa} · {Object.keys(event.posiadaneEvent).filter(k=>k.startsWith(p.id+'_')&&event.posiadaneEvent[k]).length}/63</summary>{event.talieEvent.map(t=><p key={t.id}>{t.nazwa}: {t.karty.filter(c=>event.posiadaneEvent[p.id+'_'+t.id+'_'+c.nazwa]).map(c=>c.nazwa).join(', ')||'brak'}</p>)}</details>)}</details></section>
 </main>
}
function Acceptance(){const [session,setSession]=useState(0);return <><header className="ev4-reset"><button onClick={()=>{if(window.confirm('Wyzerować całą symulację?'))setSession(v=>v+1)}}>Reset testera</button></header><Session key={session}/></>}
ReactDOM.createRoot(document.getElementById('root')).render(<Acceptance/>);
