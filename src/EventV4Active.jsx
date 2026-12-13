import React,{useEffect,useRef,useState} from 'react';
import './eventV4Preview.css';
const isAdmin=a=>a?.rola==='admin'||a?.rola==='zastepca';
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o??{},k);
function Replacement({row,members,eventData,policy,disabled,onSave,onCancel}){
 const [receiver,setReceiver]=useState(row.receiverId),[deck,setDeck]=useState(row.deckId),[card,setCard]=useState(row.karta);
 const receivers=(members||[]).filter(p=>String(p.id)!==row.donorId&&policy.receiverIds?.includes(String(p.id)));
 const decks=(eventData?.talieEvent||[]).filter(t=>policy.activeDeckIds?.includes(String(t.id)));
 const cards=(decks.find(t=>String(t.id)===deck)?.karty||[]).filter(c=>c.typ==='diamentowa'&&eventData?.posiadaneEvent?.[row.donorId+'_'+deck+'_'+c.nazwa]===true&&eventData?.duplikatyEvent?.[row.donorId+'_'+deck+'_'+c.nazwa]===true&&eventData?.posiadaneEvent?.[receiver+'_'+deck+'_'+c.nazwa]!==true);
 const valid=receivers.some(p=>String(p.id)===receiver)&&cards.some(c=>c.nazwa===card);
 return <div className="ev4-edit">
  <label>Odbiorca<select aria-label="Nowy odbiorca" value={receiver} disabled={disabled} onChange={e=>{setReceiver(e.target.value);setCard('');}}><option value="">Wybierz</option>{receivers.map(p=><option key={p.id} value={String(p.id)}>{p.nazwa}</option>)}</select></label>
  <label>Talia<select aria-label="Nowa talia" value={deck} disabled={disabled} onChange={e=>{setDeck(e.target.value);setCard('');}}><option value="">Wybierz</option>{decks.map(t=><option key={t.id} value={String(t.id)}>{t.nazwa}</option>)}</select></label>
  <label>Karta<select aria-label="Nowa karta" value={card} disabled={disabled} onChange={e=>setCard(e.target.value)}><option value="">Wybierz</option>{cards.map(c=><option key={c.nazwa} value={c.nazwa}>{c.nazwa}</option>)}</select></label>
  <p>Przed zapisem aplikacja ponownie sprawdzi całą rozpiskę i limity.</p>
  <div className="ev4-actions"><button disabled={disabled||!valid} onClick={()=>onSave({receiverId:receiver,deckId:deck,card})}>Zapisz podmianę</button><button disabled={disabled} onClick={onCancel}>Anuluj podmianę</button></div>
 </div>;
}
export default function EventV4Active({round,members,eventData,gangReady,eventReady,actor,change}){
 const [busy,setBusy]=useState(false),[awaiting,setAwaiting]=useState(null),[error,setError]=useState(''),[editing,setEditing]=useState(null);
 const lock=useRef(false),admin=isAdmin(actor);
 const revision=round?.wersjaRozpiski;
 useEffect(()=>{if(awaiting!==null&&gangReady&&revision>=awaiting)setAwaiting(null);},[awaiting,gangReady,revision]);
 useEffect(()=>{setEditing(null);},[revision]);
 const supported=round?.eventV4Schema===1&&round?.algorytm==='event-v4'&&round?.typWymiany==='event'&&Array.isArray(round.wymiany)&&round.wymiany.every(r=>r&&typeof r.rowId==='string'&&typeof r.od==='string')&&round.eventPolicy&&Number.isSafeInteger(revision);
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
 const ordered=[...rows].sort((a,b)=>Number(b.od===actor?.login)-Number(a.od===actor?.login));
 return <section className="ev4-preview ev4-active">
  <div className="unified-active-header"><h2>📥 Aktywna wymiana</h2><p className="ev4-gold">AKTYWNA WYMIANA • EVENT V4 • {round.eventPolicy.lastRound?'FINAŁ':'STANDARD'} · {rows.length} wymian</p>
  <div className="unified-active-progress"><p data-testid="ev4-active-count">Potwierdzenia: {completed}/{rows.length}</p><strong>{rows.length?Math.round(completed/rows.length*100):0}%</strong></div><progress aria-label="Postęp wysyłek" max={rows.length||1} value={completed}/>{admin&&<button className="ev4-close" disabled={disabled} onClick={()=>{const incomplete=completed!==rows.length;if(window.confirm(incomplete?'Zamknąć niepełną wymianę? Niewysłane pozycje nie zmienią kolekcji.':'Zakończyć i zarchiwizować wymianę?'))void submit('close',null,{allowIncomplete:incomplete});}}>Zamknij wymianę</button>}</div>
  <p>Po wysłaniu karty w grze potwierdź wysyłkę. Potwierdzenie automatycznie aktualizuje kolekcję odbiorcy.</p>
  {(!gangReady||!eventReady)&&<p role="alert">Oczekiwanie na aktualne dane serwera.</p>}
  {busy&&<p role="status">Zapisywanie na serwerze…</p>}
  {awaiting!==null&&<p role="status">Zapis potwierdzony — oczekiwanie na synchronizację. Jeśli widok się nie zmienia, odśwież aplikację.</p>}
  {error&&<p role="alert">{error}</p>}
  <section className="unified-personal"><h3>📩 Twoja wysyłka</h3>{rows.filter(r=>r.od===actor?.login).map(r=><div key={r.rowId}><p><strong className="unified-card-name">{r.karta}</strong> → {r.do} ({r.talia}) · {done(r)?'Wysłano':'Oczekuje'}</p>{!admin&&!done(r)&&<button disabled={disabled||!eventReady} onClick={()=>void submit('confirm',r)}>Potwierdź wysyłkę</button>}</div>)}{!rows.some(r=>r.od===actor?.login)&&<p>Nie masz wysyłki w tej rozpisce.</p>}</section>
  <h3 className="unified-status-title">📋 Status wszystkich wysyłek</h3>
  {ordered.map(r=><article key={r.rowId} className={'ev4-row unified-shipment'+(done(r)?' unified-sent':'')} data-testid={'ev4-active-row-'+r.rowId}>
   <strong className="unified-donor">{r.od} → {r.do}</strong><span className="unified-card-name">{r.talia} · <b>{r.karta}</b></span>
   {done(r)?<strong className="ev4-confirmed">✓ WYSŁANO</strong>:<><span>Oczekuje na wysyłkę</span><div className="ev4-actions">
    {admin&&<button disabled={disabled||!eventReady} onClick={()=>void submit('confirm',r)}>Potwierdź wysyłkę</button>}
    {admin&&<><button disabled={disabled||!eventReady} onClick={()=>setEditing(r.rowId)}>Podmień</button><button disabled={disabled||!eventReady} onClick={()=>{if(window.confirm('Usunąć niewysłaną pozycję?'))void submit('remove',r);}}>Usuń</button></>}
   </div>{admin&&editing===r.rowId&&<Replacement row={r} members={members} eventData={eventData} policy={round.eventPolicy} disabled={disabled||!eventReady} onSave={replacement=>void submit('replace',r,{replacement})} onCancel={()=>setEditing(null)}/>}</>}
  </article>)}

 </section>;
}
