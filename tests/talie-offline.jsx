// Offline tester shell. Real TALIE and TALIE EVENT views; rewards and most card names are made up, no data leaves this file.
import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {EdycjaTalii,EdycjaTaliiEvent} from "../src/TalieView";
import {MotywStyle} from "../src/FamilyAppearance";
import {MOTYWY} from "../src/familyAppearance.mjs";
import "../src/gangStyles.css";
const N=["Mitologia wikingów","Nordyccy Bogowie","Zorza polarna","Statki wikingów","Nordyckie Sagi","Krajobrazy fiordów","Kultura Saamów","Szwedzki folklor","Duńskie Legendy","Fińska zima","Kamienie runiczne","Słońce o północy","Wędkowanie pod lodem","Kuchnia skandynawska","Tradycje Nocy Świętojańskiej"];
const E=["Odliczanie na wesoło","Północne postanowienia","Strój świąteczny","Nieproszeni goście","Toasty szampanem","Tradycje noworoczne","Psoty o północy"];
const karty=(ev,pierwsze=[])=>Array.from({length:9},(_,i)=>({nazwa:pierwsze[i]||"Karta "+(i+1),typ:ev||i>5?"diamentowa":"złota"}));
const nagrody={nagroda_amunicja:500,nagroda_amunicja_k2:500,nagroda_amunicja_k3:1000,nagroda_amunicja_k4:1000,nagroda_amunicja_k5:2000};
const zwykle=()=>N.map((nazwa,i)=>({id:"t"+i,numer:i+1,nazwa,karty:karty(false,i?[]:["Norse Gods","Ragnarok"]),...nagrody,...(i===1?{nagroda_amunicja_k6:12500}:{})}));
const eventowe=()=>E.map((nazwa,i)=>({id:"e"+i,numer:i+1,nazwa,karty:karty(true,i?[]:["Countdown tactics","Time synchronization"]),nagroda_amunicja:4000,nagroda_amunicja_k2:4000,nagroda_amunicja_k3:4000}));
const wyczysc=t=>t.map(x=>({...x,nazwa:"",karty:[]}));
const czekaj=()=>new Promise(r=>setTimeout(r,600));
let nr=0;
const analizator=async()=>{await czekaj();nr++;return {sukces:true,dane:{talia:"Talia ze screena "+nr,karty:karty(false)}};};
function App(){
 const [widok,setWidok]=useState("talie"),[motyw,setMotyw]=useState("gold"),[talie,setTalie]=useState(zwykle),[ev,setEv]=useState(eventowe),[epoka,setEpoka]=useState("e1"),[klucz,setKlucz]=useState(0);
 const importer=async r=>{
  await czekaj();
  const lista=r.eventowy?ev:talie,cel=r.oczekiwana;
  const wynik=cel?{...cel,nazwa:r.nazwa.trim(),karty:r.karty}:{id:r.id,numer:r.numer,nazwa:r.nazwa.trim(),karty:r.karty,nagroda_amunicja:0,...Object.fromEntries(Object.entries(r.noweNagrody).filter(([k,v])=>k.startsWith("nagroda_")&&v!=="").map(([k,v])=>[k,Number(v)]))};
  if(lista.some(t=>t.id!==wynik.id&&t.nazwa&&t.nazwa===wynik.nazwa))throw Error("Talia o tej nazwie istnieje pod innym numerem.");
  (r.eventowy?setEv:setTalie)(cel?lista.map(t=>t.id===cel.id?wynik:t):[...lista,wynik]);return wynik;
 };
 const event=widok==="event";
 return <div className="demo gang-main-content"><MotywStyle motyw={MOTYWY[motyw]} rozmiar="normalny"/>
  <div className="demo-pasek"><b>TESTER TALII</b><span>Dane tylko w tej karcie</span>
   <button type="button" onClick={()=>setWidok(event?"talie":"event")}>{event?"Pokaż TALIE":"Pokaż TALIE EVENT"}</button>
   <select aria-label="Motyw" value={motyw} onChange={e=>setMotyw(e.target.value)}>{Object.keys(MOTYWY).map(m=><option key={m} value={m}>{MOTYWY[m].nazwa||m}</option>)}</select>
   <button type="button" onClick={()=>{(event?setEv:setTalie)(wyczysc);setKlucz(k=>k+1);}}>Puste po resecie</button>
   <button type="button" onClick={()=>{setTalie(zwykle());setEv(eventowe());setKlucz(k=>k+1);}}>Od nowa</button></div>
  {event?<EdycjaTaliiEvent key={"e"+klucz+epoka} talieEvent={ev} eventEpoch={epoka} zapisz={setEv} importer={importer} analizator={analizator} resetEvent={async()=>{await czekaj();setEv(wyczysc);setEpoka(e=>e+"x");}}/>
  :<EdycjaTalii key={"t"+klucz} talie={talie} zapisz={setTalie} talieEvent={ev} eventEpoch={epoka} importer={importer} analizator={analizator}/>}
 </div>;
}
createRoot(document.getElementById("root")).render(<App/>);
