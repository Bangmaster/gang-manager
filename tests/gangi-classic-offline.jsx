// Offline tester shell around the real classic GANGI view. Nicks follow the owner's screenshot, all history is made up.
import React,{useMemo,useState} from "react";
import {createRoot} from "react-dom/client";
import GangiClassicView from "../src/GangiClassicView";
import {MotywStyle} from "../src/FamilyAppearance";
import {MOTYWY} from "../src/familyAppearance.mjs";
import "../src/gangStyles.css";
const shot=(data,rows)=>{const r=[...rows].sort((a,b)=>b[1]-a[1]);return {data,ts:Date.parse(data+"T12:00:00Z"),moc:r.reduce((s,x)=>s+x[1],0),liczba:r.length,gracze:r.map(([n,l],i)=>({m:i+1,n,l}))};};
const ekipa=k=>[["™FAM™Tatuś",[2691,3300,3331,3350]],["™FAM™Bangmasta",[2483,3030,3050,3066]],["™FAM™Bubu",[2412,2940,2963,2980]],["™FAM™Kasia",[1422,1580,1588,1595]]].map(([n,l])=>[n,l[k]]);
const sceny={
 teraz:{opis:"Martur wszedł mniejszym kontem",co:"Ma być niebieska zmiana konta i zero −1173. W „ostatnim kroku” Martur2 ma zwykłe +31.",s:[["2026-12-04",[...ekipa(0),["Martur",3102],["™FAM™Sonny",2653]]],["2026-12-30",[...ekipa(1),["Martur2",1929]]],["2027-01-01",[...ekipa(2),["Martur2",1960]]]]},
 powrot:{opis:"Martur wraca na duże konto",co:"Przełącz na „ostatni krok”: zmiana konta zamiast lewego +1150.",s:[["2026-12-30",[...ekipa(1),["Martur2",1929]]],["2027-01-01",[...ekipa(2),["Martur2",1960]]],["2027-01-03",[...ekipa(3),["Martur",3110]]]]},
 literowka:{opis:"Zwykła literówka z odczytu",co:"Krystian odczytany jako Krystlan dalej ma normalny przyrost +421.",s:[["2026-12-04",[...ekipa(0),["™FAM™Krystian",1995]]],["2027-01-01",[...ekipa(2),["™FAM™Krystlan",2416]]]]},
};
function App(){
 const [scena,setScena]=useState("teraz"),[motyw,setMotyw]=useState("gold"),x=sceny[scena];
 const sub=useMemo(()=>{
  const gangi={g:{id:"g",nazwa:"FAMILY",nasz:true,snapshoty:sceny[scena].s.map(a=>shot(...a))}};
  const nie=async()=>{throw Error("Tester niczego nie zapisuje.");};
  return {seasons:cb=>{cb({aktywny:"demo",historia:[]});return ()=>{};},season:(id,a,cb)=>{cb(a?{}:gangi);return ()=>{};},save:nie,remove:nie,reset:nie,export:nie,import:nie};
 },[scena]);
 return <div className="demo gang-main-content"><MotywStyle motyw={MOTYWY[motyw]} rozmiar="normalny"/>
  <div className="demo-pasek"><b>TESTER GANGÓW</b><span>Zmyślona historia, nic się nie zapisuje</span>
   <select aria-label="Sytuacja" value={scena} onChange={e=>setScena(e.target.value)}>{Object.keys(sceny).map(k=><option key={k} value={k}>{sceny[k].opis}</option>)}</select>
   <select aria-label="Motyw" value={motyw} onChange={e=>setMotyw(e.target.value)}>{Object.keys(MOTYWY).map(m=><option key={m} value={m}>{MOTYWY[m].nazwa||m}</option>)}</select>
   <span>Stuknij FAMILY w tabeli. {x.co}</span></div>
  <GangiClassicView key={scena} isAdmin={false} subscriptions={sub}/>
 </div>;
}
createRoot(document.getElementById("root")).render(<App/>);
