// Synthetic, backend-free shell around the real candidate components.
import React,{useMemo,useState} from "react";
import ReactDOM from "react-dom/client";
import FamilyAchievements from "../src/FamilyAchievements";
import {FamilyV5} from "../src/FamilyV5";
import {FamilyNavigation,MotywStyle} from "../src/FamilyAppearance";
import {MOTYWY} from "../src/familyAppearance.mjs";
import {ACHIEVEMENTS_TAB} from "../src/familyAchievements.mjs";
import arczi from "../public/static/family-identities/v2/emblematy/arczi.webp";
import bubu from "../public/static/family-identities/v2/emblematy/bubu.webp";
import szumi from "../public/static/family-identities/v2/emblematy/szumi.webp";
import krystian from "../public/static/family-identities/v2/emblematy/krystian.webp";
import joker from "../public/static/family-identities/v2/emblematy/joker.webp";
const SHA=__CANDIDATE_SHA__,DAY=86400000;
const NAMES=["Kruk","Iskra","Baron","Szeryf","Luna","Grom","Wolf","Tajga","Nowy","Bardzo Długi Nick Gracza"];
const roster=NAMES.map((nazwa,i)=>({id:i+1,nazwa,krag:[6,4,4,3,5,2,2,1,1,2][i]}));
const art=[arczi,bubu,szumi,krystian,joker];
const resolve=id=>art[id-1]?{emblem:{src:art[id-1],width:128,height:128}}:null;
function battles(count,end,seed,partial){
 return Array.from({length:count},(_,i)=>{
  const ts=end-(count-i)*DAY;
  return {id:seed+"-"+i,nazwa:["Wilki","Kobry","Czarne Kruki","Bardzo Długa Nazwa Gangu"][i%4]+" - Walka "+(i+1),data:ts,wygrana:partial===true&&i%5===0?undefined:(i+seed.length)%7!==0,wazna:i%3===0,
   gracze:NAMES.slice(0,8).map((nazwa,k)=>({nazwa,obrazenia:Math.round((1500-k*150)*(1+(i%4)*.12+i*.012+(k===3?i*.02:0)))*250000,bylNaWalce:(i+k)%(5+k)!==0||k<2,tarcze:(i+k)%3,poziom:100+k*7+i,poziomAkt:100+k*7+i,...(partial==="dup"?{duplikatOdczytu:true,konfliktOdczytu:k%2===0}:{}),...(partial===true&&(i+k)%4===0?{obrazeniaNiepewne:true}:{})}))};
 });
}
const talie=Array.from({length:12},(_,t)=>({id:"t"+t,nazwa:"Talia "+(t+1),numer:t+1,karty:Array.from({length:6},(_,k)=>({nazwa:"Karta "+(k+1)}))}));
const posiadane=Object.fromEntries(roster.flatMap((m,i)=>talie.flatMap((t,ti)=>t.karty.map((k,ki)=>[m.id+"_"+t.id+"_"+k.nazwa,ti<9-i||(ki<3&&ti<11-i)]))));
const now=Date.now();
const DATA={
 full:{walki:battles(47,now,"sezon",false),archive:[{data:now-60*DAY,sezon:"Poprzedni sezon",walki:battles(12,now-61*DAY,"stary",false)}]},
 dup:{walki:battles(30,now,"sezon","dup"),archive:[{data:now-40*DAY,sezon:"5.08.2026",walki:battles(20,now-41*DAY,"lato",false)},{data:now-80*DAY,sezon:"6.07.2026",walki:battles(31,now-81*DAY,"wiosna",false)}]},
 partial:{walki:battles(12,now,"sezon",true),archive:[]},
 empty:{walki:[],archive:[]}
};
function Tester(){
 const [role,setRole]=useState("Baron"),[kind,setKind]=useState("dup"),[theme,setTheme]=useState("gold"),[tab,setTab]=useState(ACHIEVEMENTS_TAB),[profile,setProfile]=useState(null);
 const admin=role==="admin",user={login:role,rola:admin?"admin":"czlonek"};
 const data=useMemo(()=>({...DATA[kind==="wait"?"empty":kind],roster,talie,posiadane,ready:kind!=="wait"}),[kind]);
 const tabs=[...(admin?[{id:"command",label:"♛ Command"}]:[]),{id:"dane",label:"📋 Dane gangu"},{id:ACHIEVEMENTS_TAB,label:"🏆 Osiągnięcia"},{id:"duplikaty",label:"🔄 Duplikaty"},{id:"aktywna",label:"📋 ROZPISKA"},{id:"walki",label:"🎯 Walki"},...(admin?[{id:"testy",label:"▦ Narzędzia"},{id:"generatory",label:"⚡ Generatory"}]:[])];
 const member=roster.find(m=>m.id===profile);
 return <div style={{height:"100dvh",display:"flex",flexDirection:"column",background:"var(--bg)",color:"var(--text)"}}>
  <MotywStyle motyw={MOTYWY[theme]} rozmiar="normalny"/>
  <div style={{flex:1,overflowY:"auto",overflowX:"hidden",minHeight:0}}>
   <details className="tester-bar"><summary>Tester · dane wymyślone · {SHA.slice(0,7)}</summary>
    <label>Kto ogląda<select aria-label="Kto ogląda" value={role} onChange={e=>{setRole(e.target.value);setProfile(null);}}><option value="Baron">Gracz Baron</option><option value="Nowy">Nowy gracz bez walk</option><option value="admin">Admin bez kartoteki</option></select></label>
    <label>Dane<select aria-label="Dane" value={kind} onChange={e=>setKind(e.target.value)}><option value="dup">Gracze na dwóch screenach (jak u Ciebie)</option><option value="full">Pełny sezon</option><option value="partial">Niepełne odczyty</option><option value="empty">Początek sezonu</option><option value="wait">Ładowanie danych</option></select></label>
    <label>Motyw<select aria-label="Motyw" value={theme} onChange={e=>setTheme(e.target.value)}>{Object.entries(MOTYWY).map(([id,m])=><option key={id} value={id}>{m.nazwa}</option>)}</select></label></details>
   <main className="gang-main-content" style={{padding:14,maxWidth:900,margin:"0 auto"}}>
    {member?<section aria-label="Kartoteka demo"><button type="button" className="tester-back" onClick={()=>setProfile(null)}>‹ Wróć do osiągnięć</button><p>Skrócona kartoteka: {member.nazwa}</p><FamilyV5 data={data} user={user} member={member}/></section>
    :tab===ACHIEVEMENTS_TAB?<FamilyAchievements key={role} data={data} user={user} resolveFamilyIdentity={resolve} onOpenProfile={setProfile}/>
    :<p>Ta zakładka nie jest częścią testera.</p>}
   </main>
  </div>
  <FamilyNavigation tabs={tabs} activeTab={tab} onSelect={id=>{setTab(id);setProfile(null);}} position="bottom"/>
 </div>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<Tester/>);
