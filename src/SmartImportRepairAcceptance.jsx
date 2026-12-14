import React,{useState,useRef} from "react";
import {createRoot} from "react-dom/client";
import {ImportSkanu} from "./__acceptanceMainPanel.generated";
import SmartImportEventPanel from "./SmartImportEventPanel";
import {validateSmartWrites,verifyMainImportServer,mainImportManifest} from "./smartImport.mjs";
import {planEventImport,selectEventImport,eventImportManifest,assertEventImportManifest,verifyEventImportServer} from "./smartImportEvent.mjs";
import {createImportRepairSessions,planImportRepair,repairDeadline,repairContext} from "./smartImportRepair.mjs";
import {mainGuardFixture} from "../tests/smart-import-main-fixture.mjs";
import {eventImportFixture} from "../tests/smart-import-event-fixture.mjs";
const clone=x=>JSON.parse(JSON.stringify(x));
const VERSION=__ACCEPTANCE_VERSION__;
const modes=[["normal","Poprawny import — 99 zmian"],["advances","Dwa awanse K1 → K2"],["missing","Dwie brakujące karty"],["conflict","Konflikt podczas naprawy"],["offline","Brak odczytu serwera"],["restore","Przywrócenie backupu"]];
function scenario(kind,advance){
 const ev=kind==="event", f=ev?eventImportFixture():mainGuardFixture(Date.now(),20);
 const main=ev?f.main:f.current,collection=ev?f.event:main,base=f.scan.katalog_przed;
 main.czlonkowie=Array.from({length:20},(_,i)=>({id:i+1,nazwa:"Test "+(i+1),krag:1,kragEvent:1}));
 base.czlonkowie=structuredClone(main.czlonkowie);
 const p=ev?"posiadaneEvent":"posiadane",d=ev?"duplikatyEvent":"duplikaty";
 collection[p]={};collection[d]={};base[p]={};base[d]={};
 const decks=ev?collection.talieEvent:collection.talie, ids=main.czlonkowie.map(x=>String(x.id));
 f.scan.cel_id=ids; f.scan.pelny_gang=true;
 const missing=[];let gains=0;
 const people=main.czlonkowie.map((member,i)=>{
  const reset=advance&&i<2,run=reset?2:1;
  const person=structuredClone(ev?f.scan.gracze[0]:f.scan.osoby["1"]);person.id=member.id;person.nazwa=member.nazwa;
  const talie=decks.map(deck=>{
   const karty=deck.karty.map((card,j)=>{
    const key=member.id+"_"+deck.id+"_"+card.nazwa,has=reset?j===0:gains<99;
    if(reset){collection[p][key]=base[p][key]=true;collection[d][key]=base[d][key]=true;}
    else if(has){gains++;if(missing.length<2)missing.push(key);}
    return ev?{nazwa:card.nazwa,status:has?"POSIADA":"BRAK"}:{nazwa:card.nazwa,status:has?"posiada":"brak",dup:false};
   });
   const vals=karty.map(k=>k.status),frame={tozsamosc:{ok:true},glowny:vals,glowny_surowy:vals,kontrolny:vals,statusy:vals,korekty:[]};
   return {typ:ev?"event":"zwykla",talia_id:deck.id,numer:deck.numer,nazwa:deck.nazwa,karty,precision:{klatki:[frame,frame]}};
  });
  const count=talie.flatMap(x=>x.karty).filter(k=>ev?k.status!=="BRAK":k.status==="posiada").length;
  if(ev){const album={tryb:"auto",klatki:[1,2].map(klatka=>({klatka,y:700,shell:true,odczyt:[run,count]}))};return {...person,runEvent:run,runEvent_po:run,licznikEvent:count,licznikEvent_po:count,odczytane:count,album_przed:album,album_po:album,talie};}
  return {...person,run,licznik_kart:count,talie:Object.fromEntries(talie.map(t=>[t.talia_id,t]))};
 });
 if(ev)f.scan.gracze=people;else f.scan.osoby=Object.fromEntries(people.map(x=>[String(x.id),x]));
 const selection={ids,confirmedLosses:[]},manifest=ev?eventImportManifest(f.scan,selection):mainImportManifest(f.scan,selection);
 return {main,event:ev?collection:null,scan:f.scan,missing,manifest};
}
function seed(kind,mode){
 const f=scenario(kind,mode==="advances");return {...f,drift:kind==="event"?"20_e6_Card 8":"20_t14_Karta 8"};
}
const rejected=message=>Object.assign(Error(message),{importOutcome:"rejected"});
const snap=data=>({metadata:{fromCache:false,hasPendingWrites:false},exists:()=>!!data,data:()=>clone(data)});
function Lab({kind,mode}){
 const initial=useRef(null);if(!initial.current)initial.current=seed(kind,mode);
 const source=initial.current,store=useRef({main:clone(source.main),event:clone(source.event)}),registry=useRef(createImportRepairSessions()),backupStore=useRef([]),network=useRef(true);
 const [view,setView]=useState(store.current),[imports,setImports]=useState(0),[repairs,setRepairs]=useState(0),[backups,setBackups]=useState(0),[online,setOnline]=useState(true),[note,setNote]=useState(""),[loaded,setLoaded]=useState(false);
 const p=kind==="event"?"posiadaneEvent":"posiadane",d=kind==="event"?"duplikatyEvent":"duplikaty";
 const target=s=>kind==="event"?s.event:s.main;
 const update=next=>{store.current=next;setView(next);};
 const commit=next=>{backupStore.current.push(clone(store.current));setBackups(backupStore.current.length);update(next);};
 const verify=async manifest=>{
  const session=registry.current.peek(kind);
  const read=async()=>{if(!network.current)throw Error("Symulowany brak sieci");return kind==="event"?[snap(store.current.main),snap(store.current.event)]:snap(store.current.main);};
  const result=await(kind==="event"?verifyEventImportServer(manifest,read):verifyMainImportServer(manifest,read));
  registry.current.observe(kind,session,manifest,result);return result;
 };
 const complete=async (next,manifest,lease,scan)=>{
  const revision=repairContext(store.current.main);
  commit(next);setImports(x=>x+1);
  // A deliberate synthetic edit after the simulated committed import, not a partial Firebase transaction.
  if(mode==="missing"||mode==="conflict"){
   const changed=clone(store.current),obj=target(changed);for(const key of source.missing){delete obj[p][key];delete obj[d][key];}update(changed);
  }
  if(mode==="offline"){network.current=false;setOnline(false);}
  const verification=await verify(manifest);
  const repair=registry.current.issue(kind,lease,manifest,verification,repairDeadline(kind,scan),revision);
  return {total:manifest.total,skipped:manifest.skipped.length,verification,repair};
 };
 const mainSave=async(scan,changes,runs,approval)=>{
  if(!network.current)throw rejected("Brak sieci (symulacja).");
  const lease=registry.current.begin(kind),next=clone(store.current);
  validateSmartWrites(scan,next.main,changes,runs,Date.now(),approval);
  for(const z of changes){if(z.wart)next.main[z.pole][z.klucz]=true;else delete next.main[z.pole][z.klucz];}
  for(const r of runs)next.main.czlonkowie.find(x=>String(x.id)===String(r.id)).krag=r.run;
  return complete(next,approval.manifest,lease,scan);
 };
 const eventSave=async(scan,selection,approved)=>{
  if(!network.current)throw rejected("Brak sieci (symulacja).");
  const lease=registry.current.begin(kind),next=clone(store.current);
  const chosen=selectEventImport(planEventImport(scan,next.main,next.event),selection),manifest=eventImportManifest(scan,selection);
  assertEventImportManifest(manifest,approved,chosen);
  for(const z of chosen.changes){if(z.value)next.event[z.pole][z.key]=true;else delete next.event[z.pole][z.key];}
  for(const r of chosen.circles)next.main.czlonkowie.find(x=>String(x.id)===String(r.id)).kragEvent=r.run;
  return complete(next,manifest,lease,scan);
 };
 const repair=async(token,request)=>{
  const session=registry.current.take(kind,token);if(!session)throw rejected("Brak aktualnego zatwierdzenia.");
  if(!network.current)throw rejected("Brak sieci (symulacja).");
  if(mode==="conflict"){
   const changed=clone(store.current);target(changed)[p][source.drift]=true;update(changed);
  }
  let plan;try{plan=planImportRepair(session,store.current.main,store.current.event,request);}catch(e){e.importOutcome="rejected";throw e;}
  const next=clone(store.current);for(const z of plan.changes)target(next)[z.pole][z.key]=true;
  commit(next);setRepairs(x=>x+1);
  const verification=await verify(session.manifest),remaining=session.report.mismatches.filter(x=>!request.keys.includes(x.key));
  const nextToken=verification.status==="mismatch"&&JSON.stringify(verification.mismatches)===JSON.stringify(remaining)?registry.current.issue(kind,session.lease,session.manifest,verification,session.deadline,session.revision):null;
  return {repairedCards:plan.cards,repairedFlags:plan.changes.length,verification,repair:nextToken};
 };
 const sample=()=>{
  // The actual file input and real panel parser are used. Synthetic report only.
  const scan=clone(source.scan),file=new File([JSON.stringify(scan)],"TEST-"+kind+".json",{type:"application/json"});
  const input=document.querySelector('input[type="file"]');
  try{const dt=new DataTransfer();dt.items.add(file);input.files=dt.files;input.dispatchEvent(new Event("change",{bubbles:true}));setLoaded(true);}
  catch{const url=URL.createObjectURL(file),a=document.createElement("a");a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);setNote("Wybierz pobrany plik TEST w panelu importu.");}
 };
 const restore=()=>{
  const next=clone(store.current);next.main.eventImportRestoreRevision="abcdefghijklmnopqrst";update(next);setNote("Symulowano przywrócenie identycznego stanu z nowym znacznikiem. Wykonaj ponowną kontrolę.");
 };
 return <>
  <section className="lab"><div className="stats"><div>Importy <output data-testid="imports">{imports}</output></div><div>Naprawy <output data-testid="repairs">{repairs}</output></div><div>Backupy <output data-testid="backups">{backups}</output></div></div>
  <p>Wybierz gotowy fikcyjny skan. Po wczytaniu użyj zwykłego przycisku zapisu w panelu. Wszystkie dane i kopie są wyłącznie w pamięci tej strony.</p>
  <button type="button" disabled={loaded||imports>0} onClick={sample}>Wczytaj fikcyjny skan</button>
  {!online&&<button type="button" onClick={()=>{network.current=true;setOnline(true);setNote("Przywrócono symulowane połączenie. Wybierz ponowną kontrolę.");}}>Przywróć połączenie testowe</button>}
  {mode==="restore"&&imports>0&&<button type="button" onClick={restore}>Symuluj przywrócenie backupu</button>}
  {note&&<p role="status">{note}</p>}
  {mode==="conflict"&&<p>Przy próbie naprawy symulowana druga osoba zmieni inną kartę wybranego gracza. Naprawa powinna zostać odrzucona.</p>}
  </section>
  {kind==="main"?<ImportSkanu dane={view.main} daneEvent={null} onSave={mainSave} onVerify={verify} onRepair={repair}/>:<SmartImportEventPanel main={view.main} event={view.event} onSave={eventSave} onVerify={verify} onRepair={repair}/>}
 </>;
}
function App(){
 const [kind,setKind]=useState("event"),[mode,setMode]=useState("advances"),[epoch,setEpoch]=useState(0);
 return <main><header><small>FAMILY / LABORATORIUM AKCEPTACYJNE</small><h1>SMART REPORT 1.1<br/>GUARD + REPAIR</h1><p className="safe">OFFLINE · TYLKO FIKCYJNE DANE · BRAK POŁĄCZENIA Z PRODUKCJĄ</p><p>Test prawdziwych paneli i logiki importu, z lokalnym symulatorem bazy. Nie zastępuje testów emulatora ani produkcji.</p></header>
 <section className="lab"><label>Kolekcja <select aria-label="Kolekcja" value={kind} onChange={e=>{setKind(e.target.value);setEpoch(x=>x+1);}}><option value="event">EVENT · 20 graczy / 1260 kart</option><option value="main">MAIN · 20 graczy / 2700 kart</option></select></label>
 <label>Scenariusz <select aria-label="Scenariusz" value={mode} onChange={e=>{setMode(e.target.value);setEpoch(x=>x+1);}}>{modes.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 <button type="button" onClick={()=>setEpoch(x=>x+1)}>Resetuj scenariusz</button>
 <p>Zmiana scenariusza lub reset usuwa lokalny stan testu. W obu kolekcjach scenariusz dwóch brakujących kart daje 97/99 zmian. Dwa awanse dają zero rozbieżności.</p></section>
 <Lab key={kind+mode+epoch} kind={kind} mode={mode}/><footer>Źródło testowanych paneli: 44f319886b32 · build {VERSION}</footer></main>;
}
createRoot(document.getElementById("root")).render(<App/>);
