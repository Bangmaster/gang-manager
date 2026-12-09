// CI-only entry; never load the legacy App or its Firebase configuration.
import React from 'react';
import ReactDOM from 'react-dom/client';
import {initializeApp} from 'firebase/app';
import {initializeAuth,inMemoryPersistence,connectAuthEmulator,signInWithCustomToken,signOut} from 'firebase/auth';
import SessionGate from './security/SessionGate';
import SecureCollectionsApp from './security/SecureCollectionsApp';
import {createSessionController} from './security/sessionController.mjs';
if(window.location.protocol!=='http:'||window.location.hostname!=='127.0.0.1')throw Error('local fixture only');
const app=initializeApp({projectId:'demo-family-auth',apiKey:'demo-key',authDomain:'demo-family-auth.firebaseapp.com'});
const auth=initializeAuth(app,{persistence:inMemoryPersistence});
connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});
const identity={signIn:t=>signInWithCustomToken(auth,t),signOut:()=>signOut(auth),current:async()=>auth.currentUser?{uid:auth.currentUser.uid,token:await auth.currentUser.getIdToken()}:null};
async function request(op,body,token,signal){
 const r=await fetch('/lab/session/'+op,{method:'POST',headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal});
 if(!r.ok)throw Error('session-denied');return r.json();
}
const controller=createSessionController({identity,request});
const load=async (signal,section)=>{const current=await identity.current();if(!current||signal.aborted)throw Error('session-denied');return request('data',{section},current.token,signal);};
const loadStaff=async(signal,section,id)=>{const current=await identity.current();if(!current||signal.aborted)throw Error('session-denied');return request('staff',{section,...(id===undefined?{}:{id})},current.token,signal);};
ReactDOM.createRoot(document.getElementById('root')).render(<SessionGate controller={controller}>{(user,logout)=><SecureCollectionsApp key={user.uid} user={user} logout={logout} load={load} loadStaff={loadStaff}/>}</SessionGate>);
