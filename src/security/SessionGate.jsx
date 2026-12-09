import React,{useEffect,useState,useSyncExternalStore} from 'react';
// No legacy auth, roster query, Firebase import or application data access here.
const input={width:'100%',padding:12,border:'1px solid #494134',borderRadius:8,background:'#19151d',color:'#fff',fontSize:16,boxSizing:'border-box'};
const button={width:'100%',padding:13,border:0,borderRadius:8,background:'linear-gradient(135deg,#b8860b,#ffd700)',color:'#17120b',fontWeight:700,fontSize:15,cursor:'pointer'};
export default function SessionGate({controller,children}){
 const s=useSyncExternalStore(controller.subscribe,controller.getSnapshot,controller.getSnapshot);
 const [mode,setMode]=useState('login'),[nick,setNick]=useState(''),[password,setPassword]=useState(''),[code,setCode]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{
  const check=()=>{if(!document.hidden)void controller.refresh();};
  window.addEventListener('focus',check);window.addEventListener('online',check);document.addEventListener('visibilitychange',check);
  return()=>{window.removeEventListener('focus',check);window.removeEventListener('online',check);document.removeEventListener('visibilitychange',check);};
 },[controller]);
 async function submit(e){
  e.preventDefault();setNotice('');
  const p=password,c=code;setPassword('');setCode('');
  if(mode==='activate'){
   await controller.activate(nick,c,p);
   if(!controller.getSnapshot().error&&controller.getSnapshot().status==='signed-out'){setMode('login');setNotice('Konto aktywowane. Zaloguj się nowym hasłem.');}
  }else await controller.login(nick,p);
 }
 if(s.status==='ready')return children(s.user,controller.logout);
 if(s.status==='suspended')return <main style={{minHeight:'100dvh',boxSizing:'border-box',padding:20,display:'grid',placeItems:'center',background:'radial-gradient(ellipse at top,#20112d,#0a0a12)',color:'#fff',fontFamily:'Georgia,serif'}}>
  <section style={{width:'100%',maxWidth:340,boxSizing:'border-box',padding:24,border:'1px solid #6b5224',borderRadius:16,background:'#100c18',display:'flex',flexDirection:'column',gap:12}}>
   <h1 style={{color:'#ffd700',fontSize:25,textAlign:'center',margin:0,letterSpacing:3}}>⚔ FAMILY ⚔</h1>
   <h2 style={{fontSize:18,margin:0}}>Sesja wstrzymana</h2>
   <p role="status">{s.error}</p>
   <button style={button} onClick={()=>void controller.refresh()}>Sprawdź połączenie</button>
   <button style={{...button,background:'transparent',color:'#e4c378',border:'1px solid #6b5224'}} onClick={()=>void controller.logout()}>Wyloguj</button>
  </section>
 </main>;
 const waiting=s.status==='checking';
 return <main style={{minHeight:'100dvh',boxSizing:'border-box',padding:20,display:'grid',placeItems:'center',background:'radial-gradient(ellipse at top,#20112d,#0a0a12)',color:'#fff',fontFamily:'Georgia,serif'}}>
  <form onSubmit={submit} style={{width:'100%',maxWidth:340,boxSizing:'border-box',padding:24,border:'1px solid #6b5224',borderRadius:16,background:'#100c18',display:'flex',flexDirection:'column',gap:12}}>
   <h1 style={{color:'#ffd700',fontSize:25,textAlign:'center',margin:0,letterSpacing:3}}>⚔ FAMILY ⚔</h1>
   <div style={{textAlign:'center',fontSize:12,color:'#b9a67c'}}>MENADŻER WYMIAN KART</div>
   <h2 style={{fontSize:18,margin:0}}>{mode==='login'?'Logowanie':'Aktywacja konta'}</h2>
   <label>Nick<input style={input} autoComplete="username" required maxLength={40} value={nick} disabled={waiting} onChange={e=>setNick(e.target.value)}/></label>
   {mode==='activate'&&<label>Kod zaproszenia<input style={input} autoComplete="off" required maxLength={43} value={code} disabled={waiting} onChange={e=>setCode(e.target.value)}/></label>}
   <label>Hasło<input style={input} type="password" autoComplete={mode==='login'?'current-password':'new-password'} required maxLength={128} value={password} disabled={waiting} onChange={e=>setPassword(e.target.value)}/></label>
   <button style={button} disabled={waiting}>{waiting?'Sprawdzam…':mode==='login'?'Zaloguj się':'Aktywuj konto'}</button>
   <button type="button" disabled={waiting} style={{...button,background:'transparent',color:'#e4c378',border:'1px solid #6b5224'}} onClick={()=>{setMode(mode==='login'?'activate':'login');setPassword('');setCode('');setNotice('');}}>{mode==='login'?'Mam kod zaproszenia':'Wróć do logowania'}</button>
   {waiting&&<div role="status">Weryfikacja sesji…</div>}
   {s.error&&<div role="alert" style={{color:'#ff9c9c'}}>{s.error}</div>}
   {notice&&<div role="status">{notice}</div>}
  </form>
 </main>;
}
