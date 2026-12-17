import React,{useState,useMemo} from "react";
import RaportView from "./RaportView";
import "./gangStyles.css";
export default function ReportVisualDemo(){
 const [scenario,setScenario]=useState("progress");
 const seed=useMemo(()=>{
  const values=[300,240,220,200,180,170,160,150,140,130,120,110,100,90,80,70,60,30,10];
  const czlonkowie=[...values.map((_,i)=>({id:"R"+i,nazwa:i===0?"BardzoDługiNickTestowyBezSpacjiDoWeryfikacji":"TEST "+String(i+1).padStart(2,"0"),krag:i===1?3:2})),{id:"R19",nazwa:"NOWY TEST",krag:1}];
  const talie=[{id:"demo",nazwa:"Demo",karty:[{nazwa:"Diament A",typ:"diamentowa"},{nazwa:"Diament B",typ:"diamentowa"},{nazwa:"Złota",typ:"złota"}]}];
  const posiadane={"R1_demo_Diament A":true,"R1_demo_Diament B":true,"R1_demo_Złota":true};
  const makeWalks=(flat)=>[0,1,2].map(j=>({id:"rv"+j,nazwa:"Walka test "+j,data:new Date(Date.UTC(2026,11,1+j*8,12)).toISOString(),wygrana:true,wazna:j===1,gracze:values.map((v,i)=>({nazwa:czlonkowie[i].nazwa,poziom:1000+Math.round((flat?100:v)*j/2),obrazenia:(flat?100:v)*10000,bylNaWalce:i!==18||j===2,tarcze:0}))}));
  const progress=Array.from({length:43},(_,d)=>({id:"progress-"+d,nazwa:"Walka progres "+d,data:new Date(Date.UTC(2026,10,5+d,12)).toISOString(),wygrana:true,gracze:values.map((v,i)=>({nazwa:czlonkowie[i].nazwa,poziom:1000+3*d+(i===1?Math.max(0,d-28)*9:0),obrazenia:v*10000*(i===1&&d>=28?2:1),tarcze:0,bylNaWalce:true}))}));
  return {czlonkowie,talie,posiadane,walki:makeWalks(false),flat:makeWalks(true),progress};
 },[]);
 return <main style={{padding:8,background:"#0e0d11",color:"#ddd",minHeight:"100vh",maxWidth:760,margin:"auto",boxSizing:"border-box","--text":"#ddd","--accent":"#e6c27b","--muted":"#aaa","--border":"#57451c"}}>
  <header style={{borderBottom:"1px solid #725b35",padding:"8px 0",marginBottom:8}}><strong style={{color:"#e4c487",fontFamily:"Georgia,serif"}}>⚔ FAMILY — MENADŻER</strong><p style={{fontSize:12,color:"#bbb"}}>Izolowany podgląd REPORT 2.1 · wyłącznie fikcyjne dane</p></header>
  <label>Scenariusz demo <select aria-label="Scenariusz demo" value={scenario} onChange={e=>setScenario(e.target.value)}><option value="progress">Progres 42 dni</option><option value="normal">Dane testowe</option><option value="flat">Bez pochwał</option><option value="empty">Brak walk</option></select></label>
  <RaportView intelligenceEnabled intelligenceReady czlonkowie={seed.czlonkowie} talie={seed.talie} posiadane={seed.posiadane} walki={scenario==="empty"?[]:scenario==="flat"?seed.flat:scenario==="progress"?seed.progress:seed.walki}/>
 </main>;
}
