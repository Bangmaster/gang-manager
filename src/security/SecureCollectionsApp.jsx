import React,{useEffect,useState} from 'react';
import {DaneView} from '../DaneView';
import '../gangStyles.css';
const roles={admin:'admin',deputy:'zastepca',member:'czlonek'};
const style={'--bg':'#0a0a12','--card':'rgba(255,215,0,0.06)','--border':'rgba(255,215,0,0.18)','--accent':'#ffd700','--text':'#f0e6d3','--muted':'#aaa','--card-solid':'#28282d',background:'var(--bg)',color:'var(--text)',fontFamily:'Georgia,serif',minHeight:'100dvh',boxSizing:'border-box',padding:10};
const deny=()=>{throw Error('read-only-stage');};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function validateAppSnapshot(snapshot,user){
 const {profile,views,revision}=snapshot||{};
 if(!Number.isSafeInteger(revision)||revision<1||!profile||profile.uid!==user.uid||profile.login!==user.login||!Object.hasOwn(roles,profile.role)||roles[profile.role]!==user.rola||typeof profile.displayNick!=='string'||!profile.displayNick.trim())throw Error('session-denied');
 const c=views?.collections,e=views?.event;
 if(!c||!Array.isArray(c.czlonkowie)||!Array.isArray(c.talie)||!obj(c.posiadane)||!obj(c.duplikaty)||!e||typeof e.present!=='boolean'||(e.present&&(!Array.isArray(e.talieEvent)||!obj(e.posiadaneEvent)||!obj(e.duplikatyEvent))))throw Error('core-unavailable');
 if(profile.selfLegacyId===null?profile.role==='member':!c.czlonkowie.some(p=>p.id===profile.selfLegacyId&&p.nazwa===profile.displayNick))throw Error('session-denied');
 return snapshot;
}
// First actual view integrated. No legacy App import, no subscriptions, no writes, no storage.
export default function SecureCollectionsApp({user,logout,load}){
 const [state,setState]=useState(null),[error,setError]=useState(false),[retry,setRetry]=useState(0),[mode,setMode]=useState('złote');
 useEffect(()=>{
  let active=true;const abort=new AbortController();
  setState(null);setError(false);
  Promise.resolve().then(()=>load(abort.signal)).then(result=>{
   const next=validateAppSnapshot(result,user);
   if(active)setState(next);
  }).catch(()=>{if(active){setState(null);setError(true);}});
  return()=>{active=false;abort.abort();};
 },[user,load,retry]);
 const c=state?.views.collections,e=state?.views.event,isEvent=mode==='event';
 return <main style={style}>
  <header style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8}}>
   <div><h1 style={{fontSize:19,margin:'4px 0'}}>FAMILY GANG MANAGER</h1><p style={{margin:4}}>{state?.profile.displayNick??user.login}</p><p style={{margin:4}}>{user.rola}</p></div>
   <button style={{minHeight:44}} onClick={logout}>Wyloguj</button>
  </header>
  <h2 style={{fontSize:16}}>Sesja zweryfikowana</h2>
  <p>LAB – tylko odczyt kolekcji. Zapisy i pozostałe moduły niepodłączone.</p>
  {error?<div role="alert">Nie udało się bezpiecznie pobrać danych. <button onClick={()=>setRetry(x=>x+1)}>Ponów odczyt</button></div>:!state?<div role="status">Pobieranie zabezpieczonych danych…</div>:<>
   <nav aria-label="Kolekcje" style={{display:'flex',gap:6,marginBottom:10}}>
    <button style={{minHeight:44}} aria-pressed={!isEvent} onClick={()=>setMode('złote')}>Dane gangu</button>
    <button style={{minHeight:44}} aria-pressed={isEvent} disabled={!e.present} onClick={()=>setMode('event')}>EVENT</button>
   </nav>
   {isEvent&&!e.present?<p>Brak danych eventu.</p>:<DaneView key={mode} readOnly selfLegacyId={state.profile.selfLegacyId} talie={[...(isEvent?e.talieEvent:c.talie)].sort((a,b)=>a.numer-b.numer)} czlonkowie={isEvent?c.czlonkowie.map(p=>({...p,krag:p.kragEvent||1})):c.czlonkowie} czlonkowieOryg={c.czlonkowie} typWymiany={mode} posiadane={isEvent?e.posiadaneEvent:c.posiadane} duplikaty={isEvent?e.duplikatyEvent:c.duplikaty} zalogowany={user} zapiszKarte={deny}/>}
  </>}
 </main>;
}
