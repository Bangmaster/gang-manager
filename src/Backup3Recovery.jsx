import React,{useEffect,useRef,useState} from "react";
import {withProtectedOperation} from "./versionGuard";
import {inspectRestoreTarget,prepareRestore} from "./backup3Restore.mjs";
const MAX=23*1024*1024;
const field={boxSizing:"border-box",width:"100%",minWidth:0,minHeight:44,padding:8,borderRadius:8,border:"1px solid #9b7a39",background:"var(--card,#17171e)",color:"var(--text,#eee)",fontSize:16};
const button={...field,cursor:"pointer",color:"#f3d37a",fontWeight:700,fontSize:14};
const label={display:"grid",gap:4,fontSize:13,overflowWrap:"anywhere"};
const statuses={verified:"Odzyskiwanie potwierdzone odczytem.",unchanged:"Dane są już zgodne. Nic nie zapisano.","commit-unconfirmed":"Nie potwierdzono zapisu. Nie ponawiaj bez sprawdzenia bazy.","verification-mismatch":"Stan po zapisie jest niespójny. Nie ponawiaj automatycznie.","verification-unavailable":"Brak odczytu po zapisie. Nie ponawiaj automatycznie."};
const readFile=async f=>{if(!f||f.size>MAX)throw Error("Wybierz plik do 23 MiB.");return f.text();};
function download(text,name){const url=URL.createObjectURL(new Blob([text],{type:"application/json"}));const a=document.createElement("a");try{a.href=url;a.download=name;document.body.appendChild(a);a.click();}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}}
function Paths({title,paths}){return paths?.length?<details style={{overflowWrap:"anywhere"}}><summary>{title}: {paths.length}</summary><ul>{paths.map(p=><li key={p}>{p}</li>)}</ul></details>:null;}
// Deliberately no default live adapter. The caller must supply an already
// authorized, scoped adapter. UI visibility is not Firestore authorization.
export default function Backup3Recovery({adapter,codec}){
 const [file,setFile]=useState(null),[password,setPassword]=useState(""),[comparison,setComparison]=useState(null),[repair,setRepair]=useState(true),[selected,setSelected]=useState([]);
 const [plan,setPlan]=useState(null),[prePassword,setPrePassword]=useState(""),[preFile,setPreFile]=useState(null),[confirm,setConfirm]=useState(""),[quiet,setQuiet]=useState(false);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState(""),[finished,setFinished]=useState(false);
 const lock=useRef(false),mounted=useRef(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 const clearPlan=()=>{setPlan(null);setPrePassword("");setPreFile(null);setConfirm("");setQuiet(false);setMessage("");setFinished(false);};
 const reset=()=>{setComparison(null);setSelected([]);setPassword("");clearPlan();setError("");};
 const run=async work=>{if(lock.current||!adapter)return;lock.current=true;setBusy(true);setError("");setMessage("");const warn=e=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",warn);
 try{await withProtectedOperation(work);}catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Operacja nie powiodła się.");}finally{window.removeEventListener("beforeunload",warn);lock.current=false;if(mounted.current)setBusy(false);}};
 const compare=()=>{clearPlan();setComparison(null);setSelected([]);return run(async()=>{try{const info=await inspectRestoreTarget({adapter,codec,fileText:await readFile(file),password});if(mounted.current){setComparison(info);setRepair(info.mode!=="empty");}}finally{if(mounted.current)setPassword("");}});};
 const prepare=()=>{clearPlan();return run(async()=>{try{const p=await prepareRestore({adapter,codec,fileText:await readFile(file),password,repair,replacePaths:repair?selected:[]});if(mounted.current)setPlan(p);}finally{if(mounted.current)setPassword("");}});};
 const needPre=plan&&plan.summary.mode!=="empty"&&(plan.summary.sets+plan.summary.deletes>0);
 const savePre=()=>run(async()=>{try{const text=await plan.createPreCopy(prePassword);if(mounted.current){download(text,"FAMILY-przed-"+(plan.summary.mode==="repair"?"naprawa":"odtworzeniem")+".json");setMessage("Zlecono pobranie kopii. Wybierz zapisany plik przed wykonaniem.");}}finally{if(mounted.current)setPrePassword("");}});
 const execute=()=>run(async()=>{let preCopyText;try{if(needPre)preCopyText=await readFile(preFile);const out=await plan.execute({confirm,maintenanceConfirmed:quiet,preCopyText,preCopyPassword:prePassword});if(mounted.current){setFinished(true);setMessage(statuses[out.status]||"Nieznany wynik — sprawdź bazę.");}}catch(e){if(mounted.current)setFinished(true);throw e;}finally{if(mounted.current){setPrePassword("");setConfirm("");setQuiet(false);setPreFile(null);}}});
 if(!adapter)return null;
 return <section aria-label="Odzyskiwanie 3.0" style={{display:"grid",gap:8,padding:10,border:"1px solid #9b7a39",borderRadius:8,minWidth:0,fontSize:13,overflowWrap:"anywhere"}}>
 <h3 style={{margin:0,color:"#f3d37a"}}>Odzyskiwanie 3.0</h3>
 <p style={{margin:0}}>Najpierw porównaj kopię z bazą. Naprawa zachowuje ocalałe dokumenty, pełne odtworzenie może zastąpić lub usunąć dane. Zatrzymaj wszystkie inne zapisy.</p>
 <label style={label}>Plik do odzyskania<input style={field} type="file" accept=".json,application/json" disabled={busy} onChange={e=>{reset();setFile(e.target.files?.[0]||null);}}/></label>
 <label style={label}>Hasło odzyskiwanej kopii<input style={field} type="password" autoComplete="off" maxLength={1024} disabled={busy} value={password} onChange={e=>setPassword(e.target.value)}/></label>
 <button style={button} type="button" disabled={busy||!file||!password} onClick={compare}>Porównaj z bazą</button>
 {comparison&&<><div>Stan celu: {comparison.mode==="empty"?"pusty":comparison.mode==="partial"?"częściowy lub domyślny":"istniejący"}</div><Paths title="Brakujące" paths={comparison.missing}/><Paths title="Tylko w celu" paths={comparison.targetOnly}/>
 {comparison.mode!=="empty"&&<label style={label}><select style={field} disabled={busy} value={repair?"repair":"full"} onChange={e=>{clearPlan();setRepair(e.target.value==="repair");setSelected([]);}}><option value="repair">Naprawa bez usuwania</option>{comparison.mode==="populated"&&<option value="full">Pełne odtworzenie</option>}</select></label>}
 {repair&&comparison.different.length>0&&<fieldset style={{minWidth:0,margin:0,border:"1px solid #555",overflowWrap:"anywhere"}}><legend>Różne dokumenty — zaznacz tylko do zastąpienia</legend>{comparison.different.map(p=><label key={p} style={{display:"flex",alignItems:"center",gap:8,minHeight:44}}><input type="checkbox" disabled={busy} checked={selected.includes(p)} onChange={e=>{clearPlan();setSelected(old=>e.target.checked?[...old,p]:old.filter(x=>x!==p));}}/>{p}</label>)}</fieldset>}
 <button type="button" style={button} disabled={busy||!password} onClick={prepare}>Przygotuj podgląd naprawy</button><small>Wpisz ponownie hasło kopii, aby przygotować aktualny plan.</small></>}
 {plan&&<div aria-label="Podgląd odzyskiwania" style={{display:"grid",gap:8,minWidth:0}}><strong>Zapisy: {plan.summary.sets} · Usunięcia: {plan.summary.deletes}</strong><Paths title="Zmieniane ścieżki" paths={plan.summary.changedPaths}/><Paths title="Usuwane ścieżki" paths={plan.summary.deletedPaths}/><Paths title="Zachowane różnice" paths={plan.summary.keptDifferentPaths}/>
 {plan.summary.deletes>0&&<strong>Uwaga: pełne odtworzenie usuwa dokumenty spoza kopii.</strong>}
 {needPre&&!finished&&<><label style={label}>Hasło kopii przed operacją<input style={field} type="password" autoComplete="off" maxLength={1024} disabled={busy} value={prePassword} onChange={e=>setPrePassword(e.target.value)}/></label><button style={button} type="button" disabled={busy||prePassword.length<12} onClick={savePre}>Pobierz kopię przed operacją</button><label style={label}>Zapisana kopia przed operacją<input style={field} type="file" accept=".json,application/json" disabled={busy} onChange={e=>setPreFile(e.target.files?.[0]||null)}/></label></>}
 {!finished&&<><label style={{display:"flex",gap:8,alignItems:"center",minHeight:44}}><input type="checkbox" checked={quiet} disabled={busy} onChange={e=>setQuiet(e.target.checked)}/>Wstrzymano wszystkie inne zapisy (to nie jest blokada).</label><label style={label}>Wpisz PRZYWRÓĆ<input style={field} value={confirm} disabled={busy} onChange={e=>setConfirm(e.target.value)}/></label><button type="button" style={button} disabled={busy||!quiet||confirm!=="PRZYWRÓĆ"||(needPre&&(!preFile||!prePassword))} onClick={execute}>Wykonaj odzyskiwanie</button></>}
 </div>}
 {busy&&<p role="status">Przetwarzanie…</p>}{error&&<p role="alert" style={{color:"#ff9999"}}>{error}</p>}{message&&<p role="status">{message}</p>}
 </section>;
}
