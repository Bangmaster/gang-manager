// Synthetic, backend-free shell around the real COMMAND screen. Invented players only.
import React,{useMemo,useState} from "react";
import ReactDOM from "react-dom/client";
import CommandCenter from "../src/CommandCenter";
import {FamilyNavigation,MotywStyle} from "../src/FamilyAppearance";
import {MOTYWY,ROZMIARY} from "../src/familyAppearance.mjs";
import {planWarStrategyChange} from "../src/warStrategy.mjs";
const SHA=__CANDIDATE_SHA__,DAY=86400000,now=Date.now();
const NAMES=["Kruk","Iskra","Baron","Szeryf","Luna","Grom","Wolf","Tajga","Nowy","Bardzo Długi Nick Gracza"];
const czlonkowie=NAMES.map((nazwa,i)=>({id:"m"+i,nazwa,krag:1}));
const talie=[{id:"t",numer:1,nazwa:"Talia demo",karty:Array.from({length:6},(_,k)=>({nazwa:"Karta "+(k+1),typ:"złota"}))}];
const posiadane=Object.fromEntries(czlonkowie.flatMap((m,i)=>talie[0].karty.map((k,n)=>[m.id+"_t_"+k.nazwa,n<6-i%4])));
const walki=Array.from({length:10},(_,n)=>({id:"w"+n,nazwa:"Walka demo "+(n+1),data:new Date(now-(10-n)*DAY).toISOString(),wygrana:"PPPWWWPWWP"[n]==="W",wazna:false,
 gracze:NAMES.map((nazwa,i)=>({nazwa,obrazenia:(1500-i*120)*1000,tarcze:0,poziom:300+n*(40-i*3),poziomNiepewny:false,bylNaWalce:true}))}));
const empty={czlonkowie,talie,posiadane:{},duplikaty:{},walki:[],aktywnaWymiana:null,warStrategyV1:null};
const full={...empty,posiadane,walki,warStrategyV1:{version:1,epoch:"demo",changes:[{mode:"LVL",at:now-11*DAY}],region:"asia"}};
const TABS=[["command","♛ Command"],["dane","📋 Dane gangu"],["osiagniecia","🏆 Osiągnięcia"],["duplikaty","🔄 Duplikaty"],["aktywna","📋 ROZPISKA"],["walki","🎯 Walki"],["testy","▦ Narzędzia"]].map(([id,label])=>({id,label}));
function Tester(){
 const [theme,setTheme]=useState("gold"),[position,setPosition]=useState("bottom"),[size,setSize]=useState("normalny"),[kind,setKind]=useState("full"),[role,setRole]=useState("admin"),[note,setNote]=useState(""),[tab,setTab]=useState("command"),[saved,setSaved]=useState(null);
 const data=useMemo(()=>{
  const base=kind==="empty"||kind==="wait"?empty:full;
  return {...base,...(kind==="active"?{aktywnaWymiana:{idRozpiski:"demo",data:new Date(now-3600000).toISOString(),wymiany:NAMES.slice(0,6).map(od=>({od})),potwierdzone:{Kruk:true,Iskra:true,Baron:true}}}:{}),...(saved?{warStrategyV1:saved}:{})};
 },[kind,saved]);
 const save=async request=>{setSaved(planWarStrategyChange({...request,main:data,expected:data.warStrategyV1??null,role,now:Date.now(),newEpoch:"demo-2"}).next);return true;};
 const go=(...route)=>setNote("W aplikacji otworzy się: "+route.filter(Boolean).join(" → "));
 const nav=<FamilyNavigation tabs={TABS} activeTab={tab} onSelect={id=>{setTab(id);setNote("");}} position={position} hasActiveExchange={kind==="active"}/>;
 const ready=kind!=="wait",field=(label,value,set,options)=><label>{label}<select aria-label={label} value={value} onChange={e=>set(e.target.value)}>{options.map(([id,text])=><option key={id} value={id}>{text}</option>)}</select></label>;
 return <div style={{height:"100dvh",display:"flex",flexDirection:"column",background:"var(--bg)",color:"var(--text)"}}>
  <MotywStyle motyw={MOTYWY[theme]} rozmiar={size}/>
  <details className="tester-bar" open><summary>Tester · dane wymyślone · {SHA.slice(0,7)}</summary><div className="tester-grid">
   {field("Motyw",theme,setTheme,Object.entries(MOTYWY).map(([id,m])=>[id,m.nazwa]))}
   {field("Pasek",position,setPosition,[["bottom","Na dole"],["top","Na górze"]])}
   {field("Dane",kind,v=>{setKind(v);setSaved(null);},[["full","Zwykły dzień"],["active","Aktywna rozpiska"],["empty","Początek sezonu"],["wait","Ładowanie danych"]])}
   {field("Rozmiar tekstu",size,setSize,Object.keys(ROZMIARY).map(x=>[x,x]))}
   {field("Rola",role,setRole,[["admin","Admin"],["zastepca","Zastępca"]])}</div></details>
  {note&&<p role="status" className="tester-note">{note}</p>}
  {position==="top"&&nav}
  <div style={{flex:1,overflowY:"auto",overflowX:"hidden",minHeight:0}}>
   <main className="gang-main-content" style={{padding:14,maxWidth:900,margin:"0 auto"}}>
    {tab==="command"?<CommandCenter key={kind+role} user={{rola:role,login:"Demo"}} data={data} history={[]} statusOnline={{}} gangReady={ready} historyReady={ready} onNavigate={go} onOpenProfile={name=>setNote("W aplikacji otworzy się kartoteka: "+name)} onSaveStrategy={save}/>:<p>Ta zakładka nie jest częścią testera. Wróć do Command.</p>}
   </main>
  </div>
  {position==="bottom"&&nav}
 </div>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Tester/>);
