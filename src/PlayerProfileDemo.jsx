import React,{useState} from "react";
import {DaneView} from "./App";
import WalkiView from "./WalkiView";
import PlayerProfile from "./PlayerProfile";
import {profileMember} from "./playerProfile.mjs";
const initial=[{id:1,nazwa:"VITO",krag:3,kragEvent:2},{id:2,nazwa:"LUNA",krag:1,kragEvent:6},{id:3,nazwa:"BardzoDługiNickTestowyBezSpacji",krag:6,kragEvent:1}];
const cards=Array.from({length:9},(_,i)=>({nazwa:"Karta "+(i+1),typ:i%2?"diamentowa":"złota"}));
const decks=Array.from({length:15},(_,i)=>({id:"d"+i,numer:i+1,nazwa:"Talia "+(i+1),karty:cards,nagroda_amunicja:500,nagroda_amunicja_k3:1000}));
const eventDecks=[{...decks[0],id:"ev0"}];
const owned=Object.fromEntries(decks.flatMap((d,i)=>cards.filter((_,j)=>i*9+j<112).map(k=>["1_"+d.id+"_"+k.nazwa,true])));
const battles=Array.from({length:7},(_,i)=>({id:"w"+i,data:new Date(Date.UTC(2026,11,i+1)).toISOString(),nazwa:"Rywal "+(i+1),wygrana:i!==2,gracze:[{nazwa:"VITO",poziom:826+i*4,obrazenia:2300000+i*120000,tarcze:i,bylNaWalce:i===2?"U":true},{nazwa:"LUNA",poziom:700+i,obrazenia:800000,tarcze:0,bylNaWalce:i===6?false:null}]}));
const exchanges=Array.from({length:5},(_,i)=>({id:i+1,idRozpiski:"r"+i,wymiany:[{od:"VITO",do:"LUNA"}],potwierdzone:{VITO:i<4}}));
export default function PlayerProfileDemo(){
 const [members,setMembers]=useState(initial),[tab,setTab]=useState("dane"),[event,setEvent]=useState(false),[profile,setProfile]=useState(null),[role,setRole]=useState("admin"),[writes,setWrites]=useState(0);
 const member=profile?members.find(c=>c.id===profile.id):null;
 const roster=event?members.map(c=>({...c,krag:c.kragEvent||1})):members;
 const save=(field,next)=>{if(role==="czlonek"||field!=="czlonkowie")throw Error("Invalid demo write");setMembers(next);setWrites(n=>n+1);};
 const noWrite=()=>{throw Error("Demo: zapis kart wyłączony");};
 return <main style={{background:"#0b0c0e",minHeight:"100vh",color:"#eee",padding:8,boxSizing:"border-box",maxWidth:760,margin:"auto","--accent":"#e6c27b","--text":"#ddd","--border":"#57451c","--card":"#17171e","--card-solid":"#17171e","--muted":"#aaa"}}>
 <h1 style={{color:"#e6c27b",fontSize:21}}>FAMILY · PLAYER PROFILE 1.0</h1><p>Izolowany podgląd · wyłącznie fikcyjne dane. Zmiany kręgu tylko w pamięci.</p>
 <div style={{display:"flex",gap:6,flexWrap:"wrap",marginBottom:10}}><button className="pp-open" onClick={()=>setTab("dane")}>DANE</button><button className="pp-open" onClick={()=>setTab("walki")}>WALKI</button><button className="pp-open" onClick={()=>setEvent(v=>!v)}>{event?"EVENT":"GŁÓWNE"}</button><label>Rola demo <select aria-label="Rola demo" value={role} onChange={e=>setRole(e.target.value)}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label></div>
 <output hidden data-testid="profile-writes">{writes}</output>
 {tab==="dane"?<DaneView talie={event?eventDecks:decks} czlonkowie={roster} czlonkowieOryg={members} typWymiany={event?"event":"złote"} posiadane={event?{}:owned} duplikaty={{}} zalogowany={{rola:"czlonek",login:"VITO"}} zapiszKarte={noWrite} onOpenProfile={id=>setProfile({id,event})}/>:<WalkiView czlonkowie={members} walki={battles} isAdmin={false} onOpenProfile={name=>{const c=profileMember(members,name);if(c)setProfile({id:c.id,event:false});}}/>}
 {member&&<PlayerProfile key={String(member.id)+profile.event} member={member} roster={members} event={profile.event} talie={profile.event?eventDecks:decks} posiadane={profile.event?{}:owned} duplikaty={{}} walki={battles} historiaWymian={exchanges} zalogowany={{rola:role,login:"VITO"}} zapiszStrukture={save} onClose={()=>setProfile(null)}/>}
 </main>;
}
