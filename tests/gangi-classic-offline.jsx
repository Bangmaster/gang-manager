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
 teraz:{opis:"Martur wszedł mniejszym kontem",co:"Martur2 ma być na liście z 1929 → 1960 (+31), bez −1173.",s:[["2026-12-04",[...ekipa(0),["Martur",3102],["™FAM™Sonny",2653]]],["2026-12-30",[...ekipa(1),["Martur2",1929]]],["2027-01-01",[...ekipa(2),["Martur2",1960]]]]},
 powrot:{opis:"Martur wraca na duże konto",co:"Przełącz na „ostatni krok”: Martur na liście jako „nowe konto”, bez lewego +1150.",s:[["2026-12-30",[...ekipa(1),["Martur2",1929]]],["2027-01-01",[...ekipa(2),["Martur2",1960]]],["2027-01-03",[...ekipa(3),["Martur",3110]]]]},
 tag:{opis:"Odczyt pomylił Ⓡ z Ⓟ",co:"Wszyscy mają mieć Ⓡ, bez doklejonego „nes”. Nowy tylko Nowik, odeszła tylko Morgana.",s:[["2026-12-04",[["Tytan",5544],["Rumcajs83",2948],["Worma",2761],["Sajgon",2721],["TSIMOY",2713],["GRkanas",1257],["GRtomas",916],["💀Aηábẹla💀",3160],["Morgana",2778]].map(([n,l])=>["HeⓇ"+n,l])],["2027-01-01",[["HeⓅTytan",6100],["HeⓅnes Rumcajs83",3565],["HeⓅnes Worma",3400],["HeⓅnes Sajgon",3213],["HeⓅnes TΣIMOY",3349],["HeⓅnes GRkanas",2217],["HeⓅnes GRtomas",2188],["HeⓅnes ☠️AηáBẹla☠️",3647],["HeⓅnes Nowik",3092]]]]},
 literowka:{opis:"Zwykła literówka z odczytu",co:"Krystian odczytany jako Krystlan dalej ma normalny przyrost +421.",s:[["2026-12-04",[...ekipa(0),["™FAM™Krystian",1995]]],["2027-01-01",[...ekipa(2),["™FAM™Krystlan",2416]]]]},
};
function App(){
 const [scena,setScena]=useState("teraz"),[motyw,setMotyw]=useState("gold"),x=sceny[scena];
 const sub=useMemo(()=>{
  const gangi={g:{id:"g",nazwa:scena==="tag"?"HeⓇnes":"FAMILY",nasz:scena!=="tag",snapshoty:sceny[scena].s.map(a=>shot(...a))}};
  const nie=async()=>{throw Error("Tester niczego nie zapisuje.");};
  return {seasons:cb=>{cb({aktywny:"demo",historia:[]});return ()=>{};},season:(id,a,cb)=>{cb(a?{}:gangi);return ()=>{};},save:nie,remove:nie,reset:nie,export:nie,import:nie};
 },[scena]);
 return <div className="demo gang-main-content"><MotywStyle motyw={MOTYWY[motyw]} rozmiar="normalny"/>
  <div className="demo-pasek"><b>TESTER GANGÓW</b><span>Zmyślona historia, nic się nie zapisuje</span>
   <select aria-label="Sytuacja" value={scena} onChange={e=>setScena(e.target.value)}>{Object.keys(sceny).map(k=><option key={k} value={k}>{sceny[k].opis}</option>)}</select>
   <select aria-label="Motyw" value={motyw} onChange={e=>setMotyw(e.target.value)}>{Object.keys(MOTYWY).map(m=><option key={m} value={m}>{MOTYWY[m].nazwa||m}</option>)}</select>
   <span>Stuknij {scena==="tag"?"HeⓇnes":"FAMILY"} w tabeli. {x.co}</span></div>
  <GangiClassicView key={scena} isAdmin={false} subscriptions={sub}/>
 </div>;
}
createRoot(document.getElementById("root")).render(<App/>);
