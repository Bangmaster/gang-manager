import {SeasonStrategyControl} from "./SeasonStrategy";
import {planWarStrategyChange} from "./warStrategy.mjs";
import {IntelligenceEntry,IntelligenceDialog} from "./FamilyIntelligence";
import {ResearchLab} from "./ResearchLab";
import {ownDossier} from "./familyV6.mjs";
import FamilyAchievements from "./FamilyAchievements";
import React,{useState,useMemo,useRef,useEffect} from "react";
import {useAttendanceQueue,AttendanceStatus} from "./walkiAttendanceUI";
import {applyAttendancePatches} from "./walkiAttendance.mjs";
import ReactDOM from "react-dom/client";
import WalkiView from "./WalkiView";
import PlayerProfileDemo from "./PlayerProfileDemo";
import RaportView from "./RaportView";
import CommandCenter from "./CommandCenter";
import {CalendarView} from "./CalendarView";
import {mutateCalendarState,readCalendarMeta,calendarPublication} from "./calendarEvents.mjs";
import {commandLeader,commandStartTab} from "./commandCenter.mjs";
import PlayerProfile from "./PlayerProfile";
import {profileMember} from "./playerProfile.mjs";
import GangiView from "./GangiView";
import GangiDualView from "./GangiDualView";
import {zmienDecyzjeNickow} from "./gangiLogika";
import {EdycjaTalii,EdycjaTaliiEvent} from "./TalieView";
import {DaneView,EdycjaCzlonkow,FamilySessionActions,TestyView,AdminDashboard,AktywnaWymiana,ImportSkanu,BackupDanych} from "./App";
import {activeCollection,activeCardWriter,checkedReplacement} from "./activeReplacement.mjs";
import FamilyHeader, {FamilyCrown} from "./FamilyHeader";
import {MOTYWY} from "./familyAppearance.mjs";
import {useWyglad,MotywStyle,FamilyNavigation,WygladView,useAppearanceNavigation} from "./FamilyAppearance";
import {GeneratorsPanel,GeneratorToolbar} from "./FamilyGenerators";
import {GENERATORS_HOME,isGeneratorTab,generatorNavTab,generatorDestination} from "./familyGenerators.mjs";
import FamilySecurityPanel from "./FamilySecurityPanel";
import {ASSET_KEYS,IDENTITY_FIELD,createFamilyIdentitySnapshotResolver} from "./familyIdentities.mjs";
import {createIdentityWriteAdapter,applyIdentityWritePatch} from "./identityWriteAdapter.mjs";
import {createWarIdentityVisualResolver,warIdentityVersion} from "./warIdentityVisual.mjs";
import {planLabRoster,readLabIdentityVisual,WAR_IDENTITY_FIELD} from "./warIdentityLab.mjs";
import {useEventSnapshot} from "./eventSync";
import SmartImportEventPanel from "./SmartImportEventPanel";
import {validateSmartWrites,compareMainImportReadback} from "./smartImport.mjs";
import {repairDeadline,planImportRepair} from "./smartImportRepair.mjs";
import {planEventImport,selectEventImport,eventImportManifest,assertEventImportManifest,compareEventImportReadback} from "./smartImportEvent.mjs";
import {EventV4Demo} from "./EventV4Preview";
import EventV4Live from "./EventV4Live";
import TradeV4Preview from "./TradeV4Preview";
import {EventV4ActiveWithAudit as EventV4Active,HistoriaWymianContent} from "./App";
import {planEventPublication} from "./eventV4Publication.mjs";
import {planEventLifecycle} from "./eventV4Lifecycle.mjs";
import {reconcileContinuity} from "./eventV4Continuity.mjs";
import {membershipExpectation,readMembership,planMembershipChange,planMembershipRosterChange} from "./eventV4Membership.mjs";
import {demoFixture} from "./eventV4Demo.mjs";
import {czytajLige,planImport,planPowiazania} from "./liga.mjs";
import "./gangStyles.css";
// Gang limit is 20: 19 players with art plus one without. ?added=key swaps in that set.
const addedKey=new URLSearchParams(window.location.search).get("added");
const rosterKeys=addedKey?[...ASSET_KEYS.slice(0,18),addedKey]:ASSET_KEYS.slice(0,19);
const raw=[["MarTur",3087,9960000,420],["Krystian",1983,6150000,120],["Ponton",1934,3850000,180],["B4stek",2618,3150000,240],["Trójkąt71",2381,2800000,60],["KaY4k",1721,2330000,420],["Arczi",2802,2330000,180],["Tatuś",2662,2100000,3],["Kasia",1416,1370000,120],["Chupacabra",2014,984940,60],["Sonny",2635,857610,4],["Bangmasta",2474,838190,0],["Zielu",1888,384880,180],["Szumi",2168,214590,480],["BUBU",2396,143800,38],["Krime",1909,66380,540],["CHMARSONN",2541,48560,120],["Joker",1784,41350,1],["Fallven",3072,11490,900]];
const players=raw.map(([nazwa,poziom,obrazenia,minutTemu],i)=>({nazwa,poziom,poziomAkt:poziom,obrazenia,tarcze:0,minutTemu,statusAktywnosci:minutTemu<=218?"mozliwa":"brak_oznak",bylNaWalce:i===0?true:null}));
const roster=players.map((g,i)=>({id:i+1,nazwa:g.nazwa}));
const battles=[{id:"29",nazwa:"H_T - Walka 29",data:"2026-12-02T18:00:00Z",wygrana:true,wersjaAktywnosci:2,opoznienieAktywnosci:188,gracze:players},{id:"28",nazwa:"BardzoDługaNazwaPrzeciwnika - Walka 28",data:"2026-12-01T18:00:00Z",wygrana:false,wazna:true,gracze:players.map((g,i)=>({...g,statusAktywnosci:undefined,bylNaWalce:i===0?"U":i%2===0}))}];
function Fixture(){
 const reportTest=new URLSearchParams(window.location.search).has("reportTest");
 const reportBattles=reportTest?battles.map((w,i)=>({...w,gracze:w.gracze.map(g=>g.nazwa==="Fallven"?{...g,poziom:null,poziomAkt:null,bylNaWalce:null}:i===0&&["MarTur","Krystian"].includes(g.nazwa)?{...g,poziom:g.poziom+(g.nazwa==="Krystian"?30:5),poziomAkt:g.poziomAkt+(g.nazwa==="Krystian"?30:5)}:g)})):battles;
 const [walki,setWalki]=useState(new URLSearchParams(window.location.search).has("empty")?[]:reportBattles);
 // Test fixture only: never use URL parameters as authorization in production.
 const isAdmin=new URLSearchParams(window.location.search).get("role")!=="member";
 const server=useRef(walki);
 const importTest=new URLSearchParams(window.location.search).has("attendanceImport");
 const [savedBattle,setSavedBattle]=useState(null);
 const queue=useAttendanceQueue(walki,async patches=>{
   if(!isAdmin)throw Error("Unexpected member write");
   const params=new URLSearchParams(window.location.search);
   if(params.has("attendanceSlow"))await new Promise(r=>setTimeout(r,700));
   if(params.has("attendanceFail"))return "blad";
   const result=applyAttendancePatches(server.current,patches);
   if(result.status==="ok"){server.current=result.walki;const snapshot=result.walki;if(params.has("attendanceSlow"))setTimeout(()=>setWalki(snapshot),300);else setWalki(snapshot);}
   return result.status;
 });
 return <main style={{padding:14,boxSizing:"border-box",fontFamily:"Georgia,serif",color:"#ddd","--accent":"#ffd700"}}><style>{'input,select,button{font-family:Georgia,serif} input,select{font-size:14px!important}'}</style><AttendanceStatus queue={queue}/><WalkiView attendanceQueue={queue} czlonkowie={roster} walki={walki} archiwumWalk={[{sezon:"Testowy sezon",data:1796083200000,walki:reportBattles}]} isAdmin={isAdmin} zapiszWalki={async rows=>{if(!isAdmin)throw Error("Unexpected member write");server.current=rows;setWalki(rows);return true;}} backupWalki={importTest?async()=>true:undefined} dodajWalke={async battle=>{if(!isAdmin||!importTest)throw Error("Unexpected write");setSavedBattle(battle);server.current=[...server.current,battle];setWalki(server.current);return true;}}/>{importTest&&<output hidden data-testid="saved-battle">{JSON.stringify(savedBattle)}</output>}</main>;
}
const snaps=[{data:"2026-11-25",ts:1795564800000,moc:100,mocZLvl:100,liczba:1,gracze:[{m:1,n:"Tester",l:100}]},{data:"2026-12-01",ts:1796083200000,moc:110,mocZLvl:110,liczba:1,gracze:[{m:1,n:"Tester",l:110}]}];
const family={id:"fam",nazwa:"FAMILY",nasz:true,snapshoty:snaps};
const other={id:"other",nazwa:"RIVAL",nasz:false,snapshoty:snaps};
const current={fam:family,other,...Object.fromEntries(Array.from({length:6},(_,i)=>["r"+i,{...other,id:"r"+i,nazwa:i===0?"BardzoDługaNazwaRywalaBezSpacji":"RIVAL "+(i+2)}]))};
const oldRows=[[["Suker CPT",100],["Departed",80]],[["Sukex BOSS",120],["Departed",90],["Newbie",50]],[["Suker",140],["Newbie",70]]];
const oldSnaps=oldRows.map((rows,i)=>({data:"2026-11-"+(25+i),ts:1795564800000+i*86400000,moc:rows.reduce((s,r)=>s+r[1],0),gracze:rows.map(([n,l],j)=>({m:j+1,n,l}))}));
const archive={fam:family,old:{...other,id:"old",nazwa:"OLD RIVAL",snapshoty:oldSnaps}};
const singleGang={id:"single",nazwa:"FIRST ROSTER",nasz:true,snapshoty:[{data:"2026-12-04",ts:1796342400000,moc:7392,mocZLvl:7404,liczba:2,gracze:[{m:1,n:"Rafix",l:4268},{m:2,n:"BardzoDługiNickBezSpacjiDoTestuTelefonu",l:3124},{m:3,n:"Mob",l:12}]}]};
const singleSeason={single:singleGang};
const accountShot=(data,rows)=>({data,ts:Date.parse(data+"T12:00:00Z"),moc:rows.reduce((s,r)=>s+r[1],0),liczba:rows.length,gracze:rows.map(([n,l],i)=>({m:i+1,n,l}))});
const accountGangs={konto:{id:"konto",nazwa:"FAMILY KONTA",nasz:true,snapshoty:[
 accountShot("2026-12-04",[["Martur",3102],["™FAM™Tatuś",2691],["™FAM™Bubu",2655],["™FAM™Sonny",2653],["Krystian",1995]]),
 accountShot("2026-12-30",[["™FAM™Tatuś",3300],["™FAM™Bubu",3200],["Krystlan",2400],["Martur2",1929],["™FAM™WariaciK",1700]]),
 accountShot("2027-01-01",[["™FAM™Tatuś",3331],["™FAM™Bubu",3222],["Krystian",2416],["Martur2",1960],["™FAM™WariaciK",1720]])]}};
// Invented gang with fancy nicks: two readings of the same people, one renamed and one new player.
const nickGangs={nicki:{id:"nicki",nazwa:"✨✨XYLO✨✨",nasz:true,snapshoty:[
 accountShot("2026-12-01",[["✨XY✨ Filar",5000],["✨✨XY✨✨ PłOŖUN✨✨",3852],["✨ XY ✨ Hejka ✨",3608],["✨XY✨ⓋⒺⓇⓄ",3100],["✨XY✨ Ala ✨CPT",2000]]),
 accountShot("2026-12-20",[["✨XY✨ Filar",5300],["✨XY✨ PłØRUN ✨",4200],["✨XY✨ Hej1tu3byłem",3900],["✨XY✨ Lutek",2700],["✨XY✨ Ala",2300]])]}};
const unsureGangs={unsure:{id:"unsure",nazwa:"NIEPEWNI",nasz:true,snapshoty:[accountShot("2026-12-01",[["Filar",5000],["Marianna",3000]]),accountShot("2026-12-04",[["Filar",5040],["Marcelka",3040]])]}};
function GangiFixture(){
 const [reset,setReset]=useState(false);
 const [archiveState,setArchiveState]=useState(archive);
 const dual=new URLSearchParams(window.location.search).has("dual");
 const colors=new URLSearchParams(window.location.search).has("colors");
 const colorFixture=useMemo(()=>({...current,...Object.fromEntries(Array.from({length:3},(_,i)=>["extra"+i,{...other,id:"extra"+i,nazwa:"EXTRA "+i}]))}),[]);
 const [classicState,setClassicState]=useState(()=>new URLSearchParams(window.location.search).get("konto")==="swieze"?{konto:{...accountGangs.konto,snapshoty:accountGangs.konto.snapshoty.slice(0,2)}}:new URLSearchParams(window.location.search).has("konto")?accountGangs:new URLSearchParams(window.location.search).has("niepewni")?unsureGangs:new URLSearchParams(window.location.search).has("nicki")?nickGangs:colors?colorFixture:{});
 const [classicArchive,setClassicArchive]=useState({});
 const [classicSeason,setClassicSeason]=useState("classic-live");
 const single=new URLSearchParams(window.location.search).has("single");
 const isAdmin=new URLSearchParams(window.location.search).get("role")!=="member";
 const subscriptions=useMemo(()=>({
  seasons:cb=>{cb({aktywny:reset?"next":"live",historia:reset?[{id:"live",zakonczono:1796256000000,gangow:2},{id:"archive",zakonczono:1796083200000,gangow:2}]:[{id:"archive",zakonczono:1796083200000,gangow:2}]});return ()=>{};},
  season:(id,archived,cb)=>{cb(id==="archive"?(single?singleSeason:archiveState):id==="live"?(single?singleSeason:colors?colorFixture:current):{});return ()=>{};},
  decision:async(id,sezon,archived,przed,a,b,typ)=>{if(!isAdmin||sezon!=="archive"||!archived||archiveState[id]!==przed)throw Error("Unexpected review write");const decyzjeNickow=zmienDecyzjeNickow(przed,a,b,typ);setArchiveState(rows=>({...rows,[id]:{...przed,decyzjeNickow}}));return true;}
 }),[reset,archiveState,isAdmin,single,colors,colorFixture]);
 const classicSubscriptions=useMemo(()=>({
  seasons:cb=>{cb({aktywny:classicSeason,historia:Object.keys(classicArchive).map(id=>({id,zakonczono:1796256000000,gangow:Object.keys(classicArchive[id]).length}))});return ()=>{};},
  season:(id,archived,cb)=>{cb(archived?(classicArchive[id]||{}):classicState);return ()=>{};},
  save:async(gang,id,przed)=>{if(!isAdmin||id!==classicSeason||(classicState[gang.id]||null)!==przed)throw Error("Unexpected classic write");setClassicState(rows=>({...rows,[gang.id]:gang}));return true;},
  remove:async(id,sezon,przed)=>{if(!isAdmin||sezon!==classicSeason||classicState[id]!==przed)throw Error("Unexpected classic delete");setClassicState(rows=>Object.fromEntries(Object.entries(rows).filter(([k])=>k!==id)));return true;},
  reset:async(id)=>{if(!isAdmin||id!==classicSeason||!Object.keys(classicState).length)throw Error("Unexpected classic reset");setClassicArchive(rows=>({...rows,[id]:classicState}));setClassicState({});setClassicSeason(id+"-next");return true;},
  export:async()=>({typ:"family-gangi-classic",wersja:1,data:Date.now(),aktualny:{id:classicSeason,gangi:classicState},historia:[]}),
  import:async()=>{throw Error("Fixture import disabled");}
 }),[classicState,classicArchive,classicSeason,isAdmin]);
 return <main style={{padding:14,boxSizing:"border-box",color:"#ddd","--accent":"#ffd700"}}><button onClick={()=>setReset(true)}>Symuluj reset (fixture)</button>{dual?<GangiDualView isAdmin={isAdmin} subscriptions={subscriptions} classicSubscriptions={classicSubscriptions}/>:<GangiView isAdmin={isAdmin} subscriptions={subscriptions}/>}</main>;
}
const deckSlot=n=>({id:"slot_"+n,numer:n,nazwa:"",karty:[],nagroda_amunicja:100*n,nagroda_amunicja_k2:200*n,nagroda_amunicja_k3:0,nagroda_amunicja_k4:400*n,nagroda_amunicja_k5:500*n});
const deckCards=[{nazwa:"Nowa karta",typ:"złota"},{nazwa:"Druga karta",typ:"diamentowa"}];
function TalieFixture(){
 const [talie,setTalie]=useState([deckSlot(1),deckSlot(2),{...deckSlot(3),nazwa:"Zajęta",karty:deckCards},{...deckSlot(4),id:"dup1"},{...deckSlot(4),id:"dup2"}]);
 const importer=async req=>{
  // Only test the real UI here. Actual transaction is tested in the Firestore emulator.
  const prev=req.oczekiwana;
  if(!prev||!["ocr","recznie"].includes(req.tryb))throw Error("Unexpected fixture request");
  const actual=talie.find(t=>t.id===prev.id);
  if(!actual||actual.nazwa||actual.numer!==req.numer)throw Error("Invalid target");
  const next={...actual,nazwa:req.nazwa,karty:req.karty};
  setTalie(rows=>rows.map(t=>t.id===actual.id?next:t));
  return next;
 };
 return <main style={{padding:14,boxSizing:"border-box",color:"#ddd","--accent":"#ffd700","--text":"#ddd","--muted":"#aaa","--card-solid":"#17171e"}}><EdycjaTalii talie={talie} zapisz={setTalie} importer={importer} analizator={async()=>({sukces:true,dane:{talia:"OCR test",karty:deckCards}})}/></main>;
}
const eventCards=Array.from({length:9},(_,i)=>({nazwa:"Event card "+(i+1),typ:"złota"}));
const oldEventCards=eventCards.map(c=>({nazwa:"Old "+c.nazwa,typ:"diamentowa"}));
const eventSlot=n=>({id:"es_"+n,numer:n,nazwa:"Stary event "+n,karty:oldEventCards,nagroda_amunicja:n*100,nagroda_amunicja_k2:0,nagroda_amunicja_k3:n*300});
function EventFixture(){
 const {dane,przyjmijSnapshot,przyjmijReset}=useEventSnapshot();
 React.useEffect(()=>{przyjmijSnapshot({talieEvent:[eventSlot(1),eventSlot(2)],eventEpoch:"legacy",posiadaneEvent:{},duplikatyEvent:{}});},[przyjmijSnapshot]);
 if(!dane)return null;
 const talie=dane.talieEvent,epoch=dane.eventEpoch;
 const setTalie=rows=>przyjmijSnapshot({...dane,talieEvent:typeof rows==="function"?rows(talie):rows});
 const importer=async req=>{
  if(!req.eventowy||req.oczekiwanyEvent!==epoch||!req.oczekiwana)throw Error("Unexpected event import");
  const row=talie.find(t=>t.id===req.oczekiwana.id);
  if(!row||row.nazwa||row.numer!==req.numer||req.karty.some(c=>c.typ!=="diamentowa"))throw Error("Wrong slot or card type");
  const result={...row,nazwa:req.nazwa,karty:req.karty};
  setTalie(rows=>rows.map(r=>r.id===row.id?result:r));return result;
 };
 const reset=async(id,expected)=>{
  if(id!==epoch||JSON.stringify(talie)!==JSON.stringify(expected))throw Error("Stale fixture");
  const next={...dane,talieEvent:talie.map(t=>({...t,nazwa:"",karty:[]})),eventEpoch:"event-next"};
  przyjmijReset(id,next);
  // Deliberately deliver stale data after the transaction, before the live confirmation.
  przyjmijSnapshot(dane);
  return "event-next";
 };
 return <main style={{padding:8,boxSizing:"border-box",color:"#ddd","--accent":"#ffd700","--text":"#ddd","--muted":"#aaa","--card-solid":"#17171e"}}><EdycjaTaliiEvent key={epoch} talieEvent={talie} eventEpoch={epoch} zapisz={setTalie} importer={importer} resetEvent={reset} analizator={async()=>({sukces:true,dane:{talia:"OCR event",karty:eventCards}})}/></main>;
}
const mirrorCards=Array.from({length:9},(_,i)=>({nazwa:i===3?"Bardzo długa nazwa karty":`Karta ${i+1}`,typ:i%2?"diamentowa":"złota"}));
const mirrorDecks=[1,2,3].map(i=>({id:"gm"+i,numer:i,nazwa:"Talia "+i,karty:mirrorCards,nagroda_amunicja:500}));
function MirrorFixture(){
 const role=new URLSearchParams(window.location.search).get("role")||"admin";
 const readOnly=role!=="admin"&&role!=="zastepca";
 const [posiadane,setPos]=useState(readOnly?{"1_gm1_Karta 1":true,"1_gm1_Karta 2":true}:{});
 const [duplikaty,setDup]=useState(readOnly?{"1_gm1_Karta 1":true,"2_gm1_Karta 3":true}:{"2_gm1_Karta 1":true});
 const [writes,setWrites]=useState(0);
 const save=(typ,key,val)=>{
  if(readOnly)throw Error("Unexpected member write");
  (typ==="posiadane"?setPos:setDup)(old=>{const next={...old};if(val)next[key]=val;else delete next[key];return next;});
  setWrites(n=>n+1);
 };
 return <main style={{padding:8,color:"#ddd","--accent":"#ffd700","--text":"#ddd","--border":"#57451c","--card":"#17171e","--card-solid":"#17171e","--muted":"#aaa"}}>
 <FamilyHeader metadata={<div className="gm-header-meta"><span className="gm-user-badge"><strong>Tester</strong> <span>({role})</span></span><span className="gm-online-badge">🟢 1 online</span></div>} actions={<> <button className="gm-action gm-action-exchange gm-exchange-gold">⭐ ZŁOTE</button><button className="gm-action gm-action-settings" aria-label="Ustawienia wyglądu">⚙︎</button><FamilySessionActions isAdmin={!readOnly} onBackup={()=>{}} onLogout={()=>{}}/></>}/>
 <output data-testid="writes">{writes}</output>
 <DaneView talie={mirrorDecks} czlonkowie={roster} czlonkowieOryg={roster} typWymiany="złote" posiadane={posiadane} duplikaty={duplikaty} zalogowany={{rola:role,login:"MarTur"}} zapiszKarte={save}/>
 </main>;
}
// Synthetic test data only. No real member IDs, no backend writes, no nickname matching.
function IdentitiesDaneFixture(){
 const role=new URLSearchParams(window.location.search).get("role")||"admin";
 const readOnly=role!=="admin"&&role!=="zastepca";
 const initial=()=>({czlonkowie:[...rosterKeys.map((assetKey,i)=>({id:100001+i,nazwa:i===18?"BardzoDługiNickTestowyBezSpacji":"Fixture "+String(i+1).padStart(2,"0"),krag:1,kragEvent:2,[IDENTITY_FIELD]:{version:1,memberId:String(100001+i),assetKey,restoreRevision:null,approved:true}})),{id:200001,nazwa:"Rekrut testowy"}]});
 const [snapshot,setSnapshot]=useState(initial),[ready,setReady]=useState(true),[mode,setMode]=useState("złote");
 const [cards,setCards]=useState({złote:{posiadane:{},duplikaty:{}},event:{posiadane:{},duplikaty:{}}});
 const [writes,setWrites]=useState([]),[profile,setProfile]=useState("");
 const resolver=useMemo(()=>createFamilyIdentitySnapshotResolver(snapshot,ready),[snapshot,ready]);
 const current=mode==="event"?snapshot.czlonkowie.map(c=>({...c,krag:c.kragEvent||1})):snapshot.czlonkowie;
 const decks=mode==="event"?mirrorDecks.map(t=>({...t,id:"evt-"+t.id})):mirrorDecks;
 const save=(typ,key,val)=>{
  if(readOnly)throw Error("Unexpected member write");
  setCards(old=>{const values={...old[mode][typ]};if(val)values[key]=val;else delete values[key];return {...old,[mode]:{...old[mode],[typ]:values}};});
  setWrites(old=>[...old,[mode,typ,key,val]]);
 };
 return <main style={{padding:8,boxSizing:"border-box",color:"#ddd","--accent":"#ffd700","--text":"#ddd","--border":"#57451c","--card":"#17171e","--card-solid":"#17171e","--muted":"#aaa"}}>
  <div style={{display:"flex",gap:4,flexWrap:"wrap"}}>
   <button onClick={()=>setMode(v=>v==="event"?"złote":"event")}>Przełącz kolekcję</button>
   <button onClick={()=>setReady(v=>!v)}>Zmień gotowość</button>
   <button onClick={()=>setSnapshot(s=>({...s,czlonkowie:s.czlonkowie.map((c,i)=>i===0?{...c,nazwa:"Nowy nick testowy"}:c)}))}>Zmień nick</button>
   <button onClick={()=>setSnapshot(s=>({...s,czlonkowie:s.czlonkowie.map((c,i)=>i===0?{id:300001,nazwa:c.nazwa}:c)}))}>Ponowna rekrutacja</button>
   <button onClick={()=>setSnapshot(s=>({...s,czlonkowie:s.czlonkowie.map((c,i)=>i===1?{...c,[IDENTITY_FIELD]:{...c[IDENTITY_FIELD],assetKey:ASSET_KEYS[0]}}:c)}))}>Konflikt przypisania</button>
   <button onClick={()=>setSnapshot(s=>({...s,eventImportRestoreRevision:"restored-test"}))}>Przywróć backup</button>
   <button onClick={()=>{setSnapshot(initial());setReady(true);}}>Reset fixture</button>
  </div>
  <output data-testid="identity-mode">{mode}</output><output hidden data-testid="identity-writes">{JSON.stringify(writes)}</output><output hidden data-testid="identity-profile">{profile}</output>
  <DaneView talie={decks} czlonkowie={current} czlonkowieOryg={snapshot.czlonkowie} typWymiany={mode} posiadane={cards[mode].posiadane} duplikaty={cards[mode].duplikaty} zalogowany={{rola:role,login:"Fixture 01"}} zapiszKarte={save} resolveFamilyIdentity={resolver} onOpenProfile={id=>setProfile(String(id)+":"+mode)}/>
 </main>;
}
// Real DANE / current WALKI profile entry points; only synthetic members and in-memory writes.
// Explicit synthetic review evidence. This code is compiled only by the isolated test runner.
// LAB only — synthetic local state. Real form and OCR flow; network mocked by browser test.
function IdentityLabFixture(){
 const [role,setRole]=useState(()=>new URLSearchParams(window.location.search).get("role")||"admin");
 const owner=role==="admin",admin=owner||role==="zastepca";
 const [data,setData]=useState(()=>{
  if(new URLSearchParams(window.location.search).has("former")){
   // Sonny left the roster; the old correction wrongly remembers him as B4stek.
   const row=(nazwa,obrazenia,poziom)=>({nazwa:"™FAM™"+nazwa,nazwaOCR:"™FAM™"+nazwa,obrazenia,tarcze:1,poziom,bylNaWalce:null});
   return {czlonkowie:["B4stek","Kasia","Krystian"].map((n,i)=>({id:830001+i,nazwa:"™FAM™"+n})),walkiAliasy:{sonny:{id:"830001",nazwa:"™FAM™B4stek"}},
    walki:[{id:"former-history",nazwa:"LAB - Walka 28",data:"2026-12-01T18:00:00Z",wygrana:true,wazna:false,gracze:[row("B4stek",3150000,2618),row("Sonny",857610,2635),row("Kasia",1370000,1416)]}]};
  }
  const full=new URLSearchParams(window.location.search).has("full");
  // 19 existing assets, 20 roster members: the last member deliberately has no asset.
  const czlonkowie=Array.from({length:full?20:3},(_,i)=>({id:820001+i,nazwa:"Testowy "+String(i+1).padStart(2,"0")+(i===19?" BardzoDługiNickBezSpacjiDoTestuResponsywności":""),...(ASSET_KEYS[i]?{[IDENTITY_FIELD]:{version:1,approved:true,memberId:String(820001+i),assetKey:ASSET_KEYS[i],restoreRevision:null}}:{})}));
  const walki=new URLSearchParams(window.location.search).has("history")?[{id:"fixture-history",nazwa:"LAB - Walka 29",data:"2026-12-01T18:00:00Z",wygrana:true,wazna:false,gracze:czlonkowie.map((m,i)=>({nazwa:m.nazwa,nazwaOCR:m.nazwa,obrazenia:8450000-i*1000000,tarcze:i,poziom:100+i,bylNaWalce:null}))}]:[];
  return {czlonkowie,walki};
 });
 const [ready,setReady]=useState(true),[fail,setFail]=useState(false),[visual,setVisual]=useState(null);
 const server=useRef(data);const update=n=>{server.current=n;setData(n);};
 useEffect(()=>{let active=true;readLabIdentityVisual(data,ready,true).then(v=>{if(active)setVisual({data,ready,v});}).catch(()=>{if(active)setVisual(null);});return()=>{active=false;};},[data,ready]);
 const writer=createIdentityWriteAdapter({getContext:()=>({role,ready}),transaction:async planner=>{
  if(fail)return false;const before=server.current,p=await planner(before);
  if(server.current!==before)throw Error("Dane zmieniły się.");if(p.fields)update(applyIdentityWritePatch(before,p));return p.status;
 }});
 const identityLab={data,ready,save:(w,aliases,confirmation)=>writer.saveBattle(w,aliases,confirmation),reviewHistory:writer.reviewHistory};
 return <main style={{padding:8,boxSizing:"border-box",color:"#ddd","--accent":"#e6c27b","--text":"#ddd","--border":"#57451c","--card":"#17171e","--card-solid":"#17171e","--muted":"#aaa"}}>
 <label>Rola testowa IDENTITIES <select aria-label="Rola testowa IDENTITIES" value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="member">Członek</option></select></label>
 <button onClick={()=>setReady(v=>!v)}>Zmień gotowość LAB</button><button onClick={()=>setFail(v=>!v)}>Symuluj awarię zapisu LAB</button>
 <button onClick={()=>{const s=server.current,p=planLabRoster(s,s.czlonkowie.map((m,i)=>i?m:{id:m.id+100000,nazwa:m.nazwa}));update({...s,...p.fields});}}>Zmień ID testowego gracza</button>
 <output hidden data-testid="lab-saved">{JSON.stringify(data.walki)}</output><output hidden data-testid="lab-aliases">{JSON.stringify(data.walkiAliasy||null)}</output><output hidden data-testid="lab-proofs">{JSON.stringify(data[WAR_IDENTITY_FIELD]||null)}</output>
 <WalkiView key={role} isAdmin={admin} identityOwner={owner} czlonkowie={data.czlonkowie} walki={data.walki} aliases={data.walkiAliasy||{}} identityLab={identityLab} dodajWalke={(w,aliases)=>writer.saveBattle(w,aliases,null)} identityVisual={visual?.data===data&&visual.ready===ready?visual.v:undefined} backupWalki={async()=>true} zapiszWalki={next=>writer.editBattles(data.walki,next)}/>
 </main>;
}
function IdentitiesWarFixture(){
 const role=new URLSearchParams(window.location.search).get("role")||"member";
 const scenario=new URLSearchParams(window.location.search).get("scenario")||"verified";
 const initial=useMemo(()=>{
  const czlonkowie=[addedKey||ASSET_KEYS[0],...ASSET_KEYS.slice(1,4)].map((assetKey,i)=>({id:810001+i,nazwa:i===3?"BardzoDługiNickTestowyBezSpacji":"Testowy "+String(i+1).padStart(2,"0"),[IDENTITY_FIELD]:{version:1,approved:true,memberId:String(810001+i),assetKey,restoreRevision:null}}));
  const rows=czlonkowie.map((m,i)=>({nazwa:m.nazwa,obrazenia:[8450000,7210000,6890000,1400000][i],tarcze:i+1,poziom:830-i,bylNaWalce:i!==3,statusAktywnosci:i===3?"brak_oznak":"mozliwa"}));
  if(scenario==="tie")rows[1].obrazenia=rows[0].obrazenia;
  const walki=[{id:"fixture-w29",nazwa:"H_T - Walka 29",data:"2026-12-02T18:00:00Z",wygrana:true,wersjaAktywnosci:2,opoznienieAktywnosci:0,gracze:rows},{id:"fixture-w28",nazwa:"Rywal testowy - Walka 28",data:"2026-12-01T18:00:00Z",wygrana:false,gracze:rows.map(g=>({...g,obrazenia:Math.round(g.obrazenia/2)}))}];
  const proofs=walki.flatMap(w=>w.gracze.map((g,i)=>({version:1,approved:true,battleId:w.id,memberId:String(czlonkowie[i].id),restoreRevision:null,battleVersion:warIdentityVersion(w),rowVersion:warIdentityVersion(g)}))).filter((p,i)=>scenario!=="none"&&(scenario!=="partial"||i!==4));
  return {data:{czlonkowie,walki},proofs};
 },[scenario]);
 const [data,setData]=useState(initial.data),[ready,setReady]=useState(true),[writes,setWrites]=useState(0);
 const visual=useMemo(()=>createWarIdentityVisualResolver({data,ready,proofs:initial.proofs}),[data,ready,initial]);
 return <main style={{padding:8,boxSizing:"border-box",color:"#ddd","--accent":"#e6c27b","--text":"#ddd","--border":"#57451c","--card":"#17171e","--card-solid":"#17171e","--muted":"#aaa"}}>
  <div style={{display:"flex",gap:4,flexWrap:"wrap"}}><button onClick={()=>setReady(v=>!v)}>Zmień gotowość</button><button onClick={()=>setData(d=>({...d,eventImportRestoreRevision:"restored"}))}>Przywróć backup</button><button onClick={()=>setData(d=>({...d,walki:d.walki.map((w,i)=>i===0?{...w,gracze:w.gracze.map((g,j)=>j===0?{...g,obrazenia:g.obrazenia+1}:g)}:w)}))}>Zmień wynik</button><button onClick={()=>setData(d=>({...d,czlonkowie:d.czlonkowie.map((m,i)=>i===0?{...m,nazwa:"Nowy nick"}:m)}))}>Zmień nick</button><button onClick={()=>{setData(initial.data);setReady(true);}}>Reset fixture</button></div>
  <output hidden data-testid="war-identity-writes">{writes}</output>
  <WalkiView czlonkowie={data.czlonkowie} walki={data.walki} archiwumWalk={[{sezon:"Archiwum testowe",data:1,walki:initial.data.walki}]} isAdmin={role==="admin"} zapiszWalki={async next=>{if(role!=="admin")throw Error("Unexpected write");setData(d=>({...d,walki:next}));setWrites(n=>n+1);return true;}} identityVisual={visual}/>
 </main>;
}
function IdentitiesProfileFixture(){
 const role=new URLSearchParams(window.location.search).get("role")||"admin";
 const initial=()=>({czlonkowie:[...rosterKeys.map((assetKey,i)=>({id:710001+i,nazwa:i===18?"BardzoDługiNickTestowyBezSpacji":"Testowy "+String(i+1).padStart(2,"0"),krag:3,kragEvent:2,[IDENTITY_FIELD]:{version:1,memberId:String(710001+i),assetKey,restoreRevision:null,approved:true}})),{id:720001,nazwa:"Rekrut testowy"}]});
 const [snapshot,setSnapshot]=useState(initial),[ready,setReady]=useState(true),[event,setEvent]=useState(false),[tab,setTab]=useState("dane"),[profile,setProfile]=useState(null),[writes,setWrites]=useState(0);
 const resolver=useMemo(()=>createFamilyIdentitySnapshotResolver(snapshot,ready),[snapshot,ready]);
 const members=snapshot.czlonkowie,member=profile?members.find(c=>c.id===profile.id):null;
 const decks=event?mirrorDecks.map(t=>({...t,id:"evt-"+t.id})):mirrorDecks;
 const owned=Object.fromEntries(mirrorCards.slice(0,3).map(k=>["710001_gm1_"+k.nazwa,true]));
 const warRows=[{id:"fixture-w1",data:"2026-12-01T18:00:00Z",nazwa:"Rywal testowy 1",wygrana:true,gracze:[{nazwa:"Testowy 01",poziom:826,obrazenia:2300000,tarcze:1,bylNaWalce:true},{nazwa:"Testowy 02",poziom:700,obrazenia:800000,tarcze:0,bylNaWalce:false}]},{id:"fixture-w2",data:"2026-12-02T18:00:00Z",nazwa:"Rywal testowy 2",wygrana:false,gracze:[{nazwa:"Testowy 01",poziom:830,obrazenia:2600000,tarcze:2,bylNaWalce:true}]}];
 const history=[{id:1,idRozpiski:"fixture-r1",wymiany:[{od:"Testowy 01",do:"Testowy 02"},{od:"Testowy 02",do:"Testowy 01"}],potwierdzone:{"Testowy 01":true}}];
 const save=(field,next)=>{if(role==="czlonek"||field!=="czlonkowie")throw Error("Unexpected fixture write");setSnapshot(s=>({...s,czlonkowie:next}));setWrites(n=>n+1);};
 useEffect(()=>{
  // Synthetic server events can arrive while a native modal makes the page inert.
  const receive=e=>{switch(e.detail){
   case "not-ready":setReady(false);break;
   case "ready":setReady(true);break;
   case "restore":setSnapshot(s=>({...s,eventImportRestoreRevision:"profile-restored"}));break;
   case "rename":setSnapshot(s=>({...s,czlonkowie:s.czlonkowie.map((c,i)=>i===0?{...c,nazwa:"Nowy nick testowy"}:c)}));break;
   case "remove":setSnapshot(s=>({...s,czlonkowie:s.czlonkowie.filter(c=>c.id!==710001)}));break;
   default:break;
  }};
  window.addEventListener("fixture-profile-snapshot",receive);return()=>window.removeEventListener("fixture-profile-snapshot",receive);
 },[]);
 return <main style={{padding:8,boxSizing:"border-box",color:"#ddd","--accent":"#ffd700","--text":"#ddd","--border":"#57451c","--card":"#17171e","--card-solid":"#17171e","--muted":"#aaa"}}>
  <div style={{display:"flex",gap:4,flexWrap:"wrap"}}><button className="pp-open" onClick={()=>setTab("dane")}>DANE</button><button className="pp-open" onClick={()=>setTab("walki")}>WALKI</button><button className="pp-open" onClick={()=>setEvent(v=>!v)}>{event?"EVENT":"GŁÓWNE"}</button></div>
  <output hidden data-testid="profile-identity-writes">{writes}</output>
  {tab==="dane"?<DaneView talie={decks} czlonkowie={event?members.map(c=>({...c,krag:c.kragEvent||1})):members} czlonkowieOryg={members} typWymiany={event?"event":"złote"} posiadane={event?{}:owned} duplikaty={{}} zalogowany={{rola:"czlonek",login:"Testowy 01"}} zapiszKarte={()=>{throw Error("Unexpected card write");}} resolveFamilyIdentity={resolver} onOpenProfile={id=>setProfile({id,event})}/>:<WalkiView czlonkowie={members} walki={warRows} isAdmin={false} onOpenProfile={name=>{const c=profileMember(members,name);if(c)setProfile({id:c.id,event:false});}}/>}
  {member&&<PlayerProfile key={String(member.id)+profile.event} member={member} roster={members} resolveFamilyIdentity={resolver} event={profile.event} talie={profile.event?mirrorDecks.map(t=>({...t,id:"evt-"+t.id})):mirrorDecks} posiadane={profile.event?{}:owned} duplikaty={{}} walki={warRows} historiaWymian={history} zalogowany={{rola:role,login:"Testowy 01"}} zapiszStrukture={save} onClose={()=>setProfile(null)}/>}
 </main>;
}

function IdentityManagementFixture(){
 const recoveryMode=new URLSearchParams(window.location.search).has("recovery");
 const [role,setRole]=useState(()=>new URLSearchParams(window.location.search).get("role")||"admin");
 const [backupMain]=useState(()=>({czlonkowie:Array.from({length:new URLSearchParams(window.location.search).has("reminder")?18:20},(_,i)=>({id:990001+i,nazwa:"Fixture "+String(i+1).padStart(2,"0")+(i===19?" BardzoDługiNickBezSpacjiDoTestuTelefonu":""),...(i<2?{[IDENTITY_FIELD]:{version:1,approved:true,memberId:String(990001+i),assetKey:ASSET_KEYS[i],restoreRevision:null}}:{})})),walki:[]}));
 const [data,setData]=useState(()=>recoveryMode?{...backupMain,eventImportRestoreRevision:"restored_fixture",czlonkowie:backupMain.czlonkowie.map(({[IDENTITY_FIELD]:ignored,...m})=>m)}:backupMain);
 const [ready,setReady]=useState(true),[fail,setFail]=useState(false),[writes,setWrites]=useState(0),[rosterWrites,setRosterWrites]=useState(0);
 const server=useRef(data);
 const update=d=>{server.current=d;setData(d);};
 const writer=createIdentityWriteAdapter({getContext:()=>({role,ready}),transaction:async planner=>{
  if(fail)return false;const before=server.current,p=await planner(before);
  if(server.current!==before)throw Error("Dane zmieniły się.");if(p.fields){update(applyIdentityWritePatch(before,p));setWrites(n=>n+1);}return p.status;
 }});
 const saveRestore=request=>writer.saveRestore({main:backupMain},request),save=writer.save;
 return <main style={{padding:8,boxSizing:"border-box","--accent":"#e5c27b","--text":"#ddd","--muted":"#aaa","--card-solid":"#17171e"}}>
 <label>Rola testowa <select aria-label="Rola panelu" value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
 <button onClick={()=>setReady(v=>!v)}>Gotowość panelu</button><button onClick={()=>setFail(v=>!v)}>Awaria panelu</button>
 <button onClick={()=>{server.current={...server.current,czlonkowie:server.current.czlonkowie.map((m,i)=>i===0?{...m,nazwa:"Zmieniony"}:m)};}}>Konflikt panelu</button>
 <output hidden data-testid="identity-management-state">{JSON.stringify(data)}</output><output hidden data-testid="identity-management-writes">{writes}</output><output hidden data-testid="identity-roster-writes">{rosterWrites}</output>
 {role!=="czlonek"&&<EdycjaCzlonkow czlonkowie={data.czlonkowie} zapisz={async members=>{if(fail||server.current!==data)return false;update({...server.current,czlonkowie:members});setRosterWrites(n=>n+1);return true;}} identityRole={role} identityManagement={{data,ready,save,...(recoveryMode?{restoreBackup:{main:backupMain},saveRestore}:{})}}/>}
 </main>;
}

function MembersFixture(){const [members,setMembers]=useState([...roster,{id:99,nazwa:"BardzoDługiNickBezSpacjiDoTestuTelefonu",krag:5,kragEvent:3}]);return <main style={{padding:14,"--accent":"#ffd700","--text":"#ddd","--muted":"#aaa","--card-solid":"#17171e"}}><EdycjaCzlonkow czlonkowie={members} zapisz={setMembers}/></main>;}
function AppearanceFixture(){
 const role=new URLSearchParams(window.location.search).get("role")||"admin";
 const admin=role==="admin"||role==="zastepca";
 const [tab,setTab]=useState("wyglad");
 const [generatorType,setGeneratorType]=useState("diamentowe");
 const openGenerator=id=>{const route=generatorDestination({rola:role},id,generatorType);if(route){setGeneratorType(route.type);setTab(route.tab);}};
 const [wyglad,setWyglad,motyw,storageOk]=useWyglad();
 const {appearanceScrollRef,handleAppearanceScroll,navHidden}=useAppearanceNavigation(wyglad,tab);
 const tabs=[...(admin?[{id:"command",label:"♛ Command"}]:[]),{id:"dane",label:"📋 Dane gangu"},{id:"osiagniecia",label:"🏆 Osiągnięcia"},{id:"duplikaty",label:"🔄 Duplikaty"},{id:"aktywna",label:"📋 ROZPISKA ●"},{id:"walki",label:"🎯 Walki"},...(admin?[{id:"testy",label:"▦ Narzędzia"},{id:"generatory",label:"⚡ Generatory"},{id:"gangi",label:"📈 Gangi"},{id:"raport",label:"📋 Raport"},{id:"edycja",label:"⚙️ Talie"},{id:"edycja_event",label:"🎉 Talie EVENT"},{id:"czlonkowie",label:"👥 Członkowie"}]:[])];
 const nav=position=><FamilyNavigation tabs={tabs} activeTab={generatorNavTab(tab)} onSelect={setTab} position={position} hidden={navHidden} hasActiveExchange/>;
 return <div style={{height:"100dvh",display:"flex",flexDirection:"column",background:"var(--bg)",overflow:"hidden"}}>
  <MotywStyle motyw={motyw} rozmiar={wyglad.rozmiar}/>
  <div ref={appearanceScrollRef} onScroll={handleAppearanceScroll} className="family-scroll" style={{flex:1,minHeight:0,overflowY:"auto",overflowX:"hidden"}}>
   <div style={{position:"relative",isolation:"isolate"}}>
    <div className={wyglad.uklad==="top"?"family-top-stack":"family-header-stack"}>
     <FamilyHeader metadata={<span className="gm-user-badge">Tester ({role})</span>} actions={<button className="gm-action gm-action-settings" aria-label="Ustawienia wyglądu" onClick={()=>setTab("wyglad")}>⚙︎</button>}/>
     {wyglad.uklad==="top"&&nav("top")}
    </div>
    <main className="gang-main-content" style={{padding:14}}>
     <output data-testid="appearance-tab">{tab}</output>
     {tab===GENERATORS_HOME&&<GeneratorsPanel user={{rola:role}} onOpen={openGenerator}/>}
     {isGeneratorTab(tab)&&<><GeneratorToolbar user={{rola:role}} tab={tab} type={generatorType} onBack={()=>setTab(GENERATORS_HOME)}/><output data-testid="generator-type">{generatorType}</output></>}
     {tab==="wyglad"?<WygladView wyglad={wyglad} setWyglad={setWyglad} storageOk={storageOk}/>:<><section className="cc-shell"><div className="cc-hero"><h2>COMMAND</h2></div><div className="cc-results"><span className="cc-result-win">Wygrana</span><span className="cc-result-loss">Przegrana</span></div></section><div className="family-dashboard"><div className="fd-metric"><strong>20</strong></div></div><div className="gm-card gm-owned gm-gold">Złota</div></>}
     <div style={{height:1200}} aria-hidden="true"/>
    </main>
   </div>
  </div>
  {wyglad.uklad==="bottom"&&nav("bottom")}
 </div>;
}
function CleanFixture(){
 const role=new URLSearchParams(window.location.search).get("role")||"admin";
 const isAdmin=role==="admin"||role==="zastepca";
 const [mode,setMode]=useState("menu"),[tab,setTab]=useState("dane");
 const data={czlonkowie:roster,talie:mirrorDecks,posiadane:{},duplikaty:{},walki:[]};
 return <main style={{padding:12,color:"#ddd","--accent":"#ffd700","--text":"#ddd","--border":"#57451c","--card":"#17171e","--muted":"#aaa"}}>
 <FamilyHeader compact={tab==="testy"&&isAdmin} metadata={<div className="gm-header-meta"><span className="gm-user-badge"><strong>Tester</strong> <span>({role})</span></span><span className="gm-online-badge">🟢 1 online</span></div>} actions={<> <button className="gm-action gm-action-exchange gm-exchange-diamond">💎 DIAMENTOWE</button><button className="gm-action gm-action-settings" aria-label="Ustawienia wyglądu">⚙︎</button><FamilySessionActions isAdmin={isAdmin} onBackup={()=>{setMode("backup");setTab("testy");}} onLogout={()=>setTab("logged-out")}/></>}/>
 <nav aria-label="Zakładki testowe">{["dane","duplikaty","aktywna","walki","wyglad",...(isAdmin?["command","generatory","gangi","raport","edycja","edycja_event","czlonkowie"]:[])].map(id=><button key={id} data-testid={"header-tab-"+id} onClick={()=>setTab(id)}>{id==="command"?<><FamilyCrown/> command</>:id}</button>)}</nav>
 {isAdmin&&<button onClick={()=>{setMode("menu");setTab("testy");}}>Narzędzia</button>}
 <output data-testid="tab">{tab}</output>
 {tab==="testy"&&isAdmin&&<TestyView tryb={mode} setTryb={setMode} dane={data} talie={mirrorDecks} czlonkowie={roster} posiadane={{}} duplikaty={{}} isAdmin={isAdmin} zalogowany={{rola:role,login:"Tester"}}/>}
 </main>;
}
function ReportVisualFixture(){
 const [scenario,setScenario]=useState("normal");
 const seed=useMemo(()=>{
  const values=[300,240,220,200,180,170,160,150,140,130,120,110,100,90,80,70,60,30,10];
  const czlonkowie=[...values.map((_,i)=>({id:"R"+i,nazwa:i===0?"BardzoDługiNickTestowyBezSpacjiDoWeryfikacji":"TEST "+String(i+1).padStart(2,"0"),krag:i===1?3:2})),{id:"R19",nazwa:"NOWY TEST",krag:1}];
  const talie=[{id:"demo",nazwa:"Demo",karty:[{nazwa:"Diament A",typ:"diamentowa"},{nazwa:"Diament B",typ:"diamentowa"},{nazwa:"Złota",typ:"złota"}]}];
  const posiadane={"R1_demo_Diament A":true,"R1_demo_Diament B":true,"R1_demo_Złota":true};
  const makeWalks=(flat)=>[0,1,2].map(j=>({id:"rv"+j,nazwa:"Walka test "+j,data:new Date(Date.UTC(2026,11,1+j*8,12)).toISOString(),wygrana:true,wazna:j===1,gracze:values.map((v,i)=>({nazwa:czlonkowie[i].nazwa,poziomNiepewny:false,poziom:1000+Math.round((flat?100:v)*j/2),obrazenia:(flat?100:v)*10000,bylNaWalce:i!==18||j===2,tarcze:0}))}));
  const progress=Array.from({length:43},(_,d)=>({id:"progress-"+d,nazwa:"Walka progres "+d,data:new Date(Date.UTC(2026,10,5+d,12)).toISOString(),wygrana:true,gracze:values.map((v,i)=>({nazwa:czlonkowie[i].nazwa,poziomNiepewny:false,poziom:1000+3*d+(i===1?Math.max(0,d-28)*9:0),obrazenia:v*10000*(i===1&&d>=28?2:1),tarcze:0,bylNaWalce:true}))}));
  const history=Array.from({length:64},(_,d)=>({id:"history-"+d,nazwa:"Walka historia "+d,data:new Date(Date.UTC(2026,9,15+d,12)).toISOString(),wygrana:true,gracze:values.map((v,i)=>({nazwa:czlonkowie[i].nazwa,poziomNiepewny:false,poziom:1000+3*d+(i===1?Math.max(0,d-33)*6+Math.max(0,d-56)*9:0),obrazenia:v*10000*(i===1?1+d/10:1),tarcze:0,bylNaWalce:true}))}));
  return {czlonkowie,talie,posiadane,walki:makeWalks(false),legacy:makeWalks(false).map(w=>({...w,gracze:w.gracze.map(g=>({...g,poziomNiepewny:undefined}))})),flat:makeWalks(true),progress,history};
 },[]);
 return <main style={{padding:8,background:"#0e0d11",color:"#ddd",minHeight:"100vh",boxSizing:"border-box","--text":"#ddd","--accent":"#e6c27b","--muted":"#aaa","--border":"#57451c"}}>
  <label>Scenariusz demo <select aria-label="Scenariusz demo" value={scenario} onChange={e=>setScenario(e.target.value)}><option value="normal">Dane testowe</option><option value="flat">Bez pochwał</option><option value="legacy">Odczyty wstępne</option><option value="progress">Progres 42 dni</option><option value="empty">Brak walk</option><option value="history-current">13 dni bez archiwum</option><option value="history">13 dni + archiwum</option></select></label>
  <RaportView czlonkowie={seed.czlonkowie} talie={seed.talie} posiadane={seed.posiadane} walki={scenario==="empty"?[]:scenario==="flat"?seed.flat:scenario==="legacy"?seed.legacy:scenario==="progress"?seed.progress:scenario.startsWith("history")?seed.history.slice(-14):seed.walki} archiwumWalk={scenario==="history"?[{sezon:"Testowe archiwum",walki:seed.history.slice(0,-14)}]:[]}/>
 </main>;
}
function IntelligenceFixture(){
 const [role,setRole]=useState("admin"),[ready,setReady]=useState(true),[profile,setProfile]=useState(null);
 const isAdmin=role==="admin"||role==="zastepca";
 const data=useMemo(()=>{
  const now=Date.now(),date=n=>new Date(now-n*86400000).toISOString();
  const members=[{id:"a",nazwa:"ALFA",krag:1},{id:"b",nazwa:"BRAVO",krag:1},{id:"c",nazwa:"CHARLIE",krag:1},{id:"d",nazwa:"BardzoDługiNickTestowyBezSpacjiDoWeryfikacji",krag:1}];
  const battles=Array.from({length:6},(_,i)=>({id:"w"+i,data:date(6-i),nazwa:"Walka "+i,wazna:i<2,wygrana:true,gracze:[{nazwa:"ALFA",poziom:100+i,tarcze:0,bylNaWalce:i<2?false:true,obrazenia:100000},{nazwa:"BRAVO",poziom:100+i,tarcze:0,bylNaWalce:true,obrazenia:i<3?100000:60000},{nazwa:"CHARLIE",poziom:100+i,tarcze:0,bylNaWalce:true,obrazenia:i<3?100000:150000}]}));
  const history=Array.from({length:3},(_,i)=>({id:now-i*1000,idRozpiski:"s"+i,data:date(i+1),wymiany:[{od:"ALFA"},{od:"CHARLIE"}],potwierdzone:{ALFA:i===2,CHARLIE:true}}));
  return {members,battles,history,strategy:{version:1,epoch:"demo",changes:[{mode:"DMG",at:now-7*86400000}]}};
 },[]);
 const [strategy,setStrategy]=useState(data.strategy);
 const save=async mode=>{const plan=planWarStrategyChange({main:{warStrategyV1:strategy},expected:strategy,role,mode,now:Date.now(),newEpoch:"demo"});setStrategy(plan.next);return true;};
 return <main style={{padding:8,boxSizing:"border-box",color:"#ddd","--accent":"#ffd700","--muted":"#aaa","--text":"#ddd","--border":"#555"}}>
  <label>Rola demo <select aria-label="Rola demo" value={role} onChange={e=>{setRole(e.target.value);setProfile(null)}}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
  <button type="button" onClick={()=>setReady(v=>!v)}>Zmień gotowość danych</button>
  <SeasonStrategyControl state={strategy} ready={ready} canEdit={role==="admin"} onSave={save}/>
  {isAdmin&&<RaportView strategyState={strategy} czlonkowie={data.members} walki={data.battles} intelligenceEnabled={isAdmin} intelligenceReady={ready} historiaWymian={data.history} onOpenProfile={name=>setProfile(profileMember(data.members,name))}/>}
  {isAdmin&&profile&&<PlayerProfile member={profile} roster={data.members} walki={data.battles} historiaWymian={data.history} zalogowany={{rola:role,login:"Admin"}} onClose={()=>setProfile(null)}/>}
 </main>;
}
const calendarCommandClock=()=>Date.parse("2026-12-15T12:00:00Z");
function CalendarFixture(){
 const day="2026-12-18",initial=Object.fromEntries(["2026-07-24","2026-11-20","2026-11-27","2026-12-04","2026-12-11",day].map((d,i)=>[d,[{id:"heist-"+i,typ:"card_heist",tekst:"Card Heist"}]]));
 const morning={kind:"diamentowe",day,cycleDay:"2026-12-17",planId:"demo"};
 const [tab,setTab]=useState("calendar"),[role,setRole]=useState("admin"),[failure,setFailure]=useState(false);
 const saved=useRef({events:calendarPublication(initial,morning),meta:readCalendarMeta()}),listener=useRef(null);
 const subscribe=useMemo(()=>callback=>{listener.current=callback;callback(saved.current.events,true,saved.current.meta);return ()=>{listener.current=null;};},[]);
 const notify=()=>listener.current?.(saved.current.events,true,saved.current.meta);
 const save=async request=>{if(failure)throw Error("Symulowany błąd zapisu");saved.current=mutateCalendarState(saved.current.events,saved.current.meta,request,role);notify();return true;};
 const publish=evening=>{saved.current={...saved.current,events:calendarPublication(saved.current.events,{...morning,...(evening?{cycleDay:day,planId:"evening"}:{planId:"morning-retry"})},saved.current.meta)};notify();};
 const user={rola:role,login:"Demo"};const isAdmin=commandLeader(user);
 return <main style={{padding:8,maxWidth:900,margin:"auto",minHeight:"100vh"}}>
 <label>Rola demo<select value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
 <button onClick={()=>setTab("command")}>COMMAND</button><button onClick={()=>setTab("calendar")}>Kalendarz demo</button>
 <button onClick={()=>setFailure(x=>!x)}>Symuluj błąd zapisu</button>
 <button onClick={()=>publish(false)}>Ponów poranną publikację</button><button onClick={()=>publish(true)}>Symuluj wieczorną publikację</button>
 {isAdmin&&tab==="calendar"&&<CalendarView role={role} subscribe={subscribe} onSave={save} activePlan={{idRozpiski:"demo"}} onOpenTrade={()=>setTab("trade")} todayOverride={day}/>}
 {tab==="command"&&<CommandCenter user={user} data={{czlonkowie:[],walki:[],talie:[],posiadane:{},duplikaty:{}}} history={[]} statusOnline={{}} gangReady historyReady onNavigate={()=>setTab("calendar")} onSaveCalendar={save} subscribeCalendar={subscribe} clock={calendarCommandClock}/>}
 {tab==="trade"&&<p>Rozpiska demo</p>}
 </main>;
}
function PostepCollectionFixture(){
 const [scenario,setScenario]=useState("normal"),[role,setRole]=useState("admin");
 const long="BardzoDługiNickBezSpacjiDoTestuPostępu";
 const members=[{id:"a",nazwa:"ALFA",krag:2},{id:"b",nazwa:"BRAVO",krag:1},{id:"c",nazwa:long,krag:6}];
 const talie=[{id:"d",numer:1,nazwa:"Bardzo długa nazwa talii do testu zawijania",nagroda_amunicja:100,karty:[{nazwa:"A"},{nazwa:"B"}]},{id:"e",numer:2,nazwa:"Druga talia",nagroda_amunicja:200,karty:[{nazwa:"A"},{nazwa:"B"},{nazwa:"C"}]}];
 const posiadane={"a_d_A":true,"b_d_A":true,"b_d_B":true,"b_e_A":true,"c_d_A":true};
 const czlonkowie=scenario==="empty"?[]:scenario==="single"?members.slice(0,1):scenario==="two"?members.slice(0,2):members;
 const decks=scenario==="no-decks"?[]:talie;
 const owned=scenario==="complete"?Object.fromEntries(members.flatMap(m=>decks.flatMap(d=>d.karty.map(k=>[m.id+"_"+d.id+"_"+k.nazwa,true])))):posiadane;
 const [mode,setMode]=useState("postep");
 return <main style={{padding:8,background:"#0b0c0e",minHeight:"100vh",color:"#ddd","--accent":"#e6c27b","--text":"#ddd","--muted":"#aaa","--border":"#57451c","--card":"#17171e","--card-solid":"#17171e"}}>
 <label>Scenariusz Postęp<select value={scenario} onChange={e=>setScenario(e.target.value)}>{["normal","loading","empty","no-decks","single","two","complete"].map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Rola Postęp<select value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
 {commandLeader({rola:role})&&<TestyView tryb={mode} setTryb={setMode} dane={{czlonkowie,talie:decks,posiadane:owned}} talie={decks} czlonkowie={czlonkowie} posiadane={owned} duplikaty={{}} isAdmin zalogowany={{rola:role,login:"Demo"}} gangReady={scenario!=="loading"} historyReady/>}
 </main>;
}
function DashboardEliteFixture(){
 const [tab,setTab]=useState("testy"),[mode,setMode]=useState("dashboard"),[empty,setEmpty]=useState(false),[role,setRole]=useState("admin");
 const user={rola:role,login:"Demo"},allowed=commandLeader(user);
 const seed=useMemo(()=>({czlonkowie:[{id:"a",nazwa:"ALFA",krag:2},{id:"b",nazwa:"BRAVO",krag:1},{id:"c",nazwa:"BardzoDługiNickBezSpacjiDoTestuDashboardu",krag:1}],talie:[{id:"d",numer:1,nazwa:"Bardzo długa nazwa talii do testu zawijania",karty:[{nazwa:"Karta A",typ:"złota"},{nazwa:"Karta B",typ:"złota"}]}],posiadane:{"a_d_Karta A":true,"a_d_Karta B":true,"b_d_Karta A":true},duplikaty:{"a_d_Karta A":2},walki:[{id:"demo",nazwa:"Demo",data:new Date().toISOString(),uczestnicy:["ALFA","BRAVO"]}],aktywnaWymiana:{idRozpiski:"demo",wymiany:[{od:"ALFA"},{od:"BRAVO"}],potwierdzone:{ALFA:true}}}),[]);
 const data=empty?{czlonkowie:[],talie:[],posiadane:{},duplikaty:{},walki:[]}:seed;
 const history=empty?[]:[{data:new Date().toISOString(),wymiany:[{od:"ALFA"},{od:"BRAVO"}],potwierdzone:{ALFA:true},lacznieWymian:2}];
 const online=empty?{}:{ALFA:Date.now()-1000};
 return <main style={{padding:8,background:"#0b0c0e",minHeight:"100vh",color:"#ddd","--accent":"#e6c27b","--text":"#ddd","--muted":"#aaa","--border":"#57451c","--card":"#17171e","--card-solid":"#17171e"}}>
 <button type="button" onClick={()=>{setTab("testy");setMode("dashboard")}}>TESTY Dashboard</button>
 <button type="button" onClick={()=>setTab("command")}>COMMAND Dashboard</button>
 <button type="button" onClick={()=>setEmpty(v=>!v)}>Zmień dane demo</button>
 <label>Rola Dashboard<select value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
 {allowed&&tab==="testy"&&<TestyView tryb={mode} setTryb={setMode} dane={data} talie={data.talie} czlonkowie={data.czlonkowie} posiadane={data.posiadane} duplikaty={data.duplikaty} isAdmin={allowed} zalogowany={user} historiaWymian={history} statusOnline={online} gangReady historyReady/>}
 {allowed&&tab==="command"&&<CommandCenter user={user} data={data} history={history} statusOnline={online} gangReady historyReady><AdminDashboard dane={data} talie={data.talie} historiaWymian={history} statusOnline={online} walki={data.walki}/></CommandCenter>}
 </main>;
}
function BossAssistantFixture(){
 const now=Date.parse("2026-12-26T14:00:00Z");
 const [role,setRole]=useState("admin"),[ready,setReady]=useState(true),[empty,setEmpty]=useState(false),[legacy,setLegacy]=useState(false),[profile,setProfile]=useState("");
 const data=useMemo(()=>{
  const names=["ALFA","BRAVO","CHARLIE","BardzoDługiNickBezSpacjiDoTestuBossa"];
  const row=(i,poziom)=>({nazwa:names[i],poziom,poziomNiepewny:false,obrazenia:100*(i+1),bylNaWalce:true});
  const battle=(id,data,gracze)=>({id,data,nazwa:id,gracze});
  return {czlonkowie:names.map((nazwa,i)=>({id:String(i),nazwa,krag:1})),walki:empty?[]:[
   battle("old","2026-12-20T22:59:00Z",[row(0,100),row(1,50)]),
   battle("start","2026-12-20T23:00:00Z",[row(0,110),row(1,80),row(2,100)]),
   battle("middle","2026-12-23T12:00:00Z",[row(0,115),row(1,84),row(2,100)]),
   battle("end","2026-12-26T12:00:00Z",[row(0,120),{...row(1,90),poziomNiepewny:legacy?undefined:false},row(2,100),row(3,500)])
  ],talie:[],posiadane:{},duplikaty:{}};
 },[empty,legacy]);
 return <main style={{padding:8,background:"#0b0c0e",minHeight:"100vh",color:"#ddd"}}>
  <label>Rola Bossa<select value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
  <button type="button" onClick={()=>setReady(v=>!v)}>Gotowość składu</button>
  <button type="button" onClick={()=>setEmpty(v=>!v)}>Puste walki</button>
  <button type="button" onClick={()=>setLegacy(v=>!v)}>Odczyt bez flagi</button>
  <output data-testid="boss-profile">{profile}</output>
  <CommandCenter user={{rola:role,login:"Demo"}} data={data} history={[]} statusOnline={{}} gangReady rosterReady={ready} historyReady clock={()=>now} onOpenProfile={setProfile}/>
 </main>;
}
function CommandFixture(){
 const [role,setRole]=useState("admin"),[ready,setReady]=useState(true),[profile,setProfile]=useState(null),[route,setRoute]=useState(["command"]);
 const [strategyMode,setStrategyMode]=useState(""),[savedStrategy,setSavedStrategy]=useState(null),[saveFails,setSaveFails]=useState(false);
 const user={rola:role,login:"Dowódca testowy"},isAdmin=commandLeader(user);
 const original=useMemo(()=>{const now=Date.now();return {czlonkowie:[{id:"a",nazwa:"ALFA",krag:1},{id:"b",nazwa:"BRAVO",krag:1},{id:"c",nazwa:"BardzoDługiNickBezSpacjiDoTestuDowodzenia",krag:1}],walki:[{id:"w1",nazwa:"Ważna walka DEMO",data:new Date(now-86400000).toISOString(),wazna:true,wygrana:true,gracze:[{nazwa:"ALFA",bylNaWalce:null,obrazenia:1000,poziom:100,tarcze:0},{nazwa:"BRAVO",bylNaWalce:"U",obrazenia:2000,poziom:100,tarcze:0}]}],talie:[{id:"d",numer:1,nazwa:"Talia demo",karty:[{nazwa:"Karta demo",typ:"złota"}]}],posiadane:{"a_d_Karta demo":true},duplikaty:{},aktywnaWymiana:{idRozpiski:"demo",data:new Date(now-1000).toISOString(),wymiany:[{od:"ALFA"},{od:"BRAVO"}],potwierdzone:{ALFA:true}}};},[]);
 const rankingDemo=useMemo(()=>{
  const now=Date.now(),czlonkowie=["ALFA","BRAVO","CHARLIE","DELTA","ECHO","FOXTROT","BardzoDługiNickBezSpacjiDoTestuDowodzenia"].map((nazwa,i)=>({id:"rank-"+i,nazwa,krag:1}));
  const dmg=[2000,2000,1500,1000,500,0,250],growth=[2,2,20,10,5,0,12];
  const walki=Array.from({length:3},(_,n)=>({id:"rank-war-"+n,nazwa:"Walka testowa "+n,data:new Date(now-(3-n)*86400000).toISOString(),...(n===1?{wygrana:false}:n===2?{wygrana:true}:{}),gracze:czlonkowie.map((m,i)=>({nazwa:m.nazwa,obrazenia:dmg[i],tarcze:0,poziom:100+n*growth[i],poziomNiepewny:i===6?undefined:false,bylNaWalce:true}))}));
  return {...original,czlonkowie,walki,warStrategyV1:strategyMode?{version:1,epoch:"rank-demo",changes:[{mode:strategyMode,at:now-4*86400000}]}:null};
 },[original,strategyMode]);
 const source=strategyMode?rankingDemo:original;
 const data=savedStrategy?{...source,warStrategyV1:savedStrategy}:source;
 const save=async request=>{if(saveFails)throw Error("Testowy błąd zapisu ustawień.");const plan=planWarStrategyChange({...request,main:data,expected:data.warStrategyV1??null,role,now:Date.now(),newEpoch:"command-demo"});setSavedStrategy(plan.next);return true;};
 const [tab,sub,battleId]=route;
 const theme=MOTYWY[new URLSearchParams(window.location.search).get("theme")];
 return <main className={theme?"gang-main-content":undefined} style={theme?{padding:8}:{padding:8,background:"#0b0c0e",minHeight:"100vh",color:"#ddd","--accent":"#e6c27b","--text":"#ddd","--muted":"#aaa","--border":"#57451c","--card":"#17171e","--card-solid":"#17171e"}}>
 {theme&&<><MotywStyle motyw={theme} rozmiar="normalny"/><FamilyNavigation tabs={[{id:"command",label:"♛ Command"},{id:"dane",label:"📋 Dane gangu"}]} activeTab="command" onSelect={()=>{}} position="bottom"/></>}
 <label>Rola demo <select aria-label="Rola demo" value={role} onChange={e=>{const r=e.target.value;setRole(r);setProfile(null);setRoute([commandStartTab({rola:r},data.aktywnaWymiana)])}}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
 <button type="button" onClick={()=>setReady(v=>!v)}>Zmień gotowość danych</button>
 <label>Strategia demo <select aria-label="Strategia demo" value={strategyMode} onChange={e=>{setStrategyMode(e.target.value);setSavedStrategy(null);}}><option value="">Brak</option><option value="DMG">DMG</option><option value="LVL">LVL</option></select></label>
 <button type="button" onClick={()=>setSaveFails(v=>!v)}>Symuluj błąd zapisu ustawień</button>
 {isAdmin&&<button type="button" onClick={()=>setRoute(["command"])}>Wróć do centrum</button>}
 <output data-testid="command-route">{route.join("|")}</output>
 {tab==="command"&&<CommandCenter onSaveStrategy={save} user={user} data={data} history={[]} statusOnline={{ALFA:Date.now()-1000}} gangReady={ready} historyReady={ready} onNavigate={(...args)=>setRoute(args)} onOpenProfile={name=>setProfile(profileMember(data.czlonkowie,name))}>{ready?<AdminDashboard dane={data} talie={data.talie} historiaWymian={[]} statusOnline={{ALFA:Date.now()-1000}} walki={data.walki}/>:<p>Statystyki szczegółowe oczekują na synchronizację.</p>}</CommandCenter>}
 {tab==="raport"&&isAdmin&&<RaportView strategyState={data.warStrategyV1} initialIntelligenceOpen={sub==="intelligence"} intelligenceEnabled intelligenceReady={ready} czlonkowie={data.czlonkowie} walki={data.walki} talie={data.talie} posiadane={data.posiadane} />}
 {tab==="walki"&&<WalkiView strategyState={data.warStrategyV1} initialHistory={sub==="history"} initialBattleId={battleId} czlonkowie={data.czlonkowie} walki={data.walki} isAdmin={isAdmin} zapiszWalki={()=>{throw Error("Demo read only")}}/>}
 {profile&&isAdmin&&<PlayerProfile member={profile} roster={data.czlonkowie} walki={data.walki} historiaWymian={[]} talie={data.talie} posiadane={data.posiadane} zalogowany={user} onClose={()=>setProfile(null)}/>}
 </main>;
}
function SmartEventImportFixture(){
 const seed=window.__testEventImport;
 const [main,setMain]=useState(seed.main),[event,setEvent]=useState(seed.event),[calls,setCalls]=useState(0),[repairs,setRepairs]=useState(0);
 const session=useRef(null);
 return <main style={{padding:8,boxSizing:"border-box",color:"#ddd","--text":"#ddd","--muted":"#aaa"}}>
 <button type="button" onClick={()=>setMain(m=>({...m,aktywnaWymiana:{typWymiany:"event"}}))}>Start testowej wymiany</button>
 <output data-testid="event-save-calls">{calls}</output><output data-testid="event-repair-calls">{repairs}</output>
 <SmartImportEventPanel main={main} event={event} onRepair={async(token,request)=>{
  if(session.current?.token!==token)throw Error("invalid receipt");
  const s=session.current;session.current=null;
  const plan=planImportRepair(s,main,event,request),next=structuredClone(event);
  for(const z of plan.changes)next[z.pole][z.key]=true;
  setEvent(next);setRepairs(c=>c+1);
  return {repairedCards:plan.cards,repairedFlags:plan.changes.length,verification:compareEventImportReadback(s.manifest,main,next),repair:null};
 }} onVerify={async manifest=>compareEventImportReadback(manifest,main,event)} onSave={async(scan,selection,approved)=>{
  const result=selectEventImport(planEventImport(scan,main,event),selection),manifest=eventImportManifest(scan,selection);
  assertEventImportManifest(manifest,approved,result);
  const nextMain={...main,czlonkowie:main.czlonkowie.map(c=>{const next=result.circles.find(k=>k.id===String(c.id));return next?{...c,kragEvent:next.run}:c})};
  const nextEvent={...event,posiadaneEvent:{...event.posiadaneEvent},duplikatyEvent:{...event.duplikatyEvent}};
  for(const z of result.changes){if(z.value)nextEvent[z.pole][z.key]=true;else delete nextEvent[z.pole][z.key];}
  if(seed.missing)for(const key of seed.missing){delete nextEvent.posiadaneEvent[key];delete nextEvent.duplikatyEvent[key];}
  setCalls(c=>c+1);setMain(nextMain);setEvent(nextEvent);
  const verification=compareEventImportReadback(manifest,nextMain,nextEvent),repair=seed.missing?{deadline:repairDeadline("event",scan)}:null;
  if(repair)session.current={token:repair,kind:"event",manifest,report:verification,deadline:repair.deadline,revision:null};
  return {...result,verification,repair};
 }}/>
 </main>;
}
function SmartMainImportFixture(){
 const seed=window.__testMainImport;
 const [main,setMain]=useState(seed.main),[calls,setCalls]=useState(0);
 const store=useRef(seed.main),session=useRef(null),[repairs,setRepairs]=useState(0);
 return <main style={{padding:8,boxSizing:"border-box",color:"#ddd","--text":"#ddd","--muted":"#aaa"}}>
 <output data-testid="main-save-calls">{calls}</output><output data-testid="main-repair-calls">{repairs}</output>
 <ImportSkanu dane={main} daneEvent={null} onRepair={async(token,request)=>{
  if(session.current?.token!==token)throw Error("invalid receipt");
  const s=session.current;session.current=null;
  const plan=planImportRepair(s,store.current,null,request),next=structuredClone(store.current);
  for(const z of plan.changes)next[z.pole][z.key]=true;
  store.current=next;setMain(next);setRepairs(c=>c+1);
  const verification=compareMainImportReadback(s.manifest,next);
  const repair=verification.status==="mismatch"?{deadline:s.deadline}:null;
  if(repair)session.current={...s,token:repair,report:verification};
  return {repairedCards:plan.cards,repairedFlags:plan.changes.length,verification,repair};
 }} onVerify={async manifest=>compareMainImportReadback(manifest,store.current)} onSave={async(scan,changes,runs,approval)=>{
  validateSmartWrites(scan,store.current,changes,runs,Date.now(),approval);
  const next=structuredClone(store.current);
  for(const z of changes){if(z.wart)next[z.pole][z.klucz]=true;else delete next[z.pole][z.klucz];}
  for(const r of runs)next.czlonkowie.find(p=>String(p.id)===String(r.id)).krag=r.run;
  if(seed.missing)for(const key of seed.missing){delete next.posiadane[key];delete next.duplikaty[key];}
  store.current=next;setMain(next);setCalls(c=>c+1);
  const verification=compareMainImportReadback(approval.manifest,next);
  const repair=seed.missing?{deadline:repairDeadline("main",scan)}:null;
  if(repair)session.current={token:repair,kind:"main",manifest:approval.manifest,report:verification,deadline:repair.deadline,revision:null};
  return {total:changes.length+runs.length,skipped:approval.manifest.skipped.length,verification,repair};
 }}/>
 </main>;
}
function SafehouseFixture(){
 const seed=window.__testSafehouse;
 return <main style={{padding:8,boxSizing:"border-box",color:"#ddd","--text":"#ddd","--muted":"#aaa"}}><BackupDanych dane={seed.main}><ImportSkanu dane={seed.main} daneEvent={seed.event}/><SmartImportEventPanel main={seed.main} event={seed.event}/></BackupDanych></main>;
}
const view=new URLSearchParams(window.location.search).get("view");
function EventV4LiveFixture(){
 const [initial]=useState(demoFixture);
 const [gang,setGang]=useState(()=>({czlonkowie:initial.members,walki:initial.walki}));
 const [gangReady,setGangReady]=useState(true);
 const [approvals,setApprovals]=useState([]);
 const [historyReady,setHistoryReady]=useState(false);
 const rename=()=>{const next=gang.czlonkowie.map((p,i)=>i===0?{...p,nazwa:'TEST NOWY'}:p);setApprovals(old=>reconcileContinuity(old,next));setGang(g=>({...g,czlonkowie:next}));};
 const event=useEventSnapshot();
 const current=event.dane??initial.eventData;
 return <main className="ev4-demo">
  <button onClick={()=>event.przyjmijSnapshot(initial.eventData,{ready:true})}>Serwer EVENT</button>
  <button onClick={()=>event.przyjmijSnapshot(current,{ready:false})}>Cache EVENT</button>
  <button onClick={()=>event.przyjmijSnapshot(current,{ready:true})}>Potwierdź EVENT</button>
  <button onClick={event.unavailable}>Błąd EVENT</button>
  <button onClick={()=>setGangReady(v=>!v)}>Gotowość gangu</button>
  <button onClick={rename}>Zmień nazwę</button>
  <button onClick={()=>setHistoryReady(v=>!v)}>Gotowość historii</button>
  <button onClick={()=>setGang(g=>({...g,walki:[...g.walki,{id:'war-new',data:new Date(initial.now-3600000).toISOString(),gracze:[{nazwa:'TEST 2',bylNaWalce:true,poziomAkt:200}]}]}))}>Nowa walka</button>
  <button onClick={()=>event.przyjmijReset(current.eventEpoch,{...current,eventEpoch:current.eventEpoch+'-next'})}>Reset EVENT</button>
  <button onClick={()=>event.przyjmijSnapshot(initial.eventData,{ready:true})}>Stara epoka</button>
  <EventV4Live gangData={gang} eventData={event.dane} gangReady={gangReady} eventReady={event.ready} historySource={{seasonId:'synthetic-season',seasonStart:initial.seasonStart,now:initial.now,walki:gang.walki,ready:historyReady&&gangReady}} approvals={approvals} onApprovals={setApprovals}/>
 </main>;
}

// Synthetic admin preview: no Firebase data, actual worker and generator.
function EventFairTradeFixture(){
 const [initial]=useState(()=>{
  const d=demoFixture(),p=d.eventData.posiadaneEvent,dup=d.eventData.duplikatyEvent;
  for(const key of Object.keys(p))delete p[key];for(const key of Object.keys(dup))delete dup[key];
  for(const m of d.members)for(const t of d.eventData.talieEvent)for(const c of t.karty)p[m.id+'_'+t.id+'_'+c.nazwa]=true;
  for(const [id,t,c] of [['P1',1,1],['P1',1,2],['P1',7,1],['P1',7,2],['P1',7,3],['P1',7,4]])delete p[id+'_T'+t+'_Karta '+c];
  dup['P5_T1_Karta 1']=true;dup['P6_T1_Karta 2']=true;
  return d;
 });
 const [role,setRole]=useState('admin'),[ready,setReady]=useState(true);
 const source={seasonId:'synthetic-season',seasonStart:initial.seasonStart,now:initial.now,walki:initial.walki,ready:true};
 const approvals=initial.members.map(p=>({memberId:p.id,nickname:p.nazwa,since:initial.seasonStart,seasonId:source.seasonId,seasonStart:source.seasonStart}));
 const history=[1,2,3].map(i=>({idRozpiski:'fair-'+i,data:new Date(initial.seasonStart+i*86400000).toISOString(),typWymiany:'event',algorytm:'event-v4',eventEpoch:initial.eventData.eventEpoch,seasonId:source.seasonId,powodZamkniecia:'zamkniecie',eventPolicy:{receiverIds:initial.members.map(p=>p.id)},wymiany:[{rowId:'P8',donorId:'P8',receiverId:'P2',deckId:'T2',od:'TEST 8',do:'TEST 2',talia:'Talia 2',karta:'Karta '+i}],potwierdzone:{'TEST 8':true},potwierdzonychCount:1,lacznieWymian:1}));
 return <main className="ev4-demo"><label>Rola<select aria-label="Rola" value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option></select></label><button onClick={()=>setReady(v=>!v)}>Stan historii</button><EventV4Live gangData={{czlonkowie:initial.members,walki:initial.walki}} eventData={initial.eventData} gangReady eventReady historySource={source} approvals={approvals} fairHistory={{history,ready}} fairAdmin={role==='admin'}/></main>;
}

function EventV4MemoryFixture(){
 const [initial]=useState(demoFixture);
 const storageKey='synthetic-membership-fixture-v1';
 const [gang,setGang]=useState(()=>{try{const raw=localStorage.getItem(storageKey);if(raw)return JSON.parse(raw);}catch{}return {czlonkowie:initial.members,walki:initial.walki};});
 const [ready,setReady]=useState(true),[visible,setVisible]=useState(true),[fail,setFail]=useState(false);
 const serial=useRef(0);
 const source={seasonId:'synthetic-season',seasonStart:initial.seasonStart,now:initial.now,walki:gang.walki,ready};
 const save=next=>{localStorage.setItem(storageKey,JSON.stringify(next));setGang(next);};
 const change=async request=>{
  if(fail){setFail(false);throw Error('Symulowany błąd zapisu');}
  const memory=planMembershipChange({main:gang,source,request,revision:'fixture-'+Date.now()+'-'+(++serial.current)});
  save({...gang,eventMembershipV1:memory});return true;
 };
 const rename=()=>{const members=gang.czlonkowie.map(p=>p.id==='P2'?{...p,nazwa:'TEST ZMIENIONY'}:p);
  save({...gang,...planMembershipRosterChange({main:gang,members,expected:membershipExpectation(gang),revision:'rename-'+Date.now()})});
 };
 return <main className="ev4-demo">
  <button onClick={()=>setVisible(v=>!v)}>Przełącz widok</button>
  <button onClick={()=>setReady(v=>!v)}>Gotowość serwera</button>
  <button onClick={()=>setFail(true)}>Następny zapis odrzucony</button>
  <button onClick={rename}>Zmień tożsamość</button>
  {visible&&<EventV4Live gangData={gang} eventData={initial.eventData} gangReady={ready} eventReady={true} historySource={source} membership={{expected:membershipExpectation(gang),approvals:readMembership(gang,source),change}}/>}
 </main>;
}

function EventV4EndToEndFixture(){
 const [initial]=useState(()=>{const d=demoFixture(),now=Date.now(),seasonStart=now-8*86400000;return {...d,now,seasonStart,walki:d.walki.map(w=>({...w,data:new Date(Date.parse(w.data)-d.seasonStart+seasonStart).toISOString()}))};});
 const [gang,setGang]=useState(()=>({czlonkowie:initial.members,walki:initial.walki,aktywnaWymiana:null})),[event,setEvent]=useState(initial.eventData);
 const [role,setRole]=useState('admin'),[ready,setReady]=useState(true),[fail,setFail]=useState(false),[history,setHistory]=useState([]),[writes,setWrites]=useState(0);
 const season={seasonId:'synthetic-season',seasonStart:initial.seasonStart};
 const actor={rola:role,login:role==='czlonek'?(gang.aktywnaWymiana?.wymiany[0]?.od||'TEST 5'):'Admin'};
 const source={...season,now:initial.now,walki:gang.walki,ready};
 const publish=async request=>{
  if(fail){setFail(false);throw Error('Symulowany konflikt publikacji');}
  const round=planEventPublication({main:gang,event,season,request,now:Date.now(),ready});
  setWrites(v=>v+1);setGang(g=>({...g,aktywnaWymiana:{...round,idRozpiski:'fixture-round',wersjaRozpiski:0,potwierdzoneTs:{},logiPotwierdzen:{publication:{typ:'publikacja',kto:actor.login,nick:'',czas:Date.now()}}}}));return true;
 };
 const change=async request=>{
  if(fail){setFail(false);throw Error('Symulowany błąd zapisu');}
  const p=planEventLifecycle({main:gang,event,season,request,actor,ready});
  if(p.kind==='noop')return 'bez_zmian';
  setWrites(v=>v+1);
  if(p.kind==='close'){const w=p.round;setHistory(h=>[{...w,id:Date.now(),lacznieWymian:w.wymiany.length,potwierdzonychCount:p.completed,logiPotwierdzen:Object.values(w.logiPotwierdzen).sort((a,b)=>b.czas-a.czas)},...h]);setGang(g=>({...g,aktywnaWymiana:null}));return true;}
  if(p.kind==='confirm'){
   setEvent(e=>({...e,posiadaneEvent:{...e.posiadaneEvent,[p.cardKey]:true}}));
   setGang(g=>{const w=g.aktywnaWymiana,czas=Date.now();return {...g,aktywnaWymiana:{...w,wersjaRozpiski:p.revision,potwierdzone:{...w.potwierdzone,[p.row.od]:true},potwierdzoneTs:{...w.potwierdzoneTs,[p.row.od]:czas},logiPotwierdzen:{...w.logiPotwierdzen,[p.row.rowId]:{typ:'potwierdzenie',kto:actor.login,nick:p.row.od,czas}}}};});
  }else setGang(g=>({...g,aktywnaWymiana:{...g.aktywnaWymiana,wymiany:p.rows,wersjaRozpiski:p.revision}}));
  return true;
 };
 return <main className="ev4-demo">
  <label>Rola<select aria-label="Rola EVENT V4" value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
  <button onClick={()=>setReady(v=>!v)}>Gotowość serwera</button>
  <button onClick={()=>setFail(true)}>Odrzuć następny zapis</button>
  <button onClick={()=>setGang(g=>({...g,eventMembershipV1:{version:1,revision:'changed-'+Date.now()}}))}>Zmień źródło potwierdzeń</button>
  <output data-testid="ev4-fixture-writes">{writes}</output><output data-testid="ev4-fixture-history">{history.length}</output>
  <output data-testid="ev4-fixture-owned">{Object.values(event.posiadaneEvent).filter(v=>v===true).length-Object.values(initial.eventData.posiadaneEvent).filter(v=>v===true).length}</output>
  {gang.aktywnaWymiana?<EventV4Active key={gang.aktywnaWymiana.idRozpiski} round={gang.aktywnaWymiana} members={gang.czlonkowie} eventData={event} gangReady={ready} eventReady={ready} actor={actor} change={change}/>:role!=='czlonek'?<EventV4Live gangData={gang} eventData={event} gangReady={ready} eventReady={ready} historySource={source} onPublish={publish}/>:<p>Brak aktywnej wymiany</p>}
  <HistoriaWymianContent seasonIndex={{aktywny:season.seasonId,rozpoczeto:season.seasonStart,historia:[]}} historia={history} aktywnaWymiana={gang.aktywnaWymiana} czlonkowie={gang.czlonkowie} pokazLogi={role==='admin'} archiwizuj={()=>{throw Error('Legacy archive must not run for EVENT V4');}} usunWpis={()=>{}}/>
 </main>;
}

function HistorySeasonFixture(){
 const date=s=>Date.parse(s),start=date('2026-02-01T12:00:00Z'),oldStart=date('2026-01-01T00:00:00Z');
 const index={aktywny:'S2',rozpoczeto:start,historia:[{id:'S1',zakonczono:start},{id:'S0',zakonczono:oldStart}]};
 const [ready,setReady]=useState(true),[seasonReady,setSeasonReady]=useState(true),[role,setRole]=useState('admin');
 const members=[{id:'a',nazwa:'ALFA'},{id:'b',nazwa:'BETA'},{id:'c',nazwa:'BardzoDługiNickTestowyBezSpacjiDoWeryfikacji'}];
 const row=(id,data,typWymiany,wymiany,potwierdzone,extra={})=>({id,idRozpiski:'p'+id,data,typWymiany,wymiany,potwierdzone,lacznieWymian:wymiany.length,potwierdzonychCount:Object.values(potwierdzone).filter(Boolean).length,...extra});
 const history=[row(6,'2026-02-10T10:00:00Z','event',[{od:'ALFA',do:'BETA'}],{}, {idRozpiski:'event-copy'}),row(5,'2026-02-10T10:00:00Z','event',[{od:'ALFA',do:'BETA'}],{ALFA:true},{idRozpiski:'event-copy',seasonId:'S2',powodZamkniecia:'zamkniecie',algorytm:'event-v4',logiPotwierdzen:[{typ:'publikacja',kto:'Tester',nick:'',czas:start}]}),row(4,'2026-02-01T12:00:00Z','złote',[{od:'BETA',do:'ALFA'},{od:'ALFA',do:'BETA'}],{BETA:true}),row(3,'2026-01-10T10:00:00Z','diamentowe',[{od:'BETA',do:'ALFA'}],{BETA:true}),row(2,'2025-12-10T10:00:00Z','event',[{od:'BETA',do:'ALFA'}],{BETA:true},{seasonId:'S0'}),row(1,'unknown','event',[],{})];
 const [records,setRecords]=useState(history),[action,setAction]=useState('');
 const approvals=members.slice(0,2).map(p=>({memberId:p.id,nickname:p.nazwa,seasonId:'S2',seasonStart:start,since:start}));
 return <main style={{padding:8,background:'#0b0c0e','--accent':'#e6c27b','--border':'#57451c','--muted':'#aaa','--text':'#eee','--card':'#17171e','--card-solid':'#25252a'}}>
  <button onClick={()=>setReady(v=>!v)}>Stan historii</button><button onClick={()=>setSeasonReady(v=>!v)}>Stan sezonu</button><button onClick={()=>setRole(v=>v==='admin'?'member':'admin')}>Zmień rolę</button>
  <output data-testid="history-action">{action}</output>
  <HistoriaWymianContent historia={records} seasonIndex={seasonReady?index:null} historyReady={ready} czlonkowie={members} approvals={approvals} pokazLogi={role==='admin'} aktywnaWymiana={{typWymiany:'złote',idRozpiski:'active'}} archiwizuj={()=>setAction('archive')} usunWpis={id=>{setRecords(v=>v.filter(r=>r.id!==id));setAction('remove:'+id);}}/>
 </main>;
}

function EventV4HistoryFixture(){
 const [active,setActive]=useState({typWymiany:'złote'}),[archives,setArchives]=useState(0);
 const examples=[
  {id:1,typWymiany:'złote'},
  {id:2,typWymiany:'diamentowe'},
  {id:3,typWymiany:'event'},
  {id:4,typWymiany:'event',algorytm:'event-v4',eventV4Schema:1},
 ].map(w=>({...w,data:'2026-01-01T10:00:00Z',wymiany:[],potwierdzone:{},potwierdzonychCount:0,lacznieWymian:0}));
 return <main className="ev4-demo">
  <button onClick={()=>setActive({typWymiany:'event',algorytm:'event-v4',eventV4Schema:1,wymiany:{}})}>Uszkodzona rozpiska</button>
  <output data-testid="history-fixture-archives">{archives}</output>
  <HistoriaWymianContent seasonIndex={{aktywny:"test-history",rozpoczeto:Date.parse("2025-12-01T00:00:00Z"),historia:[]}} historia={examples} aktywnaWymiana={active} pokazLogi={true} archiwizuj={()=>setArchives(n=>n+1)} usunWpis={()=>{}}/>
  {active.algorytm==='event-v4'&&<EventV4Active round={active} members={[]} eventData={{}} gangReady={true} eventReady={true} actor={{rola:'admin',login:'Admin'}} change={()=>{throw Error('Unexpected write');}}/>}
 </main>;
}

const emptyReplacementHistory=async()=>[];
function ReplacementFixture(){
 const [kind,setKind]=useState('diamentowe'),[selector,setSelector]=useState('złote'),[data,setData]=useState(null),[event,setEvent]=useState(null),[result,setResult]=useState('');
 const seed=k=>{
  const make=(prefix,typ)=>({id:prefix,nazwa:prefix+' talia',numer:1,nagroda_amunicja:1000,karty:Array.from({length:9},(_,i)=>({nazwa:prefix+' karta '+i,typ}))});
  const t=make('O',k==='złote'?'złota':'diamentowa'),et=make('E','diamentowa'),members=[{id:'D',nazwa:'Dawca',krag:1,kragEvent:2},{id:'A',nazwa:'A'},{id:'B',nazwa:'B'}];
  const maps=t=>{const has={['D_'+t.id+'_'+t.karty[0].nazwa]:true,['D_'+t.id+'_'+t.karty[1].nazwa]:true},dup={...has};for(const c of t.karty.slice(1))has['B_'+t.id+'_'+c.nazwa]=true;return {has,dup}};
  const m=maps(t),e=maps(et),selected=k==='event'?et:t;
  const w={idRozpiski:'fixture-'+k,wersjaRozpiski:0,typWymiany:k,data:'2026-12-01',wymiany:[{od:'Dawca',do:'A',talia:selected.nazwa,karta:selected.karty[1].nazwa}],potwierdzone:{}};
  setData({czlonkowie:members,talie:[t],posiadane:m.has,duplikaty:m.dup,aktywnaWymiana:w});setEvent({talieEvent:[et],posiadaneEvent:e.has,duplikatyEvent:e.dup});setResult('');
 };
 const ctx=activeCollection(data?{...data,typWymiany:selector}:null,event);
 return <main style={{padding:12,'--accent':'#ffd700','--border':'#665020','--muted':'#aaa','--text':'#ddd','--card':'#17171e'}}>
 <label>Rozpiska <select aria-label="Typ rozpiski" value={kind} onChange={e=>setKind(e.target.value)}>{['złote','diamentowe','event'].map(k=><option key={k}>{k}</option>)}</select></label>
 <button onClick={()=>seed(kind)}>Otwórz testową rozpiskę</button>
 <label>Górny przełącznik <select aria-label="Górny przełącznik" value={selector} onChange={e=>setSelector(e.target.value)}>{['złote','diamentowe','event'].map(k=><option key={k}>{k}</option>)}</select></label>
 <output data-testid="replacement-result">{result}</output>
 {data&&<AktywnaWymiana key={data.aktywnaWymiana.idRozpiski} aktywnaWymiana={data.aktywnaWymiana} zalogowany={{login:'admin',rola:'admin'}} czlonkowie={ctx.czlonkowie} talie={ctx.talie} posiadane={ctx.posiadane} duplikaty={ctx.duplikaty} typWymiany={ctx.kind} collectionReady={ctx.valid} isAdmin loadHistory={emptyReplacementHistory} zapiszWymianyAkt={async(rows,nick,expected,request)=>{const checked=checkedReplacement(data,event,data.aktywnaWymiana,request);setData(d=>({...d,aktywnaWymiana:{...d.aktywnaWymiana,wymiany:checked.rows,wersjaRozpiski:d.aktywnaWymiana.wersjaRozpiski+1}}));setResult('podmieniono');return true;}} zapiszPotwierdzenie={async(nick,value)=>{setData(d=>({...d,aktywnaWymiana:{...d.aktywnaWymiana,potwierdzone:{[nick]:value}}}));return true;}} zapiszKarte={activeCardWriter(ctx,async(pole,k,value)=>{setData(d=>({...d,posiadane:{...d.posiadane,[k]:value}}));setResult("ordinary:"+k);},async(pole,k,value)=>{setEvent(d=>({...d,posiadaneEvent:{...d.posiadaneEvent,[k]:value}}));setResult("event:"+k);})}/>}
 </main>;
}
function SecurityFixture(){
 const rows=[
  {nick:"Fixture Admin",rola:"admin",typ:"login",czas:1796083200000,fp:"fixture-admin"},
  {nick:"Fixture Long Nick "+ "X".repeat(90),rola:"czlonek",typ:"login_nowe_urzadzenie",noweUrzadzenie:true,czas:"2026-12-01T10:00:00Z",fp:"fixture-new"},
  {nick:"Fixture Admin",rola:"admin",typ:"wejscie",czas:1796083200001,fp:"fixture-admin"},
  {nick:"Fixture Member",rola:"czlonek",typ:"pin_ustawiony",czas:1796083200002,fp:"fixture-member"}
 ];
 const [blocks,setBlocks]=useState([{nick:"Fixture Old",fp:"fixture-old",czas:1796083200000,powod:"Test"}]),[mode,setMode]=useState("ok"),[role,setRole]=useState("admin"),[loading,setLoading]=useState(false),[calls,setCalls]=useState(0);
 const change=async(kind,fp,nick)=>{
  setCalls(n=>n+1);
  if(mode==="fail")return false;
  if(mode==="cancel")return null;
  if(mode==="throw")throw Error("Synthetic failure");
  if(kind==="block")setBlocks(old=>[...old,{nick,fp,czas:1796083200000}]);
  else setBlocks(old=>old.filter(row=>row.fp!==fp));
  return true;
 };
 return <main style={{padding:12,background:"#0e1012",maxWidth:1000,margin:"auto",boxSizing:"border-box",color:"#ddd"}}>
 <label>Wynik testowy <select aria-label="Wynik testowy" value={mode} onChange={e=>setMode(e.target.value)}>{["ok","fail","cancel","throw"].map(v=><option key={v}>{v}</option>)}</select></label>
 <label>Rola testowa <select aria-label="Rola testowa" value={role} onChange={e=>setRole(e.target.value)}>{["admin","zastepca","czlonek"].map(v=><option key={v}>{v}</option>)}</select></label>
 <button onClick={()=>setLoading(v=>!v)}>Zmień gotowość historii</button><output data-testid="security-calls">{calls}</output>
 <FamilySecurityPanel logs={loading?null:rows} blocks={loading?null:blocks} isAdmin={role!=="czlonek"} canSeeBlocks={role==="admin"} onBlock={(fp,nick)=>change("block",fp,nick)} onUnblock={fp=>change("unblock",fp)}/>
 </main>;
}
function LeadershipFixture(){
 const [role,setRole]=useState("czlonek"),[ready,setReady]=useState(true),[profile,setProfile]=useState(false),[mixed,setMixed]=useState(false);
 const data=useMemo(()=>{
  const roster=[{id:"a",nazwa:"ALFA",krag:1},{id:"b",nazwa:"BRAVO",krag:1}];
  const walki=Array.from({length:10},(_,i)=>({id:"l"+i,nazwa:"Walka demo",data:Date.now()-(11-i)*86400000,gracze:roster.map(m=>({nazwa:m.nazwa,obrazenia:i<5?100:200,bylNaWalce:true,tarcze:0}))}));
  return {roster,walki,talie:[{id:"d",nazwa:"Demo",karty:[{nazwa:"X"},{nazwa:"Y"}]}],posiadane:{"a_d_X":true},archive:[],ready:true};
 },[]);
 const user={rola:role,login:role==="zastepca"?"BEZ KARTOTEKI":"BRAVO"};
 const input={...data,ready,walki:mixed?data.walki.map((w,i)=>({...w,gracze:w.gracze.map(g=>({...g,...(g.nazwa==="BRAVO"?{tylkoAktywnosc:true,obrazenia:0}:i===0?{obrazeniaNiepewne:true}:i===1?{duplikatOdczytu:true,konfliktOdczytu:false}:{})}))})):data.walki};
 return <main style={{padding:8,color:"#ddd","--text":"#ddd","--accent":"#e6c27b","--muted":"#aaa","--card":"#17171e"}}>
 <label>Rola Leadership<select value={role} onChange={e=>setRole(e.target.value)}><option value="czlonek">Członek</option><option value="admin">Admin</option><option value="zastepca">Zastępca</option></select></label>
 <button type="button" onClick={()=>setReady(v=>!v)}>Zmień gotowość Leadership</button>
 <button type="button" onClick={()=>setMixed(v=>!v)}>Dane mieszane V5</button>
 <FamilyAchievements data={input} user={user} onOpenProfile={()=>setProfile(true)}/>
 <button type="button" onClick={()=>setProfile(true)}>Profil ALFA</button>
 {profile&&<PlayerProfile member={data.roster[0]} roster={data.roster} walki={data.walki} talie={data.talie} posiadane={data.posiadane} zalogowany={user} leadershipData={input} onClose={()=>setProfile(false)}/>}
 <CommandCenter user={user} data={{czlonkowie:data.roster,walki:data.walki,talie:data.talie,posiadane:data.posiadane}} history={[]} gangReady={ready} historyReady={ready}/>
 </main>;
}
function V6Fixture(){
 const [role,setRole]=useState("czlonek"),[page,setPage]=useState(null),[profile,setProfile]=useState(false),[ready,setReady]=useState(true),[mode,setMode]=useState("research_v6");
 const roster=[{id:"a",nazwa:"ALFA",krag:1},{id:"b",nazwa:"BRAVO",krag:1}];
 const user={rola:role,login:"ALFA"};
 const own=ownDossier(roster,user,ready);
 return <main style={{padding:8,color:"#ddd","--text":"#ddd","--accent":"#e6c27b","--muted":"#aaa","--card":"#17171e","--bg":"#101113"}}>
  <label>Rola V6<select value={role} onChange={e=>{setRole(e.target.value);setPage(null);setProfile(false);setMode("research_v6");}}><option value="czlonek">Członek</option><option value="zastepca">Zastępca</option><option value="admin">Admin</option></select></label>
  <button type="button" onClick={()=>setReady(v=>!v)}>Zmień gotowość V6</button>
  <IntelligenceEntry onOpen={()=>setPage("home")}/>
  {page&&<IntelligenceDialog page={page} onPage={setPage} onClose={()=>setPage(null)} ownAvailable={!!own} onOpenOwn={()=>{if(own){setPage(null);setProfile(true);}}}/>}
  {profile&&<PlayerProfile member={roster[0]} roster={roster} walki={[]} talie={[]} zalogowany={user} leadershipData={{ready,roster,walki:[],archive:[],talie:[],posiadane:{}}} onClose={()=>setProfile(false)} onOpenDamage={()=>{setProfile(false);setPage("damage");}}/>}
  {role==="admin"||role==="zastepca"?<TestyView tryb={mode} setTryb={setMode} zalogowany={user} isAdmin={true} dane={{czlonkowie:roster}} czlonkowie={roster} talie={[]} posiadane={{}} duplikaty={{}} walki={[]} historiaWymian={[]} />:<ResearchLab user={user}/>}
 </main>;
}
// LIGA: real views and real write planner over an in-memory document; screenshots are mocked by the browser test.
function LigaFixture(){
 const params=new URLSearchParams(window.location.search),role=params.get("role")||"admin",admin=role!=="member";
 const doc=useRef(null),listeners=useRef(new Set()),[saved,setSaved]=useState(null),[command,setCommand]=useState(params.has("command")),[start,setStart]=useState(false),[archiwum,setArchiwum]=useState([]);
 const [walki,setWalki]=useState(()=>[["Trudnee Sprawy - Walka 14",15,true],["13 - Walka 19",9,false],["GoodJob - Walka 29",1,true]].map(([nazwa,dni,wygrana])=>({id:nazwa,nazwa,data:new Date(Date.now()-dni*86400000).toISOString(),wygrana,gracze:players.slice(0,3)})));
 const subscribe=useMemo(()=>(cb,onError)=>{const run=()=>{try{cb(czytajLige(doc.current),true);}catch(e){onError(e);}};listeners.current.add(run);run();return()=>listeners.current.delete(run);},[]);
 const save=async request=>{if(!admin)throw Error("Unexpected member write");if(params.has("fail"))throw Error("Symulowana awaria.");doc.current=request.akcja?planPowiazania(doc.current,request):planImport(doc.current,request,Date.now());setSaved(doc.current);listeners.current.forEach(f=>f());return true;};
 return <main style={{padding:14,boxSizing:"border-box",fontFamily:"Georgia,serif",color:"#ddd","--accent":"#ffd700",background:"#0a0a10"}}>
  <button type="button" onClick={()=>{setStart(false);setCommand(v=>!v);}}>Przełącz COMMAND</button>
  {params.has("reset")&&<button type="button" onClick={()=>{setArchiwum(a=>[...a,{sezon:"Testowy reset",data:Date.now(),walki}]);setWalki([]);}}>Symuluj reset</button>}
  <output hidden data-testid="liga-doc">{JSON.stringify(saved)}</output><output hidden data-testid="liga-walki">{JSON.stringify(walki.map(w=>[w.nazwa,w.wygrana]))}</output>
  {command?<CommandCenter user={{rola:role}} data={{walki,archiwumWalk:archiwum,czlonkowie:roster}} history={[]} statusOnline={{}} gangReady historyReady subscribeLiga={subscribe} onNavigate={(tab,sub)=>{if(tab==="walki"&&sub==="liga"){setStart(true);setCommand(false);}}}/>
  :<WalkiView czlonkowie={roster} walki={walki} archiwumWalk={archiwum} isAdmin={admin} initialLiga={start} subscribeLiga={subscribe} zapiszLige={save} backupWalki={async()=>true} zapiszWalki={async w=>{setWalki(w);return true;}} dodajWalke={async w=>{setWalki(o=>[...o,w]);return true;}}/>}
 </main>;
}
// Synthetic gold/diamond exchange: 1 has no spare cards, 2 has spares nobody lacks, 6 has nothing marked.
function DonorCheckFixture(){
 const [kind,setKind]=useState("złote"),[admin,setAdmin]=useState(true);
 const data=useMemo(()=>{
  const talie=Array.from({length:15},(_,i)=>({id:i+1,nazwa:"Talia "+(i+1),numer:i+1,karty:Array.from({length:9},(_,j)=>({nazwa:"Karta "+(j+1),typ:j<6?"złota":"diamentowa"}))}));
  const czlonkowie=["Zenek","BardzoDługiNickGracza","Ala","Ola","Ela","Nowy"].map((nazwa,i)=>({id:i+1,nazwa,krag:1}));
  const posiadane={},duplikaty={};
  const own=(p,t,c,dup)=>{posiadane[p+"_"+t+"_Karta "+c]=true;if(dup)duplikaty[p+"_"+t+"_Karta "+c]=true;};
  for(let p=1;p<=5;p++)for(let t=1;t<=15;t++)for(let c=1;c<=9;c++)if((t*9+c+p)%7>1)own(p,t,c,p>=3&&(t+c+p)%3===0);
  for(let t=1;t<=15;t++)for(let c=1;c<=9;c++)if(c<=2)own(6,t,c,false);
  for(let p=1;p<=6;p++)for(const c of [1,2])own(p,1,c,p===2);
  for(let c=7;c<=9;c++)own(1,2,c,true);
  return {talie,czlonkowie,posiadane,duplikaty};
 },[]);
 const at=Date.parse("2026-12-10T10:00:00Z");
 const fairHistory=useMemo(()=>({ready:true,season:{id:"s1",start:Date.parse("2026-12-03T00:00:00Z")},walki:[],history:[{id:at,idRozpiski:"r1",data:new Date(at).toISOString(),typWymiany:"złote",wymiany:[{od:"Ala",do:"Ola"}],potwierdzone:{Ala:true},fairRound:{v:1,seasonId:"s1",seasonStart:Date.parse("2026-12-03T00:00:00Z"),receivers:data.czlonkowie.map(p=>({id:String(p.id),nick:p.nazwa}))}}]}),[data,at]);
 return <main style={{padding:8,background:"#101117",color:"#eee",minHeight:"100vh"}}>
  <button onClick={()=>setKind(k=>k==="złote"?"diamentowe":"złote")}>Zmień rodzaj</button><button onClick={()=>setAdmin(a=>!a)}>Zmień rolę</button>
  <TradeV4Preview {...data} typWymiany={kind} activeExchange={null} fairHistory={fairHistory} fairAdmin={admin}/>
 </main>;
}
ReactDOM.createRoot(document.getElementById("root")).render(view==="donor-check"?<DonorCheckFixture/>:view==="liga"?<LigaFixture/>:view==="boss-assistant"?<BossAssistantFixture/>:view==="family-v6"?<V6Fixture/>:view==="leadership"?<LeadershipFixture/>:view==="appearance"?<AppearanceFixture/>:view==="calendar"?<CalendarFixture/>:view==="history-season"?<HistorySeasonFixture/>:view==="report-visual"?<ReportVisualFixture/>:view==="security"?<SecurityFixture/>:view==="safehouse"?<SafehouseFixture/>:view==="replacement"?<ReplacementFixture/>:view==="smart-event-import"?<SmartEventImportFixture/>:view==="smart-main-import"?<SmartMainImportFixture/>:view==="eventv4fair"?<EventFairTradeFixture/>:view==="eventv4history"?<EventV4HistoryFixture/>:view==="eventv4e2e"?<EventV4EndToEndFixture/>:view==="eventv4memory"?<EventV4MemoryFixture/>:view==="eventv4live"?<EventV4LiveFixture/>:view==="eventv4"?<EventV4Demo/>:view==="postep-collection"?<PostepCollectionFixture/>:view==="dashboard-elite"?<DashboardEliteFixture/>:view==="command"?<CommandFixture/>:view==="intelligence"?<IntelligenceFixture/>:view==="profile"?<PlayerProfileDemo/>:view==="clean"?<CleanFixture/>:view==="identity-management"?<IdentityManagementFixture/>:view==="members"?<MembersFixture/>:view==="identity-lab"?<IdentityLabFixture/>:view==="identities-war"?<IdentitiesWarFixture/>:view==="identities-profile"?<IdentitiesProfileFixture/>:view==="identities-dane"?<IdentitiesDaneFixture/>:view==="mirror"?<MirrorFixture/>:view==="gangi"?<GangiFixture/>:view==="talie"?<TalieFixture/>:view==="event"?<EventFixture/>:<Fixture/>);
