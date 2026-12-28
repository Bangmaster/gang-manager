// Synthetic, backend-free shell around the real screens. Invented players only.
import React,{useMemo,useState} from "react";
import ReactDOM from "react-dom/client";
import {DaneView,FamilySessionActions} from "../src/App";
import CommandCenter from "../src/CommandCenter";
import WalkiView from "../src/WalkiView";
import FamilyAchievements from "../src/FamilyAchievements";
import FamilyHeader from "../src/FamilyHeader";
import {ToolsPanel} from "../src/FamilyTools";
import {GeneratorsPanel} from "../src/FamilyGenerators";
import {FamilyNavigation,MotywStyle,WygladView,useWyglad,useAppearanceNavigation} from "../src/FamilyAppearance";
import {MOTYWY} from "../src/familyAppearance.mjs";
const SHA=__CANDIDATE_SHA__,DAY=86400000,now=Date.now();
const NAMES=["Kruk","Iskra","Baron","Szeryf","Luna","Grom","Wolf","Tajga","Nowy","Bardzo Długi Nick Gracza"];
const czlonkowie=NAMES.map((nazwa,i)=>({id:i+1,nazwa,krag:1+i%3}));
const talie=[1,2,3].map(n=>({id:"t"+n,numer:n,nazwa:"Talia "+n,nagroda_amunicja:500,karty:Array.from({length:9},(_,k)=>({nazwa:k===3?"Bardzo długa karta":"Karta "+(k+1),typ:k%2?"diamentowa":"złota"}))}));
const start=(mod)=>Object.fromEntries(czlonkowie.flatMap((m,i)=>talie.flatMap(t=>t.karty.map((k,n)=>[m.id+"_"+t.id+"_"+k.nazwa,mod(i,n)])).filter(([,v])=>v)));
const walki=Array.from({length:10},(_,n)=>({id:"w"+n,nazwa:"Walka demo "+(n+1),data:new Date(now-(10-n)*DAY).toISOString(),wygrana:"PPPWWWPWWP"[n]==="W",wazna:false,
 gracze:NAMES.map((nazwa,i)=>({nazwa,obrazenia:(1500-i*120)*1000,tarcze:0,poziom:300+n*(40-i*3),poziomAkt:300+n*(40-i*3),poziomNiepewny:false,bylNaWalce:true}))}));
const MODES=[["złote","gold","⭐ ZŁOTE"],["diamentowe","diamond","💎 DIAMENTOWE"],["event","event","🎉 EVENT"]];
function Tester(){
 const [wyglad,setWyglad,motyw,ok]=useWyglad(),[role,setRole]=useState("admin"),[tab,setTab]=useState("command"),[mode,setMode]=useState(0),[note,setNote]=useState(""),[tool,setTool]=useState("menu");
 const [posiadane,setPos]=useState(()=>start((i,n)=>n<8-i%5)),[duplikaty,setDup]=useState(()=>start((i,n)=>n<3-i%4));
 const admin=role!=="czlonek",{appearanceScrollRef,handleAppearanceScroll,navHidden}=useAppearanceNavigation(wyglad,tab);
 const data=useMemo(()=>({czlonkowie,talie,posiadane,duplikaty,walki,warStrategyV1:{version:1,epoch:"demo",changes:[{mode:"LVL",at:now-11*DAY}],region:"asia"},
  aktywnaWymiana:{idRozpiski:"demo",data:new Date(now-3600000).toISOString(),wymiany:NAMES.slice(0,6).map(od=>({od})),potwierdzone:{Kruk:true,Iskra:true,Baron:true}}}),[posiadane,duplikaty]);
 const tabs=[...(admin?[["command","♛ Command"]]:[]),["dane","📋 Dane gangu"],["osiagniecia","🏆 Osiągnięcia"],["walki","🎯 Walki"],...(admin?[["testy","▦ Narzędzia"],["generatory","⚡ Generatory"]]:[]),["wyglad","⚙ Wygląd"]].map(([id,label])=>({id,label}));
 const open=id=>{setTab(id);setNote("");setTool("menu");};
 const nav=p=><FamilyNavigation tabs={tabs} activeTab={tab} onSelect={open} position={p} hidden={navHidden} hasActiveExchange/>;
 const user={rola:role,login:"Kruk"},next=()=>{const ids=Object.keys(MOTYWY);setWyglad({motyw:ids[(ids.indexOf(wyglad.motyw)+1)%ids.length]});};
 return <div style={{height:"100dvh",display:"flex",flexDirection:"column",background:"var(--bg)",color:"var(--text)",overflow:"hidden"}}>
  <MotywStyle motyw={motyw} rozmiar={wyglad.rozmiar}/>
  <div className="tester-bar"><button type="button" onClick={next}>Motyw: {motyw.nazwa} ›</button><select aria-label="Rola" value={role} onChange={e=>{setRole(e.target.value);open(e.target.value==="czlonek"?"dane":"command");}}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select><span>{SHA.slice(0,7)}</span></div>
  <div ref={appearanceScrollRef} onScroll={handleAppearanceScroll} className="family-scroll" style={{flex:1,overflowY:"auto",overflowX:"hidden",minHeight:0}}>
   <div className="family-backdrop" style={{position:"fixed",inset:0,background:"var(--bg)",zIndex:0,pointerEvents:"none"}}/>
   <div style={{position:"relative",zIndex:1,isolation:"isolate"}}>
    <div className={wyglad.uklad==="top"?"family-top-stack":"family-header-stack"}>
     <FamilyHeader compact={tab==="testy"&&admin} metadata={<div className="gm-header-meta"><span className="gm-user-badge"><strong>Kruk</strong> <span>({role})</span></span><span className="gm-online-badge"><span style={{width:7,height:7,borderRadius:"50%",background:"#0c6",display:"inline-block"}}/><span style={{color:"#0c6",fontWeight:"bold"}}>4</span><span style={{color:"#a1dbc0"}}>online</span></span></div>} actions={<>
      <button onClick={()=>setMode((mode+1)%3)} className={"gm-action gm-action-exchange gm-exchange-"+MODES[mode][1]}>{MODES[mode][2]}</button>
      <button onClick={()=>open("wyglad")} className="gm-action gm-action-settings" aria-label="Ustawienia wyglądu" aria-pressed={tab==="wyglad"}>⚙︎</button>
      <FamilySessionActions isAdmin={admin} onBackup={()=>setNote("W aplikacji otworzy się Backup")} onLogout={()=>setNote("W aplikacji nastąpi wylogowanie")}/></>}/>
     {wyglad.uklad==="top"&&nav("top")}
    </div>
    {note&&<p role="status" className="tester-note">{note}</p>}
    <main className="gang-main-content" style={{padding:tab==="dane"?8:14,maxWidth:tab==="dane"?1600:900,margin:"0 auto"}}>
     {tab==="command"&&<CommandCenter user={user} data={data} history={[]} statusOnline={{}} gangReady historyReady onNavigate={(...r)=>setNote("W aplikacji otworzy się: "+r.filter(Boolean).join(" → "))} onOpenProfile={n=>setNote("Kartoteka: "+n)} onSaveStrategy={async()=>true}/>}
     {tab==="dane"&&<DaneView talie={talie} czlonkowie={czlonkowie} czlonkowieOryg={czlonkowie} typWymiany={MODES[mode][0]==="event"?"złote":MODES[mode][0]} posiadane={posiadane} duplikaty={duplikaty} zalogowany={user} zapiszKarte={(typ,key,val)=>(typ==="posiadane"?setPos:setDup)(old=>{const n={...old};if(val)n[key]=val;else delete n[key];return n;})}/>}
     {tab==="osiagniecia"&&<FamilyAchievements data={{walki,archive:[],roster:czlonkowie,talie,posiadane,ready:true}} user={user} resolveFamilyIdentity={()=>null} onOpenProfile={()=>setNote("Otworzy się kartoteka")}/>}
     {tab==="walki"&&<WalkiView czlonkowie={czlonkowie} walki={walki} isAdmin={false}/>}
     {tab==="testy"&&<ToolsPanel user={user} mode={tool} onMode={setTool}>{tool!=="menu"&&<p>Treść narzędzia nie jest częścią testera.</p>}</ToolsPanel>}
     {tab==="generatory"&&<GeneratorsPanel user={user} onOpen={()=>setNote("W aplikacji otworzy się generator")}/>}
     {tab==="wyglad"&&<WygladView wyglad={wyglad} setWyglad={setWyglad} storageOk={ok}/>}
    </main>
   </div>
  </div>
  {wyglad.uklad==="bottom"&&nav("bottom")}
 </div>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Tester/>);
