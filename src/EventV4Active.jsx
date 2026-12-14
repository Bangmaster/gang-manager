import React,{useEffect,useMemo,useRef,useState} from 'react';
import ActiveExchangeView from './ActiveExchangeView';
import {eventAlternatives} from './eventV4Alternatives.mjs';
import './eventV4Preview.css';
const isAdmin=a=>a?.rola==='admin'||a?.rola==='zastepca';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o??{},k);
export default function EventV4Active({round,members,eventData,gangReady,eventReady,actor,change,logPanel=null,message='Karta się sama nie wyśle. Wyślij kartę i potwierdź wysyłkę.'}){
 const [busy,setBusy]=useState(false),[awaiting,setAwaiting]=useState(null),[error,setError]=useState(''),[editing,setEditing]=useState(null);
 const [visibleCount,setVisibleCount]=useState(8);
 const lock=useRef(false),admin=isAdmin(actor);
 const revision=round?.wersjaRozpiski;
 useEffect(()=>{if(awaiting!==null&&gangReady&&revision>=awaiting)setAwaiting(null);},[awaiting,gangReady,revision]);
 useEffect(()=>{setEditing(null);setVisibleCount(8);},[revision]);
 const supported=round?.eventV4Schema===1&&round?.algorytm==='event-v4'&&round?.typWymiany==='event'&&Array.isArray(round.wymiany)&&round.wymiany.every(r=>r&&typeof r.rowId==='string'&&typeof r.od==='string')&&round.eventPolicy&&Number.isSafeInteger(revision);
 const suggestions=useMemo(()=>{
  if(!supported||editing===null||!admin)return {items:[],more:false};
  try{return eventAlternatives({round,row:round.wymiany.find(r=>r.rowId===editing),members,eventData,actor,ready:gangReady&&eventReady,limit:Infinity});}catch{return {items:[],more:false};}
 },[supported,editing,admin,round,members,eventData,actor,gangReady,eventReady]);
 if(!supported)return <section className="ev4-preview"><h2>EVENT V4</h2><p role="alert">Nieobsługiwana lub uszkodzona rozpiska. Odśwież aplikację.</p></section>;
 const rows=round.wymiany,done=r=>own(round.potwierdzone,r.od)&&round.potwierdzone[r.od]===true;
 const completed=rows.filter(done).length,disabled=busy||awaiting!==null||!gangReady;
 const submit=async(action,row,extra={})=>{
  if(lock.current||disabled||(action!=='close'&&!eventReady))return;
  lock.current=true;setBusy(true);setError('');
  try{
   const ok=await change({id:round.idRozpiski,revision,action,...(row?{rowId:row.rowId}:{}),...extra});
   if(ok!==true&&ok!=='bez_zmian')throw Error('Nie udało się zapisać.');
   if(ok===true)setAwaiting(revision+1);
   setEditing(null);
  }catch(e){setError((e?.message||'Nie udało się zapisać.')+' Sprawdź aktualny stan przed ponowieniem.');}
  finally{lock.current=false;setBusy(false);}
 };

 const poNadawcach=Object.create(null);
 rows.forEach((r,i)=>{poNadawcach[r.od]=[{...r,_idx:i}];});
 const mine=rows.find(r=>r.od===actor?.login),actionsDisabled=disabled||!eventReady;
 const close=()=>{const incomplete=completed!==rows.length;if(window.confirm(incomplete?'Zakończyć i zarchiwizować niepełną wymianę? Niewysłane pozycje nie zmienią kolekcji.':'Zakończyć i zarchiwizować wymianę?'))void submit('close',null,{allowIncomplete:incomplete});};
 const remove=i=>{const r=rows[i];if(admin&&r&&!done(r)&&window.confirm('Usunąć niewysłaną pozycję?'))void submit('remove',r);};
 const replace=(i,alt)=>{const r=rows[i];if(admin&&r&&!done(r))void submit('replace',r,{replacement:alt.replacement});};
 const status=<>{(!gangReady||!eventReady)&&<p role="alert">Oczekiwanie na aktualne dane serwera.</p>}{busy&&<p role="status">Zapisywanie na serwerze…</p>}{awaiting!==null&&<p role="status">Zapis potwierdzony — oczekiwanie na synchronizację. Jeśli widok się nie zmienia, odśwież aplikację.</p>}{error&&<p role="alert">{error}</p>}</>;
 return <ActiveExchangeView eventGuard lastRound={round.eventPolicy.lastRound} typAkt="event" typWymiany="event" data={round.data} wymiany={rows} isAdmin={admin} zamknijWymiane={close} zamykanie={busy} closeDisabled={disabled} actionsDisabled={actionsDisabled} potwierdzonychCount={completed} wszystkichNadawcow={rows.length} message={message} mojePozycje={mine?[mine]:undefined} czyPotwierdzilem={mine?done(mine):false} potwierdz={()=>{if(mine&&!done(mine))void submit('confirm',mine);}} zapisPotw={busy} lokalnePotw={awaiting!==null} poNadawcach={poNadawcach} potwierdzone={round.potwierdzone||{}} statusNadawcy={nick=>{const r=rows.find(x=>x.od===nick);return !!r&&done(r);}} potwierdzeZaKogos={(nick,value)=>{const r=rows.find(x=>x.od===nick);if(admin&&value===true&&r&&!done(r))void submit('confirm',r);}} podmienIdx={editing===null?null:rows.findIndex(r=>r.rowId===editing)} setPodmienIdx={i=>{setEditing(i===null?null:rows[i]?.rowId??null);setVisibleCount(8);}} znajdzAlternatywy={()=>suggestions.items.slice(0,visibleCount)} usunWymiane={remove} podmienWymiane={replace} eventStatus={status} logPanel={actor?.rola==="admin"?logPanel:null} eventMore={suggestions.items.length>visibleCount?<button disabled={actionsDisabled} onClick={()=>setVisibleCount(n=>n+8)} style={{fontSize:11,padding:"3px 10px",color:"#fa0",background:"transparent",border:"1px solid #fa055",borderRadius:4}}>Pokaż więcej alternatyw</button>:null}/>;
}
