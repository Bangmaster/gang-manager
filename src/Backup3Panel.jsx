import React,{useEffect,useRef,useState} from "react";
import {withProtectedOperation} from "./versionGuard";
const RecoveryPanel=React.lazy(()=>import("./Backup3Recovery"));

const MAX_BYTES=23*1024*1024;
const field={boxSizing:"border-box",width:"100%",minWidth:0,minHeight:44,padding:10,border:"1px solid var(--border,#555)",borderRadius:8,background:"var(--card,#17171e)",color:"var(--text,#eee)",fontSize:16};
const action={...field,cursor:"pointer",fontSize:14,fontWeight:700,color:"#f3d37a",borderColor:"#9b7a39"};
const textStyle={fontSize:13,lineHeight:1.55,overflowWrap:"anywhere"};
async function exportDefault(options){
  const [sdk,fb,logic,capture,data]=await Promise.all([import("firebase/firestore"),import("./firebase"),import("./backup3PanelLogic.mjs"),import("./backup3Capture.mjs"),import("./backup3Data.mjs")]);
  return logic.createBackup3File({...options,adapter:capture.createWebReadAdapter(fb.db,sdk),codec:data.firestoreCodec(sdk)});
}
async function inspectDefault(text,password){
  const [sdk,logic,data]=await Promise.all([import("firebase/firestore"),import("./backup3PanelLogic.mjs"),import("./backup3Data.mjs")]);
  return logic.inspectBackup3Text(text,password,data.firestoreCodec(sdk));
}
function downloadFile(fileText,filename){
  const url=URL.createObjectURL(new Blob([fileText],{type:"application/json"}));
  const a=document.createElement("a");
  try{a.href=url;a.download=filename;document.body.appendChild(a);a.click();}
  finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),60000);}
}
const legacyLabels={"main-v1-partial":"Starsza kopia v1 — nie obejmuje wszystkich modułów.","main-v2-partial":"Starsza kopia v2 — nie obejmuje GANGI.","gangi-v1-archive-only":"GANGI v1 — dotychczasowy import dodaje archiwa."};
export default function Backup3Panel({exportFile=exportDefault,inspectFile=inspectDefault,recoveryAdapter,recoveryCodec}){
  const [mode,setMode]=useState("export"),[password,setPassword]=useState(""),[repeat,setRepeat]=useState(""),[quiet,setQuiet]=useState(false);
  const [file,setFile]=useState(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState(""),[result,setResult]=useState(null);
  const lock=useRef(false),mounted=useRef(false),fileInput=useRef(null);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const reset=next=>{if(lock.current)return;setMode(next);setPassword("");setRepeat("");setQuiet(false);setFile(null);setResult(null);setMessage("");setError("");};
  const submit=async e=>{
    e.preventDefault();if(lock.current)return;
    setError("");setMessage("");setResult(null);
    const exporting=mode==="export";
    if(exporting&&(password.length<12||password.length>1024||password!==repeat||!quiet)){setError("Podaj dwa identyczne hasła (minimum 12 znaków) i potwierdź wstrzymanie zapisów.");return;}
    if(!exporting&&(!file||file.size>MAX_BYTES)){setError("Wybierz plik JSON o rozmiarze do 23 MiB.");return;}
    lock.current=true;setBusy(true);
    const warn=event=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",warn);
    try{
      await withProtectedOperation(async()=>{
        if(exporting){
          const out=await exportFile({password,repeat,quiet});
          if(!mounted.current)return;
          downloadFile(out.fileText,out.filename);
          setResult(out.summary);
          setMessage("Kopia zaszyfrowana i zweryfikowana. Zlecono pobranie — sprawdź plik w Pobranych i skopiuj go poza Firebase.");
        }else{
          const info=await inspectFile(await file.text(),password);
          if(!mounted.current)return;
          setResult(info);setMessage(info.kind==="v3"?"Integralność pliku potwierdzona. Nie zapisano żadnych danych w bazie.":"Rozpoznano starszy format; to nie jest potwierdzenie kompletności kopii.");
        }
      });
    }catch{
      if(mounted.current)setError(exporting?"Nie utworzono kopii. Sprawdź połączenie, spójność i rozmiar danych lub spróbuj po zakończeniu zapisów.":"Nie można zweryfikować kopii. Sprawdź hasło, format i integralność pliku.");
    }finally{
      window.removeEventListener("beforeunload",warn);lock.current=false;
      if(mounted.current){setBusy(false);setPassword("");setRepeat("");setQuiet(false);setFile(null);if(fileInput.current)fileInput.current.value="";}
    }
  };
  return <section aria-label="FAMILY BACKUP 3.0" style={{padding:12,border:"1px solid #9b7a39",borderRadius:10,marginBottom:14,background:"rgba(170,125,30,0.07)",minWidth:0}}>
    <h3 style={{color:"#f3d37a",margin:"0 0 8px",fontSize:16}}>🛡 FAMILY BACKUP 3.0</h3>
    <p style={textStyle}>Jedna zaszyfrowana kopia danych biznesowych, GANGI i zapisanych snapshotów. Nie obejmuje PIN-ów, tokenów, logów urządzeń i kolejki powiadomień. Hasło przechowuj osobno; bez niego kopii nie odzyskasz.</p>
    <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:6,marginBottom:10}}>
      <button type="button" style={action} aria-pressed={mode==="export"} disabled={busy} onClick={()=>reset("export")}>Utwórz kopię</button>
      <button type="button" style={action} aria-pressed={mode==="inspect"} disabled={busy} onClick={()=>reset("inspect")}>Sprawdź plik</button>
    </div>
    <form onSubmit={submit} style={{display:"grid",gap:8,minWidth:0}}>
      {mode==="inspect"&&<label style={textStyle}>Plik backupu<input ref={fileInput} style={field} type="file" accept=".json,application/json" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]||null);setResult(null);setError("");setMessage("");}}/></label>}
      <label style={textStyle}>Hasło kopii<input style={field} type="password" autoComplete={mode==="export"?"new-password":"off"} maxLength={1024} value={password} disabled={busy} onChange={e=>setPassword(e.target.value)}/></label>
      {mode==="export"?<>
        <label style={textStyle}>Powtórz hasło<input style={field} type="password" autoComplete="new-password" maxLength={1024} value={repeat} disabled={busy} onChange={e=>setRepeat(e.target.value)}/></label>
        <label style={{...textStyle,display:"flex",alignItems:"center",gap:8,minHeight:44}}><input type="checkbox" checked={quiet} disabled={busy} onChange={e=>setQuiet(e.target.checked)}/>Wstrzymano zapisy na innych urządzeniach (nie jest to automatyczna blokada).</label>
      </>:<span style={textStyle}>Starszy plik JSON nie wymaga hasła. Sprawdzenie nie przywraca danych.</span>}
      <button type="submit" style={action} disabled={busy}>{busy?"⏳ Przetwarzanie…":mode==="export"?"Pobierz zaszyfrowaną kopię 3.0":"Zweryfikuj plik kopii"}</button>
    </form>
    {error&&<p role="alert" style={{...textStyle,color:"#ff9999"}}>{error}</p>}
    {message&&<p role="status" style={{...textStyle,color:"#b9e8c1"}}>{message}</p>}
    {result?.kind==="v3"&&<div aria-label="Zawartość kopii" style={{...textStyle,borderTop:"1px solid var(--border,#555)",paddingTop:8}}>
      <strong>Data kopii: {new Date(result.createdAt).toLocaleString("pl-PL")}</strong>
      <div>Dokumenty: {result.present} · Nieobecne opcjonalne: {result.missing}</div>
      <div>Aktywny sezon GANGI: {result.activeSeason}</div>
      <div>Archiwa GANGI: {result.archivedSeasons} · Snapshoty: {result.historySnapshots}</div>
      <div>Nieindeksowane sezony: {result.unindexedSeasons} · Niepowiązane części snapshotów: {result.unlinkedSnapshotParts}</div>
      <div>Kontrola dotyczy znanych ścieżek, nie całej infrastruktury Firebase.</div>
    </div>}
    {result&&result.kind!=="v3"&&<p style={textStyle}>{legacyLabels[result.kind]}</p>}
    {recoveryAdapter?<React.Suspense fallback={<p>Ładowanie odzyskiwania…</p>}><RecoveryPanel adapter={recoveryAdapter} codec={recoveryCodec}/></React.Suspense>:<p style={{...textStyle,color:"var(--muted,#aaa)"}}>Przywracanie 3.0 wymaga zatwierdzonej ścieżki odzyskiwania. Dotychczasowe importy i auto-backupy pozostają poniżej.</p>}
  </section>;
}
