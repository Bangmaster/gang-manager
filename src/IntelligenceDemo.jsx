import React,{useState,useMemo} from "react";
import RaportView from "./RaportView";
import PlayerProfile from "./PlayerProfile";
import {profileMember} from "./playerProfile.mjs";
import "./gangStyles.css";
export default function IntelligenceDemo(){
 const [role,setRole]=useState("admin"),[ready,setReady]=useState(true),[profile,setProfile]=useState(null);
 const isAdmin=role==="admin"||role==="zastepca";
 const data=useMemo(()=>{
  const now=Date.now(),date=n=>new Date(now-n*86400000).toISOString();
  const members=[{id:"a",nazwa:"ALFA",krag:1},{id:"b",nazwa:"BRAVO",krag:1},{id:"c",nazwa:"CHARLIE",krag:1},{id:"d",nazwa:"BardzoDługiNickTestowyBezSpacjiDoWeryfikacji",krag:1}];
  const battles=Array.from({length:6},(_,i)=>({id:"w"+i,data:date(6-i),nazwa:"Walka "+i,wazna:i<2,wygrana:true,gracze:[{nazwa:"ALFA",poziom:100+i,tarcze:0,bylNaWalce:i<2?false:true,obrazenia:100000},{nazwa:"BRAVO",poziom:100+i,tarcze:0,bylNaWalce:true,obrazenia:i<3?100000:60000},{nazwa:"CHARLIE",poziom:100+i,tarcze:0,bylNaWalce:true,obrazenia:i<3?100000:150000}]}));
  const history=Array.from({length:3},(_,i)=>({id:now-i*1000,idRozpiski:"s"+i,data:date(i+1),wymiany:[{od:"ALFA"},{od:"CHARLIE"}],potwierdzone:{ALFA:i===2,CHARLIE:true}}));
  return {members,battles,history};
 },[]);
 return <main style={{padding:8,boxSizing:"border-box",color:"#ddd",background:"#0b0c0e",minHeight:"100vh",maxWidth:760,margin:"auto","--accent":"#e6c27b","--muted":"#aaa","--text":"#ddd","--border":"#555","--card-solid":"#17171e"}}>
  <h1 style={{fontSize:21,color:"#e6c27b"}}>FAMILY · RAPORTY</h1><p style={{fontSize:12}}>INTELLIGENCE 1.0 · Izolowany podgląd, wyłącznie fikcyjne dane. Symulacja roli i gotowości nie zmienia produkcji.</p>
  <label>Rola demo <select aria-label="Rola demo" value={role} onChange={e=>{setRole(e.target.value);setProfile(null)}}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
  <button type="button" onClick={()=>setReady(v=>!v)}>Zmień gotowość danych</button>
  {isAdmin&&<RaportView czlonkowie={data.members} walki={data.battles} intelligenceEnabled={isAdmin} intelligenceReady={ready} historiaWymian={data.history} onOpenProfile={name=>setProfile(profileMember(data.members,name))}/>}
  {isAdmin&&profile&&<PlayerProfile member={profile} roster={data.members} walki={data.battles} historiaWymian={data.history} zalogowany={{rola:role,login:"Admin"}} onClose={()=>setProfile(null)}/>}
 </main>;
}

