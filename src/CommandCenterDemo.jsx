import React,{useState,useMemo} from "react";
import CommandCenter from "./CommandCenter";
import {commandLeader,commandStartTab} from "./commandCenter.mjs";
import {AdminDashboard} from "./App";
import RaportView from "./RaportView";
import WalkiView from "./WalkiView";
import PlayerProfile from "./PlayerProfile";
import {profileMember} from "./playerProfile.mjs";
import "./gangStyles.css";
export default function CommandCenterDemo(){
 const [role,setRole]=useState("admin"),[ready,setReady]=useState(true),[profile,setProfile]=useState(null),[route,setRoute]=useState(["command"]);
 const user={rola:role,login:"Dowódca testowy"},isAdmin=commandLeader(user);
 const data=useMemo(()=>{const now=Date.now();return {czlonkowie:[{id:"a",nazwa:"ALFA",krag:1},{id:"b",nazwa:"BRAVO",krag:1},{id:"c",nazwa:"BardzoDługiNickBezSpacjiDoTestuDowodzenia",krag:1}],walki:[{id:"w1",nazwa:"Ważna walka DEMO",data:new Date(now-86400000).toISOString(),wazna:true,wygrana:true,gracze:[{nazwa:"ALFA",bylNaWalce:null,obrazenia:1000,poziom:100,tarcze:0},{nazwa:"BRAVO",bylNaWalce:"U",obrazenia:2000,poziom:100,tarcze:0}]}],talie:[{id:"d",numer:1,nazwa:"Talia demo",karty:[{nazwa:"Karta demo",typ:"złota"}]}],posiadane:{"a_d_Karta demo":true},duplikaty:{},aktywnaWymiana:{idRozpiski:"demo",data:new Date(now-1000).toISOString(),wymiany:[{od:"ALFA"},{od:"BRAVO"}],potwierdzone:{ALFA:true}}};},[]);
 const [tab,sub,battleId]=route;
 return <main style={{padding:8,background:"#0b0c0e",minHeight:"100vh",color:"#ddd","--accent":"#e6c27b","--text":"#ddd","--muted":"#aaa","--border":"#57451c","--card":"#17171e","--card-solid":"#17171e"}}>
 <p style={{fontSize:12,color:"#e6c27b"}}>PREVIEW · wyłącznie fikcyjne dane. Symulacja nawigacji i ról; zapisy zablokowane.</p>
 <label>Rola demo <select aria-label="Rola demo" value={role} onChange={e=>{const r=e.target.value;setRole(r);setProfile(null);setRoute([commandStartTab({rola:r},data.aktywnaWymiana)])}}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select></label>
 <button type="button" onClick={()=>setReady(v=>!v)}>Zmień gotowość danych</button>
 {isAdmin&&<button type="button" onClick={()=>setRoute(["command"])}>Wróć do centrum</button>}
 <output data-testid="command-route">{route.join("|")}</output>
 {tab==="command"&&<CommandCenter user={user} data={data} history={[]} statusOnline={{ALFA:Date.now()-1000}} gangReady={ready} historyReady={ready} onNavigate={(...args)=>setRoute(args)} onOpenProfile={name=>setProfile(profileMember(data.czlonkowie,name))}>{ready?<AdminDashboard dane={data} talie={data.talie} historiaWymian={[]} statusOnline={{ALFA:Date.now()-1000}} walki={data.walki}/>:<p>Statystyki szczegółowe oczekują na synchronizację.</p>}</CommandCenter>}
 {tab==="raport"&&isAdmin&&<RaportView initialIntelligenceOpen={sub==="intelligence"} intelligenceEnabled intelligenceReady={ready} czlonkowie={data.czlonkowie} walki={data.walki} talie={data.talie} posiadane={data.posiadane} />}
 {tab==="walki"&&<WalkiView initialHistory={sub==="history"} initialBattleId={battleId} czlonkowie={data.czlonkowie} walki={data.walki} isAdmin={isAdmin} zapiszWalki={()=>{throw Error("Demo read only")}}/>}
 {!(["command","raport","walki"].includes(tab))&&<section style={{padding:14,border:"1px solid #57451c",marginTop:12}}><h3>Symulacja przejścia: {({aktywna:"Rozpiska",gangi:"Gangi",czlonkowie:"Członkowie",testy:sub==="kalendarz"?"Kalendarz":sub==="push"?"Ogłoszenia":"Testy",wynikV4:"Generator V4",dane:"Dane gangu"})[tab]||tab}</h3><p>Ten ekran nie jest połączony z Firebase. Skrót w produkcji otworzy istniejący moduł.</p></section>}
 {profile&&isAdmin&&<PlayerProfile member={profile} roster={data.czlonkowie} walki={data.walki} historiaWymian={[]} talie={data.talie} posiadane={data.posiadane} zalogowany={user} onClose={()=>setProfile(null)}/>}
 </main>;
}
