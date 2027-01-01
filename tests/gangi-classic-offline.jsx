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
 nicki:{opis:"Ozdobne nicki, dodawanie zdjęcia",gang:"✨✨XYLO✨✨",co:"1) Stuknij XYLO: czyste nicki i cały skład w tabelce, nowi z 🆕. 2) „✏️ Popraw graczy”: połącz Hej1tu3byłem z Hejką i popraw komuś nick. 3) Wybierz DOWOLNY obrazek z telefonu i „Odczytaj” (odczyt jest udawany), potem odpowiedz na „Kto to?” i zapisz.",s:[["2026-12-01",[["✨XY✨ Filar",5000],["✨✨XY✨✨ PłOŖUN✨✨",3852],["✨ XY ✨ Hejka ✨",3608],["✨XY✨ⓋⒺⓇⓄ",3100],["✨XY✨ Ala ✨CPT",2000]]],["2026-12-20",[["✨XY✨ Filar",5300],["✨XY✨ PłØRUN ✨",4200],["✨XY✨ Hej1tu3byłem",3900],["✨XY✨ Lutek",2700],["✨XY✨ Ala",2300]]]]},
 pewnosc:{opis:"Żółty „?” do potwierdzenia",gang:"NIEPEWNI",co:"Stuknij NIEPEWNI. Marcelka ma „?”. Kliknij „Tak, ta sama” albo „Ktoś inny” i zobacz, co się zmieni.",s:[["2026-12-01",[["Filar",5000],["Marianna",3000]]],["2026-12-04",[["Filar",5040],["Marcelka",3040]]]]},
 teraz:{opis:"Martur wszedł mniejszym kontem",co:"Martur2 ma być na liście z 1929 → 1960 (+31), bez −1173.",s:[["2026-12-04",[...ekipa(0),["Martur",3102],["™FAM™Sonny",2653]]],["2026-12-30",[...ekipa(1),["Martur2",1929]]],["2027-01-01",[...ekipa(2),["Martur2",1960]]]]},
 powrot:{opis:"Martur wraca na duże konto",co:"Przełącz na „ostatni krok”: Martur na liście jako „nowe konto”, bez lewego +1150.",s:[["2026-12-30",[...ekipa(1),["Martur2",1929]]],["2027-01-01",[...ekipa(2),["Martur2",1960]]],["2027-01-03",[...ekipa(3),["Martur",3110]]]]},
 tag:{opis:"Odczyt pomylił Ⓡ z Ⓟ",co:"Same nicki, bez HeⓇ i „nes”. Nowy tylko Nowik, odeszła tylko Morgana.",s:[["2026-12-04",[["Tytan",5544],["Rumcajs83",2948],["Worma",2761],["Sajgon",2721],["TSIMOY",2713],["GRkanas",1257],["GRtomas",916],["💀Aηábẹla💀",3160],["Morgana",2778]].map(([n,l])=>["HeⓇ"+n,l])],["2027-01-01",[["HeⓅTytan",6100],["HeⓅnes Rumcajs83",3565],["HeⓅnes Worma",3400],["HeⓅnes Sajgon",3213],["HeⓅnes TΣIMOY",3349],["HeⓅnes GRkanas",2217],["HeⓅnes GRtomas",2188],["HeⓅnes ☠️AηáBẹla☠️",3647],["HeⓅnes Nowik",3092]]]]},
 literowka:{opis:"Zwykła literówka z odczytu",co:"Krystian odczytany jako Krystlan dalej ma normalny przyrost +421.",s:[["2026-12-04",[...ekipa(0),["™FAM™Krystian",1995]]],["2027-01-01",[...ekipa(2),["™FAM™Krystlan",2416]]]]},
};
const nazwaSceny=k=>sceny[k].gang||(k==="tag"?"HeⓇnes":"FAMILY");
const start=k=>({g:{id:"g",nazwa:nazwaSceny(k),nasz:k!=="tag"&&k!=="nicki",snapshoty:sceny[k].s.map(a=>shot(...a))}});
function App(){
 const [scena,setScena]=useState("nicki"),[motyw,setMotyw]=useState("gold"),x=sceny[scena];
 const [gangi,setGangi]=useState(()=>start("nicki"));
 const zmien=k=>{setScena(k);setGangi(start(k));};
 const sub=useMemo(()=>{
  const nie=async()=>{throw Error("Tester tego nie robi.");};
  return {seasons:cb=>{cb({aktywny:"demo",historia:[]});return ()=>{};},season:(id,a,cb)=>{cb(a?{}:gangi);return ()=>{};},save:async g=>{setGangi(x=>({...x,[g.id]:g}));return true;},remove:async id=>{setGangi(x=>Object.fromEntries(Object.entries(x).filter(([k])=>k!==id)));return true;},reset:nie,export:nie,import:nie};
 },[gangi]);
 return <div className="demo gang-main-content"><MotywStyle motyw={MOTYWY[motyw]} rozmiar="normalny"/>
  <div className="demo-pasek"><b>TESTER GANGÓW</b><span>Zmyślone dane, nic nie trafia do apki</span>
   <select aria-label="Sytuacja" value={scena} onChange={e=>zmien(e.target.value)}>{Object.keys(sceny).map(k=><option key={k} value={k}>{sceny[k].opis}</option>)}</select>
   <select aria-label="Motyw" value={motyw} onChange={e=>setMotyw(e.target.value)}>{Object.keys(MOTYWY).map(m=><option key={m} value={m}>{MOTYWY[m].nazwa||m}</option>)}</select>
   <span>{scena==="nicki"?"":"Stuknij "+nazwaSceny(scena)+" w tabeli. "}{x.co}</span></div>
  <GangiClassicView key={scena} isAdmin={true} subscriptions={sub}/>
 </div>;
}
createRoot(document.getElementById("root")).render(<App/>);
