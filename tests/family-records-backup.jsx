// Owner-only, offline acceptance on a real backup. The file is read in memory; nothing is sent or stored.
import React,{useMemo,useState} from "react";
import ReactDOM from "react-dom/client";
import FamilyAchievements from "../src/FamilyAchievements";
import {MotywStyle} from "../src/FamilyAppearance";
import {MOTYWY} from "../src/familyAppearance.mjs";
import BossAssistant from "../src/BossAssistant";
import {LeadershipProfile} from "../src/LeadershipView";
import "../src/commandCenter.css";
import {buildBossAssistant} from "../src/bossAssistant.mjs";
import {buildCommandCenter} from "../src/commandCenter.mjs";
import {analyse,parseBackup} from "./family-records-backup.mjs";
const SHA=__CANDIDATE_SHA__;
const box={border:"1px solid #574726",borderRadius:14,background:"#17140f",padding:14,margin:"12px 0"};
const btn={minHeight:48,width:"100%",borderRadius:12,border:0,background:"#d9a514",color:"#000",fontWeight:"bold",fontSize:14,padding:"6px 4px"};
function Command({data}){
 const now=useMemo(()=>Date.now(),[]),[name,setName]=useState("");
 const boss=useMemo(()=>buildBossAssistant({walki:data.walki,roster:data.roster,ready:true,now}),[data,now]);
 const alert=useMemo(()=>buildCommandCenter({data:{walki:data.walki,czlonkowie:data.roster,talie:data.talie,posiadane:data.posiadane},gangReady:true,now}).alerts.find(a=>a.id==="leadership-awards"),[data,now]);
 const member=data.roster.find(m=>m.nazwa===name);
 return <div className="cc-shell" style={{marginTop:12}}>{alert&&<div style={box}><b>{alert.title}</b><p style={{margin:"6px 0 0"}}>{alert.detail}</p></div>}
  <BossAssistant report={boss} onOpenProfile={setName}/>{member&&<div style={{marginTop:12}}><h3>{member.nazwa}</h3><LeadershipProfile key={name} data={data} member={member} analysisVisible/></div>}</div>;
}
function App(){
 const [data,setData]=useState(null),[error,setError]=useState(""),[note,setNote]=useState(""),[tab,setTab]=useState("progi");
 const result=useMemo(()=>{if(!data)return null;try{return analyse(data);}catch(e){return {error:"Nie udało się policzyć: "+e.message};}},[data]);
 const load=async e=>{const f=e.target.files?.[0];setError("");setNote("");setData(null);if(!f)return;
  try{if(f.size>40e6)throw Error("Plik jest większy niż 40 MB.");const text=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(Error("Nie można odczytać pliku."));r.readAsText(f);});setData(parseBackup(text));}catch(x){setError(x.message);}};
 const copy=async()=>{const t=document.getElementById("summary");let ok=false;try{await navigator.clipboard.writeText(t.value);ok=true;}catch{t.focus();t.select();try{ok=document.execCommand("copy");}catch{ok=false;}}setNote(ok?"Skopiowane. Wklej na czat.":"Zaznacz tekst palcem i skopiuj.");};
 return <div style={{minHeight:"100dvh",background:"var(--bg)",color:"var(--text)"}}><MotywStyle motyw={MOTYWY.gold} rozmiar="normalny"/>
  <main className="gang-main-content" style={{padding:14,maxWidth:680,margin:"0 auto",lineHeight:1.45}}>
   <h1 style={{fontSize:24,margin:0}}>Rekordy i progi z backupu</h1><small>Kandydat {SHA.slice(0,7)}</small>
   <div style={box}><p style={{marginTop:0}}>Plik zostaje w Twoim telefonie. Strona ma zablokowany internet i niczego nie zapisuje.</p>
    <label>Wybierz backup FAMILY (plik .json)<input aria-label="Backup FAMILY" type="file" accept=".json,application/json" onChange={load} style={{display:"block",width:"100%",minHeight:48,marginTop:8}}/></label>
    {error&&<p role="alert" style={{color:"#ff9d8a"}}>{error}</p>}{result?.error&&<p role="alert" style={{color:"#ff9d8a"}}>{result.error}</p>}</div>
   {result&&!result.error&&<>
    <div style={{display:"grid",gridTemplateColumns:"repeat(3,minmax(0,1fr))",gap:8}}>{[["progi","Progi odznak"],["rekordy","Moje Rekordy"],["command","COMMAND"]].map(([id,l])=><button key={id} type="button" aria-pressed={tab===id} onClick={()=>setTab(id)} style={{...btn,...(tab===id?{}:{background:"#17140f",color:"inherit",border:"1px solid #574726"})}}>{l}</button>)}</div>
    {tab==="command"?<Command data={data}/>:tab==="rekordy"?<div style={{marginTop:12}}><FamilyAchievements data={data} user={{login:"",rola:"admin"}}/></div>:<>
     <div style={box}><b>Kontrola liczb</b><p style={{margin:"6px 0 0"}}>{result.check.ok?"✅ Sumy DMG w Rekordach i Tygodniku zgadzają się z zapisami walk.":"⚠️ Sumy DMG w Rekordach lub Tygodniku różnią się od zapisów walk."}</p>
      <p style={{margin:"6px 0 0"}}>Bieżący sezon: gracze w rankingu DMG dawniej {result.check.oldPlayers}, teraz {result.check.newPlayers}.</p></div>
     <p>Zdobyte odznaki: ilu graczy ma dany próg w bieżącym sezonie.</p>
     {result.families.map(f=><section key={f.id} style={box} aria-label={f.title}><b>{f.title}</b><br/><small>{f.rule}</small>
      <table style={{width:"100%",marginTop:8,borderCollapse:"collapse",tableLayout:"fixed",fontSize:14}}><thead><tr><th style={{textAlign:"left"}}>Próg</th><th>Było</th><th>Nowy</th></tr></thead><tbody>{["Brąz","Srebro","Złoto","Legenda"].map((l,i)=><tr key={l} style={{borderTop:"1px solid #574726"}}><td>{l}</td><td style={{textAlign:"center"}}>{f.old?f.show(f.old[i]):"—"}<br/><small>{f.old?f.oldCount[i]+" os.":"nowa zasada"}</small></td><td style={{textAlign:"center",color:"#ffd700"}}>{f.show(f.next[i])}<br/><small>{f.nextCount[i]} os.</small></td></tr>)}</tbody></table></section>)}
     <div style={box}><b>Podsumowanie do wklejenia</b><p>Same liczby, bez nicków i nazw gangów.</p><textarea id="summary" aria-label="Podsumowanie" readOnly value={result.summary} style={{width:"100%",height:180,boxSizing:"border-box",background:"#0a0a12",color:"inherit",fontSize:13}}/>
      <button type="button" style={btn} onClick={copy}>Kopiuj podsumowanie</button><p role="status">{note}</p></div></>}
   </>}
  </main></div>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<App/>);
