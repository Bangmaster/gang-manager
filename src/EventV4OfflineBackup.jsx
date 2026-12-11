import React,{useState,useRef,useEffect} from 'react';
import ReactDOM from 'react-dom/client';
import {Controls} from './EventV4Live';
import {parseEventBackup,EVENT_BACKUP_MAX_BYTES} from './eventV4Backup.mjs';
/* global __EVENT_OFFLINE_WORKER__, __EVENT_OFFLINE_VERSION__ */
// Compiled worker source embedded in the same HTML, no network or dynamic imports.
function makeWorker(){
 const url=URL.createObjectURL(new Blob([__EVENT_OFFLINE_WORKER__],{type:'text/javascript'}));
 try{return new Worker(url)}finally{URL.revokeObjectURL(url)}
}
function Offline(){
 const [loaded,setLoaded]=useState(null),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const seq=useRef(0),fileInput=useRef(null);
 const clear=()=>{seq.current++;setLoaded(null);setError('');setLoading(false);if(fileInput.current)fileInput.current.value='';};
 useEffect(()=>()=>{seq.current++;},[]);
 const load=async e=>{
  const token=++seq.current,f=e.target.files?.[0];setLoaded(null);setError('');setLoading(!!f);
  try{
   if(!f)return;
   if(f.size>EVENT_BACKUP_MAX_BYTES)throw Error('Plik przekracza 20 MB.');
   const contents=await f.text();if(token!==seq.current)return;
   const prepared=parseEventBackup(contents);if(token===seq.current)setLoaded({prepared,token});
  }catch(err){if(token===seq.current)setError(err.message||'Nie można odczytać pliku.');}
  finally{if(token===seq.current)setLoading(false);}
 };
 return <main className="ev4-demo">
  <section className="ev4-preview">
   <h2>🛡️ FAMILY EVENT V4 — OFFLINE</h2>
   <p className="ev4-gold">REAL DATA BACKUP TEST • {__EVENT_OFFLINE_VERSION__}</p>
   <p>Plik JSON jest czytany wyłącznie w pamięci urządzenia. Brak Firebase, logowania, zapisu, publikacji i połączeń sieciowych. To test, nie aktualna rozpiska.</p>
   <label className="ev4-offline-file">Wczytaj pełny backup FAMILY 2.0 (JSON)<input ref={fileInput} type="file" accept=".json,application/json" onChange={load}/></label>
   <div className="ev4-actions"><button onClick={clear}>Wyczyść dane</button></div>
   {loading&&<p role="status">Odczyt pliku…</p>}{error&&<p role="alert">{error}</p>}
   {loaded&&<><p>Data eksportu: {new Date(loaded.prepared.date).toLocaleString('pl-PL')}</p><p role="status">Backup poprawny strukturalnie. Nie potwierdzono aktualności ani zgodności z bazą. Nie wysyłaj kart na podstawie tego podglądu.</p></>}
  </section>
  {loaded&&<Controls key={loaded.token} prepared={loaded.prepared} source="backup" workerFactory={makeWorker}/>}
 </main>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<Offline/>);
