import React,{useState,useMemo} from "react";
import {createRoot} from "react-dom/client";
import CommandCenter from "../src/CommandCenter";
import {profileWar} from "../src/playerProfile.mjs";
import {levelStatsNote,levelProvisional} from "../src/levelProgress.mjs";
const now=Date.parse("2026-12-26T14:00:00Z"),clock=()=>now;
const names=["ALFA","BRAVO","CHARLIE","BardzoDługiNickBezSpacjiDoTestuDowodzenia"];
const roster=names.map((nazwa,i)=>({id:String(i),nazwa,krag:1}));
function demoData(mode){
 const row=(i,poziom,legacy=false)=>({nazwa:names[i],poziom,poziomNiepewny:legacy?undefined:false,obrazenia:100*(i+1),tarcze:0,bylNaWalce:true});
 const battle=(id,data,gracze,wygrana,wazna=false)=>({id,data,nazwa:"Walka "+id,gracze,wygrana,wazna});
 const walki=mode==="empty"?[]:[
  battle("old","2026-12-20T22:59:00Z",[row(0,100),row(1,50)],false),
  battle("start","2026-12-20T23:00:00Z",[row(0,110),row(1,80),row(2,100)],true),
  battle("middle","2026-12-23T12:00:00Z",[row(0,115),row(1,84),row(2,100)],true),
  battle("end","2026-12-26T12:00:00Z",[row(0,120,mode==="legacy"),{...row(1,88),bylNaWalce:null},row(2,100),row(3,500)],undefined,true)
 ];
 return {czlonkowie:roster,walki,talie:[{id:"d",nazwa:"Talia demo",karty:[{nazwa:"X"},{nazwa:"Y"}]}],posiadane:{"0_d_X":true},duplikaty:{},aktywnaWymiana:{idRozpiski:"demo",wymiany:[{od:"ALFA"},{od:"BRAVO"}],potwierdzone:{ALFA:true}}};
}
function Demo(){
 const [mode,setMode]=useState("normal"),[role,setRole]=useState("admin"),[profile,setProfile]=useState(""),[route,setRoute]=useState(""),[saved,setSaved]=useState(0);
 const ready=mode!=="sync",data=useMemo(()=>demoData(mode),[mode]);
 const change=e=>{setMode(e.target.value);setProfile("");setRoute("");setSaved(0);};
 const detail=profile?profileWar(data.walki,profile,{roster,now,ready}):null;
 return <main className="demo-shell">
  <div className="demo-controls"><strong>COMMAND 2.0 · TEST OFFLINE</strong><small>Fikcyjne dane, prawdziwy widok COMMAND. Nawigacja, zapis i kartoteka są symulacją lokalną – bez Firebase.</small>
   <label>Próbka<select value={mode} onChange={change}><option value="normal">Pewne przyrosty</option><option value="legacy">Odczyt bez flagi</option><option value="empty">Brak walk</option><option value="sync">Synchronizacja</option></select></label>
   <label>Rola<select value={role} onChange={e=>{setRole(e.target.value);setRoute("");setProfile("");}}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
   <small>SHA kandydata: {__FAMILY_CANDIDATE_SHA__.slice(0,8)}</small>
  </div>
  <CommandCenter user={{rola:role,login:"Dowódca testowy"}} data={data} history={[]} statusOnline={{}} gangReady={ready} rosterReady={ready} historyReady={ready} clock={clock} onNavigate={(...args)=>{setRoute(args.join("|"));setProfile("");}} onOpenProfile={name=>{setProfile(name);setRoute("");}} onSaveCalendar={async()=>{setSaved(x=>x+1);return true;}}>
   <p>Pełny Dashboard jest dostępny w aplikacji. W izolowanym testerze sprawdzamy tylko otwieranie tej sekcji.</p>
  </CommandCenter>
  {role==="czlonek"&&<p>COMMAND niedostępny dla członka.</p>}
  {route&&<section className="demo-evidence" aria-label="Symulacja nawigacji"><strong>Przejście w aplikacji</strong><p data-testid="route">{route}</p><button onClick={()=>setRoute("")}>Zamknij podgląd przejścia</button></section>}
  {detail&&<section className="demo-evidence" aria-label="Porównanie kartoteki"><strong>{profile} – logika kartoteki (sezon)</strong><p data-testid="profile-level">{detail.progress===null?"—":(detail.progress>0?"+":"")+detail.progress+" LVL"+(levelProvisional(detail.levelStats)?"*":"")}</p><p>{levelStatsNote(detail.levelStats)}</p><button onClick={()=>setProfile("")}>Zamknij porównanie</button></section>}
  {saved>0&&<p data-testid="saved">Zapis lokalny (symulacja): {saved}</p>}
 </main>;
}
createRoot(document.getElementById("root")).render(<Demo/>);
