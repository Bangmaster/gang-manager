// CI-only entry; never load the legacy App or its Firebase configuration.
import React,{useEffect,useState} from 'react';
import ReactDOM from 'react-dom/client';
import {initializeApp} from 'firebase/app';
import {initializeAuth,inMemoryPersistence,connectAuthEmulator,signInWithCustomToken,signOut} from 'firebase/auth';
import SessionGate from './security/SessionGate';
import SecureCollectionsApp from './security/SecureCollectionsApp';
import {createSessionController,SessionTransportUnavailable} from './security/sessionController.mjs';
import {createBrowserJournal} from './security/browserJournal.mjs';
if(window.location.protocol!=='http:'||window.location.hostname!=='127.0.0.1')throw Error('local fixture only');
const app=initializeApp({projectId:'demo-family-auth',apiKey:'demo-key',authDomain:'demo-family-auth.firebaseapp.com'});
const auth=initializeAuth(app,{persistence:inMemoryPersistence});
connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
const identity={signIn:t=>signInWithCustomToken(auth,t),signOut:()=>signOut(auth),current:async()=>auth.currentUser?{uid:auth.currentUser.uid,token:await auth.currentUser.getIdToken()}:null};
async function request(op,body,token,signal){
 let r;
 try{r=await fetch('/lab/session/'+op,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal});}
 catch(e){if(op==='profile'&&e instanceof TypeError&&!signal?.aborted)throw new SessionTransportUnavailable();throw e;}
 if(op==='profile'&&[502,503,504].includes(r.status))throw new SessionTransportUnavailable();
 if(!r.ok)throw Error('session-denied');return r.json();
}
const controller=createSessionController({identity,request});
const load=async (signal,section)=>{
 const verified=controller.getSnapshot(),current=await identity.current();
 if(verified.status!=='ready'||controller.getSnapshot()!==verified||!current||current.uid!==verified.user.uid||signal.aborted)throw Error('session-denied');
 const snapshot=await request('data',{section},current.token,signal);
 if(signal.aborted||controller.getSnapshot()!==verified||snapshot?.profile?.membershipVersion!==verified.user.membershipVersion)throw Error('session-denied');
 return snapshot;
};
const loadStaff=async(signal,section,id)=>{
 const verified=controller.getSnapshot(),current=await identity.current();
 if(verified.status!=='ready'||controller.getSnapshot()!==verified||!current||current.uid!==verified.user.uid||signal.aborted)throw Error('session-denied');
 const snapshot=await request('staff',{section,...(id===undefined?{}:{id})},current.token,signal);
 if(signal.aborted||controller.getSnapshot()!==verified)throw Error('session-denied');
 return snapshot;
};
// The fixture only inspects an existing journal. No automatic provisioning, mutation route or unlock.
function JournalStatus({user}){
 const [status,setStatus]=useState('checking');
 useEffect(()=>{
  let active=true;const abort=new AbortController();
  Promise.resolve().then(()=>createBrowserJournal({controller}).inspect(async(intent,verified)=>{
   const current=await identity.current();
   if(abort.signal.aborted||controller.getSnapshot()!==verified||current?.uid!==verified.user.uid)throw Error('session-denied');
   return request('outcome',intent,current.token,abort.signal);
  })).then(x=>{if(active)setStatus(x.status);}).catch(()=>{if(active)setStatus('unavailable');});
  return()=>{active=false;abort.abort();};
 },[user]);
 const labels={checking:'Sprawdzanie magazynu',empty:'Brak lokalnej operacji',unknown:'Operacja nierozstrzygnięta',committed:'Serwer potwierdził zapis',unchanged:'Serwer potwierdził brak zmiany',quarantined:'Operacja wymaga wyjaśnienia',unavailable:'Magazyn lub odczyt niedostępny'};
 return <div data-testid="journal-status" data-status={status} style={{padding:8,fontSize:12,background:'#100c18',color:'#e4c378'}}>{labels[status]||labels.unavailable}</div>;
}
ReactDOM.createRoot(document.getElementById('root')).render(<SessionGate controller={controller}>{(user,logout)=><React.Fragment><JournalStatus user={user}/><SecureCollectionsApp key={user.uid} user={user} logout={logout} load={load} loadStaff={loadStaff}/></React.Fragment>}</SessionGate>);
