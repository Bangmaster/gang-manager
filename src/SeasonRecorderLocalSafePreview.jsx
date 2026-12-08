import React,{useEffect,useRef,useState} from 'react';
import {localTransaction,LOCAL_COUNT,LOCAL_BYTES} from './seasonRecorderLocalSafe.mjs';
export default function SeasonRecorderLocalSafePreview(){
 const [view,setView]=useState(null),[status,setStatus]=useState(''),[error,setError]=useState(''),[slot,setSlot]=useState(1),[busy,setBusy]=useState(true);
 const locked=useRef(false),mounted=useRef(false);
 useEffect(()=>{
  mounted.current=true;
  const refresh=async()=>{
   if(locked.current)return;
   locked.current=true;setBusy(true);setError('');
   try{const r=await localTransaction();if(mounted.current)setView(r.view);}
   catch(e){if(mounted.current){setView(null);setError(String(e.message||e));}}
   finally{locked.current=false;if(mounted.current)setBusy(false);}
  };
  refresh();window.addEventListener('focus',refresh);
  return()=>{mounted.current=false;window.removeEventListener('focus',refresh);};
 },[]);
 async function act(action){
  if(locked.current)return;locked.current=true;setBusy(true);setError('');setStatus('');
  try{const r=await localTransaction(action,slot);if(mounted.current){setView(r.view);setStatus(r.status);}}
  catch(e){if(mounted.current){setView(null);setError(String(e.message||e));}}
  finally{locked.current=false;if(mounted.current)setBusy(false);}
 }
 return <section className="sr-panel" aria-label="FAMILY LOCAL SAFE LAB">
 <h2>FAMILY LOCAL SAFE 1.0</h2><p className="sr-gold">LAB · PRAWDZIWE INDEXEDDB</p>
 <p>Wyłącznie fikcyjne rekordy w pamięci trwałej tej przeglądarki. Potwierdzenia to lokalna symulacja serwera, nie Firebase. Zamknij i ponownie otwórz ten sam adres w tym samym profilu.</p>
 {error&&<p className="sr-red" role="alert">Magazyn niedostępny: {error}. Nie nadpisano danych.</p>}
 <div aria-live="polite">
 {view&&<><p data-testid="local-pending">Kolejka: {view.pending}/{LOCAL_COUNT}</p><p data-testid="local-receipts">Potwierdzenia demo: {view.receipts}</p><p data-testid="local-bytes">Kolejka: {(view.bytes/1024).toFixed(2)} / {LOCAL_BYTES/1024} KiB</p><p>Łączny magazyn: {(view.totalBytes/1024).toFixed(2)} KiB</p><p>Oczekujące ID: {view.pendingSlots.join(', ')||'brak'}</p><p>Potwierdzone ID: {view.receiptSlots.join(', ')||'brak'}</p></>}
 {status&&<p data-testid="local-result" className="sr-gold">{status}</p>}
 </div>
 <label htmlFor="local-slot">Rekord demo (dzień i faza)</label><select id="local-slot" value={slot} disabled={busy} onChange={e=>setSlot(Number(e.target.value))}>{Array.from({length:93},(_,i)=><option key={i} value={i}>Dzień {Math.floor(i/3)+1} · {['skan','publikacja','zamknięcie'][i%3]}</option>)}</select>
 <button disabled={busy||!view} onClick={()=>act('stage')}>Zapisz w trwałej kolejce</button>
 <button disabled={busy||!view?.pending} onClick={()=>act('lost-ack')}>Symuluj zapis bez potwierdzenia</button>
 <button disabled={busy||!view?.pending} onClick={()=>act('recover')}>Odzyskaj maks. 3 rekordy lokalne</button>
 <button disabled={busy} onClick={()=>act('read')}>Odczytaj magazyn</button>
 <small>Brak sieciowych zapisów, automatycznego kasowania historii i priorytetów. Wyczyszczenie danych witryny może usunąć magazyn. Nowy adres Preview oznacza inny magazyn.</small>
 </section>;
}
