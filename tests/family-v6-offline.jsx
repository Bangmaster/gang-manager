import React,{useState} from "react";
import ReactDOM from "react-dom/client";
import {IntelligenceEntry,IntelligenceDialog,DossierDetails} from "../src/FamilyIntelligence";
import {ResearchLab} from "../src/ResearchLab";
import {canResearch,ownDossier} from "../src/familyV6.mjs";
const roster=[{id:"fixture-vanguard",nazwa:"Vanguard 07"}];
const sha=__FAMILY_V6_TESTER_SHA__;
function Tester(){
 const [role,setRole]=useState("czlonek"),[page,setPage]=useState(null),[profile,setProfile]=useState(false),[research,setResearch]=useState(false);
 const user={rola:role,login:"Vanguard 07"},own=ownDossier(roster,user,true);
 const closeProfile=()=>{setProfile(false);setPage(null);};
 const damage=()=>{setProfile(false);setPage("damage");};
 return <main className="f6 demo-shell"><header className="demo-header"><b>♛ FAMILY V6 · TESTER OFFLINE</b><small>SHA {sha.slice(0,12)} · dane syntetyczne</small></header>
 <p className="f6-note">Tester rzeczywistych komponentów V6, nie pełna aplikacja. Bez Firebase. Profil ma syntetyczne dane demonstracyjne, a próby zapisują się lokalnie w przeglądarce.</p>
 <label className="f6-field">Rola demonstracyjna<select value={role} onChange={e=>{setRole(e.target.value);setPage(null);setProfile(false);setResearch(false);}}><option value="czlonek">Członek</option><option value="zastepca">Zastępca</option><option value="admin">Administrator</option></select></label>
 {!profile&&!research&&<IntelligenceEntry onOpen={()=>setPage("home")}/>}
 {profile&&<div className="f6-card"><div className="f6-hero f6-hero-small"><small>MÓJ PROFIL · DANE DEMO</small><h2>Vanguard 07</h2><p>Poziom 640 · kolekcja 92/135</p></div><DossierDetails privateVisible onOpenDamage={damage}/><button type="button" className="f6-primary" onClick={closeProfile}>Wróć do testera</button></div>}
 {canResearch(user)&&!research&&!profile&&<button type="button" className="f6-primary" onClick={()=>setResearch(true)}>Laboratorium badań</button>}
 {canResearch(user)&&research&&<><button type="button" onClick={()=>setResearch(false)}>‹ Powrót do testera</button><ResearchLab user={user}/></>}
 {page&&<IntelligenceDialog page={page} onPage={setPage} onClose={()=>setPage(null)} ownAvailable={!!own} onOpenOwn={()=>{setPage(null);setProfile(true);}}/>}
 </main>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Tester/>);
