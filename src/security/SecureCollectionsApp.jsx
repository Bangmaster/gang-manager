import React,{useEffect,useState} from 'react';
import {DaneView} from '../DaneView';
import DuplikatyView from '../DuplikatyView';
import AktywnaWymianaView from '../AktywnaWymianaView';
import WalkiViewContent from '../WalkiViewContent';
import '../gangStyles.css';
import RaportView from '../RaportView';
import {HistoriaWymianContent} from '../StaffReadViews';
import SecureStaffPanel from './SecureStaffPanel';
import {AdminCatalog} from './RestrictedReadPanels';
const roles={admin:'admin',deputy:'zastepca',member:'czlonek'};
const style={'--bg':'#0a0a12','--card':'rgba(255,215,0,0.06)','--border':'rgba(255,215,0,0.18)','--accent':'#ffd700','--text':'#f0e6d3','--muted':'#aaa','--card-solid':'#28282d',background:'var(--bg)',color:'var(--text)',fontFamily:'Georgia,serif',minHeight:'100dvh',boxSizing:'border-box',padding:10};
const deny=()=>{throw Error('read-only-stage');};
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
export function validateAppSnapshot(snapshot,user,section='collections'){
 const {profile,views,revision}=snapshot||{};
 if(!Number.isSafeInteger(revision)||revision<1||!profile||profile.uid!==user.uid||profile.login!==user.login||!Object.hasOwn(roles,profile.role)||roles[profile.role]!==user.rola||typeof profile.displayNick!=='string'||!profile.displayNick.trim())throw Error('session-denied');
 const c=views?.collections,e=views?.event;
 if(!c||!Array.isArray(c.czlonkowie)||!Array.isArray(c.talie)||!obj(c.posiadane)||!obj(c.duplikaty)||!e||typeof e.present!=='boolean'||(e.present&&(!Array.isArray(e.talieEvent)||!obj(e.posiadaneEvent)||!obj(e.duplikatyEvent))))throw Error('core-unavailable');
 if(profile.selfLegacyId===null?profile.role==='member':!c.czlonkowie.some(p=>p.id===profile.selfLegacyId&&p.nazwa===profile.displayNick))throw Error('session-denied');
 const expected=section==='collections'?['collections','event']:section==='round'?['collections','event','round','history']:section==='battles'?['collections','event','battles','archive']:section==='report'?['collections','event','battles']:null;
 if(!expected||Object.keys(views).length!==expected.length||expected.some(k=>!Object.hasOwn(views,k)))throw Error('core-unavailable');
 if(section==='round'&&(!obj(views.round)||typeof views.round.present!=='boolean'||(views.round.active!==null&&!Array.isArray(views.round.active?.wymiany))||!obj(views.history)||(views.history.history!==null&&!Array.isArray(views.history.history))))throw Error('core-unavailable');
 if(section==='battles'&&(!obj(views.battles)||!obj(views.archive)||(Object.hasOwn(views.battles,'walki')&&!Array.isArray(views.battles.walki))||(Object.hasOwn(views.archive,'archiwumWalk')&&!Array.isArray(views.archive.archiwumWalk))))throw Error('core-unavailable');
 if(section==='report'&&(profile.role==='member'||!obj(views.battles)||(Object.hasOwn(views.battles,'walki')&&!Array.isArray(views.battles.walki))))throw Error('core-unavailable');
 return snapshot;
}
// Actual existing views. Local secure transport only; no legacy App or Firebase import.
export default function SecureCollectionsApp({user,logout,load,loadStaff}){
 const [result,setResult]=useState(null),[error,setError]=useState(null),[retry,setRetry]=useState(0),[tab,setTab]=useState('collections');
 const staff=user.rola==='admin'||user.rola==='zastepca',owner=user.rola==='admin';
 const independent=['gangi','calendar','diagnostics','backups','accounts','audit','notifications'].includes(tab);
 const section=independent?null:tab==='round'||tab==='history'?'round':tab==='battles'?'battles':tab==='report'?'report':'collections';
 const state=result?.section===section?result.snapshot:null;
 useEffect(()=>{
  let active=true;const abort=new AbortController();
  setResult(null);setError(null);
  if(section===null)return ()=>{active=false;abort.abort();};
  Promise.resolve().then(()=>load(abort.signal,section)).then(snapshot=>{
   const next=validateAppSnapshot(snapshot,user,section);
   if(active)setResult({section,snapshot:next});
  }).catch(()=>{if(active){setResult(null);setError(section);}});
  return()=>{active=false;abort.abort();};
 },[user,load,retry,section]);
 const c=state?.views.collections,e=state?.views.event,isEvent=tab==='event';
 const round=state?.views.round?.active,roundEvent=round?.typWymiany==='event';
 const nav=[['collections','Dane gangu'],['event','EVENT'],['duplicates','Duplikaty'],['round','ROZPISKA'],['battles','Walki'],...(staff?[['gangi','GANGI'],['history','Historia wymian'],['report','RAPORT'],['calendar','Kalendarz'],['diagnostics','Diagnostyka'],['notifications','Powiadomienia'],['catalog','Członkowie i katalog']]:[]),...(owner?[['backups','Backup'],['accounts','Konta'],['audit','Audyt wymian']]:[])];
 return <main style={style}>
  <header style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8}}>
   <div><h1 style={{fontSize:19,margin:'4px 0'}}>FAMILY GANG MANAGER</h1><p style={{margin:4}}>{state?.profile.displayNick??user.login}</p><p style={{margin:4}}>{user.rola}</p></div>
   <button style={{minHeight:44}} onClick={logout}>Wyloguj</button>
  </header>
  <h2 style={{fontSize:16}}>Sesja zweryfikowana</h2>
  <p>LAB – tylko odczyt. Zapisy jeszcze niepodłączone.</p>
  <nav aria-label="Moduły" style={{display:'flex',flexWrap:'wrap',gap:6,marginBottom:10}}>
   {nav.map(([id,label])=><button key={id} style={{minHeight:44}} aria-pressed={tab===id} disabled={id==='event'&&e?.present===false} onClick={()=>setTab(id)}>{label}</button>)}
  </nav>
  {independent?<SecureStaffPanel key={tab} section={tab} user={user} load={loadStaff}/>:error===section?<div role="alert">Nie udało się bezpiecznie pobrać danych. <button onClick={()=>setRetry(x=>x+1)}>Ponów odczyt</button></div>:!state?<div role="status">Pobieranie zabezpieczonych danych…</div>:<>
   {(tab==='collections'||isEvent)&&(isEvent&&!e.present?<p>Brak danych eventu.</p>:<DaneView key={tab} readOnly selfLegacyId={state.profile.selfLegacyId} talie={[...(isEvent?e.talieEvent:c.talie)].sort((a,b)=>a.numer-b.numer)} czlonkowie={isEvent?c.czlonkowie.map(p=>({...p,krag:p.kragEvent||1})):c.czlonkowie} czlonkowieOryg={c.czlonkowie} typWymiany={isEvent?'event':'złote'} posiadane={isEvent?e.posiadaneEvent:c.posiadane} duplikaty={isEvent?e.duplikatyEvent:c.duplikaty} zalogowany={user} zapiszKarte={deny}/>)}
   {tab==='duplicates'&&<DuplikatyView talie={[...c.talie].sort((a,b)=>a.numer-b.numer)} czlonkowie={c.czlonkowie} duplikaty={c.duplikaty}/>}
   {tab==='round'&&<>{state.views.history.history===null&&<p>Brak dostępnej historii wymian.</p>}<AktywnaWymianaView readOnly selfDisplayNick={state.profile.selfLegacyId===null?null:state.profile.displayNick} secureHistory={state.views.history.history} aktywnaWymiana={round} zalogowany={user} isAdmin={false} czlonkowie={roundEvent?c.czlonkowie.map(p=>({...p,krag:p.kragEvent||1})):c.czlonkowie} talie={roundEvent?(e.talieEvent||[]):c.talie} posiadane={roundEvent?(e.posiadaneEvent||{}):c.posiadane} duplikaty={roundEvent?(e.duplikatyEvent||{}):c.duplikaty} typWymiany={round?.typWymiany||'złote'}/></>}
   {tab==='catalog'&&staff&&<AdminCatalog collections={c} event={e}/>}
   {tab==='history'&&staff&&(state.views.history.history===null?<p>Brak dostępnej historii wymian.</p>:<HistoriaWymianContent readOnly historia={state.views.history.history} czlonkowie={c.czlonkowie}/>)}
   {tab==='report'&&staff&&<RaportView persistPreferences={false} czlonkowie={c.czlonkowie} walki={state.views.battles.walki||[]} talie={c.talie} posiadane={c.posiadane} duplikaty={c.duplikaty}/>}
   {tab==='battles'&&<>{!Object.hasOwn(state.views.battles,'walki')&&<p>Brak zapisanych danych walk.</p>}<WalkiViewContent initialView="historia" isAdmin={false} czlonkowie={c.czlonkowie} walki={state.views.battles.walki||[]} archiwumWalk={state.views.archive.archiwumWalk||[]} talie={c.talie} posiadane={c.posiadane} duplikaty={c.duplikaty} zapiszWalki={deny} dodajWalke={deny} zapiszAutoBackup={deny}/></>}
  </>}
 </main>;
}
