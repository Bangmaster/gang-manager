// Isolated Preview: no App, Firebase, API, persistent state or deletion.
import React,{useState,useMemo} from 'react';
import ReactDOM from 'react-dom/client';
import {buildSeasonExport,verifySeasonExport,WARN_BYTES,STOP_BYTES} from './seasonRecorderSafety.mjs';
import {demoDay,demoInventory,payloadBytes,scenarios,demoUsage,MAX_PREVIEW_FILE_BYTES} from './seasonRecorderPreview.mjs';
import './SeasonRecorderPreview.css';
import RewardEnginePreview from './RewardEnginePreview';
import SeasonRecorderLifecyclePreview from './SeasonRecorderLifecyclePreview';
import SeasonRecorderLocalSafePreview from './SeasonRecorderLocalSafePreview';
import './RewardEnginePreview.css';
const mib=n=>(n/1048576).toFixed(2)+' MiB';
const ki=n=>(n/1024).toFixed(2)+' KiB';
function Panel(){
 const [mode,setMode]=useState('normal'),[busy,setBusy]=useState(false),[result,setResult]=useState(null);
 const sample=useMemo(()=>demoDay(),[]);
 const inventory=useMemo(()=>mode==='archive'?demoInventory():null,[mode]);
 const dayBytes=payloadBytes(sample),used=demoUsage(mode,dayBytes,inventory),archive=mode==='archive';
 const count=archive?inventory.records.length:['warning','limit'].includes(mode)?null:45;
 const change=e=>{setResult(null);setMode(e.target.value);};
 function download(){
  setResult(null);
  if(!archive||busy)return;
  try{
   const json=JSON.stringify(buildSeasonExport(inventory));
   const url=URL.createObjectURL(new Blob([json],{type:'application/json'}));
   const a=document.createElement('a');a.href=url;a.download='family-recorder-DEMO-2026-01.json';
   try{document.body.appendChild(a);a.click();}finally{a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
   setResult({ok:false,message:'Eksport zainicjowany. Wybierz zapisany plik, aby go zweryfikować.'});
  }catch{setResult({ok:false,message:'Nie udało się przygotować eksportu. Dane nie zostały usunięte.'});}
 }
 async function verify(e){
  const file=e.target.files?.[0];e.target.value='';
  if(!file||!archive||busy)return;
  setBusy(true);setResult(null);
  try{
   if(file.size>MAX_PREVIEW_FILE_BYTES)throw Error('Plik za duży');
   const r=verifySeasonExport(await file.text(),inventory);
   setResult({ok:true,message:'Archiwum zgodne – '+r.recordCount+' rekordy, '+mib(r.payloadBytes)+'. Żadne dane nie zostały usunięte.'});
  }catch{setResult({ok:false,message:'Weryfikacja odrzucona. Plik uszkodzony, obcy lub niezgodny z inwentarzem. Dane pozostają bez zmian.'});}
  finally{setBusy(false);}
 }
 return <main className="sr-shell">
 <header><span className="sr-eyebrow">🛡 FAMILY • LABORATORIUM</span><h1>SEASON RECORDER</h1><p>1.0 / LIGHT MODE</p></header>
 <aside className="sr-demo">WYŁĄCZNIE DEMO — dane fikcyjne. Brak połączenia z Firebase i brak funkcji kasowania. Nie używać do oceny graczy.</aside>
 <section className="sr-panel"><label htmlFor="sr-scenario">Symulowany stan recordera</label>
 <select id="sr-scenario" value={mode} disabled={busy} onChange={change}>{Object.entries(scenarios).map(([k,v])=><option key={k} value={k}>{v[0]}</option>)}</select>
 <h2 className={'sr-status '+(mode==='normal'?'sr-green':mode==='disabled'?'sr-muted':mode==='error'||mode==='limit'?'sr-red':'sr-gold')}>{scenarios[mode][0]}</h2><p>{scenarios[mode][1]}</p></section>
 <section className="sr-panel"><h2>Budżet JSON</h2><div className="sr-split"><strong className="sr-large">{mib(used)}</strong><span>z 10 MiB</span></div>
 <div className="sr-meter" role="progressbar" aria-label="Wykorzystanie pamięci JSON" aria-valuenow={used/1048576} aria-valuemax={10} aria-valuemin={0}><div className={used>=STOP_BYTES?'sr-meter-red':used>=WARN_BYTES?'sr-meter-gold':'sr-meter-green'} style={{width:Math.min(100,used/STOP_BYTES*100)+'%'}}/><i/></div><div className="sr-split sr-muted"><span>0 MiB</span><span>Ostrzeżenie: 8 MiB</span><span>10 MiB</span></div>
 <p>Wolne: {mib(STOP_BYTES-used)} · {count===null?'Liczba rekordów: nie dotyczy symulacji':count+' rekordów demo'}</p><p>Sezon aktywny: {archive?'2026-02':'2026-01'}{archive?' · archiwum: 2026-01':''}</p>
 <small>Rozmiar danych JSON, nie pełne zużycie Firestore.</small></section>
 <section className="sr-panel"><h2>Prognoza miesiąca</h2><p>1 rozpiska dziennie · skan + publikacja + zamknięcie</p><div className="sr-split"><span>Próbka dnia demo</span><strong>{ki(dayBytes)}</strong></div><div className="sr-split"><span>31 dni (bez anulowań)</span><strong>{mib(dayBytes*31)}</strong></div><small>Obliczone na syntetycznej próbce, nie pomiar rzeczywistych wymian. Anulowania i dodatkowe skany mogą zwiększyć zużycie.</small></section>
 <section className="sr-panel"><h2>Ostatnie zdarzenia demo</h2>{['Zamknięcie rozpiski • deklaracja wysyłki','Publikacja rozpiski','Import skanu kolekcji'].map(v=><p className="sr-event" key={v}>{v}</p>)}</section>
 <section className="sr-panel"><h2>Centrum archiwizacji</h2><p>{archive?'Zakończony sezon demo. Weryfikacja sprawdza pełną zawartość pliku względem inwentarza.':'Eksport dostępny wyłącznie w scenariuszu zakończonego sezonu.'}</p>
 <button type="button" disabled={!archive||busy} onClick={download}>Pobierz archiwum JSON</button>
 <label htmlFor="sr-file">Wybierz zapisany plik JSON do weryfikacji</label><input id="sr-file" type="file" accept=".json,application/json" disabled={!archive||busy} onChange={verify}/>
 {busy&&<p role="status">Sprawdzanie pliku…</p>}{result&&<p role="status" className={result.ok?'sr-green':'sr-gold'}>{result.message}</p>}
 <small>Brak kasowania i zerowania licznika. Potwierdzenie zgodności nie dowodzi kompletności historii ani autoryzacji usunięcia.</small></section>
 <SeasonRecorderLifecyclePreview/>
 <SeasonRecorderLocalSafePreview/>
 <RewardEnginePreview/>
 <footer>PREVIEW • build {process.env.REACT_APP_BUILD_ID}</footer>
 </main>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<Panel/>);
