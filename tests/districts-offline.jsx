// Synthetic, backend-free shell around the real screens. Invented players only.
import React,{useMemo,useState} from "react";
import ReactDOM from "react-dom/client";
import {DaneView,FamilySessionActions,AktywnaWymiana,EdycjaTalii,EdycjaTaliiEvent,EdycjaCzlonkow,TestyView} from "../src/App";
import GangiDualView from "../src/GangiDualView";
import RaportView from "../src/RaportView";
import CommandCenter from "../src/CommandCenter";
import WalkiView from "../src/WalkiView";
import FamilyAchievements from "../src/FamilyAchievements";
import FamilyHeader from "../src/FamilyHeader";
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
const snap=(d,rows)=>({data:new Date(now-d*DAY).toISOString().slice(0,10),ts:now-d*DAY,moc:rows.reduce((x,y)=>x+y,0),mocZLvl:rows.reduce((x,y)=>x+y,0),liczba:rows.length,gracze:rows.map((l,i)=>({m:i+1,n:NAMES[i],l}))});
const gangi=Object.fromEntries(["FAMILY","Czarne Wilki","Nocna Zmiana","Bardzo Długa Nazwa Rywala"].map((nazwa,g)=>["g"+g,{id:"g"+g,nazwa,nasz:g===0,snapshoty:[21,14,7,1].map((d,k)=>snap(d,[4200,3900,3100,2800].map(v=>Math.round(v*(1-g*.06)*(1+k*(.03+g*.004))))))}]));
const live={seasons:cb=>{cb({aktywny:"demo",historia:[]});return ()=>{};},season:(id,a,cb)=>{cb(gangi);return ()=>{};}};
const round={idRozpiski:"demo-r",wersjaRozpiski:0,typWymiany:"złote",data:new Date(now-3600000).toISOString(),potwierdzone:{Kruk:true},
 wymiany:[["Kruk","Nowy",1],["Iskra","Tajga",3],["Baron","Wolf",5],["Szeryf","Bardzo Długi Nick Gracza",7]].map(([od,do_,k],i)=>({od,do:do_,talia:"Talia "+(i%3+1),karta:"Karta "+k}))};
const MODES=[["złote","gold","⭐ ZŁOTE"],["diamentowe","diamond","💎 DIAMENTOWE"],["event","event","🎉 EVENT"]];
function Tester(){
 const [wyglad,setWyglad,motyw,ok]=useWyglad(),[role,setRole]=useState("admin"),[tab,setTab]=useState("command"),[mode,setMode]=useState(0),[note,setNote]=useState(""),[tool,setTool]=useState("menu");
 const [posiadane,setPos]=useState(()=>start((i,n)=>n<8-i%5)),[duplikaty,setDup]=useState(()=>start((i,n)=>n<3-i%4));
 const [plan,setPlan]=useState(round),[decks,setDecks]=useState(talie),[people,setPeople]=useState(czlonkowie);
 const admin=role!=="czlonek",{appearanceScrollRef,handleAppearanceScroll,navHidden}=useAppearanceNavigation(wyglad,tab);
 const data=useMemo(()=>({czlonkowie,talie,posiadane,duplikaty,walki,warStrategyV1:{version:1,epoch:"demo",changes:[{mode:"LVL",at:now-11*DAY}],region:"asia"},
  aktywnaWymiana:{idRozpiski:"demo",data:new Date(now-3600000).toISOString(),wymiany:NAMES.slice(0,6).map(od=>({od})),potwierdzone:{Kruk:true,Iskra:true,Baron:true}}}),[posiadane,duplikaty]);
 const tabs=[...(admin?[["command","♛ Command"]]:[]),["dane","📋 Dane gangu"],["osiagniecia","🏆 Osiągnięcia"],["aktywna","📋 ROZPISKA"],["walki","🎯 Walki"],...(admin?[["testy","▦ Narzędzia"],["generatory","⚡ Generatory"],["gangi","📈 Gangi"],["raport","📋 Raport"],["edycja","⚙️ Talie"],["edycja_event","🎉 Talie EVENT"],["czlonkowie","👥 Członkowie"]]:[]),["wyglad","⚙ Wygląd"]].map(([id,label])=>({id,label}));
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
     {tab==="testy"&&<TestyView tryb={tool} setTryb={setTool} dane={data} talie={talie} czlonkowie={czlonkowie} posiadane={posiadane} duplikaty={duplikaty} isAdmin zalogowany={user} walki={walki} historiaWymian={[]} statusOnline={{}}/>}
     {tab==="aktywna"&&<AktywnaWymiana aktywnaWymiana={plan} zalogowany={user} czlonkowie={czlonkowie} talie={talie} posiadane={posiadane} duplikaty={duplikaty} typWymiany="złote" collectionReady isAdmin={admin} loadHistory={async()=>[]} zapiszAktywna={async()=>true} zapiszKarte={async()=>true} zapiszWymianyAkt={async()=>true} zapiszPotwierdzenie={async(n,v)=>{setPlan(p=>({...p,potwierdzone:{...p.potwierdzone,[n]:v}}));return true;}}/>}
     {tab==="gangi"&&<GangiDualView isAdmin={false} subscriptions={live} classicSubscriptions={live}/>}
     {tab==="raport"&&<RaportView czlonkowie={czlonkowie} walki={walki} talie={talie} posiadane={posiadane} duplikaty={duplikaty} levelReady/>}
     {tab==="edycja"&&<EdycjaTalii talie={decks} zapisz={setDecks} importer={async()=>null} analizator={async()=>({sukces:false})}/>}
     {tab==="edycja_event"&&<EdycjaTaliiEvent talieEvent={decks} eventEpoch="demo" zapisz={async()=>true} importer={async()=>null} resetEvent={async()=>"demo"} analizator={async()=>({sukces:false})}/>}
     {tab==="czlonkowie"&&<EdycjaCzlonkow czlonkowie={people} zapisz={setPeople}/>}
     {tab==="generatory"&&<GeneratorsPanel user={user} onOpen={()=>setNote("W aplikacji otworzy się generator")}/>}
     {tab==="wyglad"&&<WygladView wyglad={wyglad} setWyglad={setWyglad} storageOk={ok}/>}
    </main>
   </div>
  </div>
  {wyglad.uklad==="bottom"&&nav("bottom")}
 </div>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Tester/>);
