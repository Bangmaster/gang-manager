import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {FamilyNavigation,MotywStyle} from "../src/FamilyAppearance";
import {MOTYWY} from "../src/familyAppearance.mjs";
import {GeneratorsPanel,GeneratorToolbar} from "../src/FamilyGenerators";
import {setScenario} from "./exchange-intelligence-offline-stub.mjs";
import {GENERATORS_HOME,canUseGenerators,isGeneratorTab,generatorNavTab,generatorDestination,generatorLabel} from "../src/familyGenerators.mjs";

function Fixture(){
 const [role,setRole]=useState("admin"),[tab,setTab]=useState(GENERATORS_HOME),[type,setType]=useState("złote"),[position,setPosition]=useState("top"),[theme,setTheme]=useState("gold");
 const user={rola:role},isAdmin=canUseGenerators(user);
 const changeRole=next=>{setRole(next);setTab(canUseGenerators({rola:next})?GENERATORS_HOME:"aktywna");};
 const selectTab=id=>{if((id===GENERATORS_HOME||isGeneratorTab(id))&&!isAdmin)return;setTab(id);};
 const open=id=>{const route=generatorDestination(user,id,type);if(!route)return;setType(route.type);selectTab(route.tab);};
 const tabs=[
  ...(isAdmin?[{id:"command",label:"♛ Command"}]:[]),
  {id:"dane",label:"📋 Dane gangu"},{id:"duplikaty",label:"🔄 Duplikaty"},{id:"aktywna",label:"📋 ROZPISKA ●"},{id:"walki",label:"🎯 Walki"},
  ...(isAdmin?[{id:"testy",label:"▦ Narzędzia"},{id:"generatory",label:"⚡ Generatory"},{id:"gangi",label:"📈 Gangi"},{id:"raport",label:"📋 Raport"},{id:"edycja",label:"⚙️ Talie"},{id:"edycja_event",label:"🎉 Talie EVENT"},{id:"czlonkowie",label:"👥 Członkowie"}]:[])
 ];
 const nav=<FamilyNavigation tabs={tabs} activeTab={generatorNavTab(tab)} onSelect={selectTab} position={position} hasActiveExchange/>;
 const typeLabel=type==="złote"?"⭐ ZŁOTE":type==="diamentowe"?"💎 DIAMENTOWE":"🎉 EVENT";
 return <div className="demo-shell">
  <MotywStyle motyw={MOTYWY[theme]} rozmiar="normalny"/>
  <header className="demo-header"><h1>♛ FAMILY</h1><p>DORADCA FAMILY · dane syntetyczne</p></header>
  <div className="demo-controls">
   <label>Rola<select aria-label="Rola" value={role} onChange={e=>changeRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Gracz</option><option value="guest">Gość (test)</option></select></label>
   <label>Pasek<select aria-label="Pasek" value={position} onChange={e=>setPosition(e.target.value)}><option value="top">Na górze</option><option value="bottom">Na dole</option></select></label>
   <label>Motyw<select aria-label="Motyw" value={theme} onChange={e=>setTheme(e.target.value)}>{Object.entries(MOTYWY).map(([id,m])=><option key={id} value={id}>{m.nazwa}</option>)}</select></label>
   <button type="button" aria-label="Zmień typ wymiany" onClick={()=>setType(t=>t==="złote"?"diamentowe":t==="diamentowe"?"event":"złote")}>{typeLabel}</button>
   <label>Próbka testowa<select aria-label="Próbka testowa" defaultValue="full" onChange={e=>setScenario(e.target.value)}><option value="full">Pełne dane</option><option value="many">4 słabości</option><option value="equal">Równe wyniki</option><option value="recovery">Odzyskane zakończenie</option><option value="conflict">Duplikat i konflikt ID</option><option value="empty">Puste archiwum</option><option value="missing">Brak pomiarów</option><option value="disabled">Nieaktywne</option><option value="session">Sesja wygasła</option><option value="error">Błąd archiwum</option></select></label>
  </div>
  {position==="top"&&nav}
  <div className="demo-scroll"><main className="demo-content gang-main-content">
   {tab===GENERATORS_HOME&&isAdmin?<GeneratorsPanel user={user} onOpen={open}/>:isGeneratorTab(tab)&&isAdmin?<><GeneratorToolbar user={user} tab={tab} type={type} onBack={()=>selectTab(GENERATORS_HOME)}/><section className="demo-screen" data-testid="generator-preview"><h2>{generatorLabel(tab,type)}</h2><p>Wybrany typ: <strong data-testid="exchange-type">{type}</strong></p><p>Przykładowe wnętrze generatora. W aplikacji otwiera się dotychczasowy ekran bez zmian algorytmu.</p><button type="button" onClick={()=>selectTab("aktywna")}>Symuluj przejście do rozpiski</button></section></>:tab==="aktywna"?<section className="demo-screen" data-testid="active-exchange"><h2>📋 ROZPISKA</h2><p>Przykładowa aktywna wymiana · niezależna zakładka dla wszystkich.</p></section>:tab==="command"&&isAdmin?<section className="demo-screen"><h2>COMMAND</h2><button type="button" onClick={()=>selectTab("wynikV4")}>Generuj V4</button></section>:<section className="demo-screen"><h2>{tabs.find(t=>t.id===tab)?.label||"Podgląd"}</h2><p>Przykładowy ekran poza zakresem testera.</p></section>}
   <p className="demo-note">Dane syntetyczne. Rzeczywisty panel, nawigacja i wybór tras; pozostałe ekrany to podglądy.</p>
  </main></div>
  {position==="bottom"&&nav}
 </div>;
}
createRoot(document.getElementById("root")).render(<Fixture/>);

