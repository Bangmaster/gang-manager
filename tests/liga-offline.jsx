// Offline tester shell. Real WALKI, LIGA and COMMAND views, synthetic players, public league names from the game.
import React,{useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import WalkiView from "../src/WalkiView";
import CommandCenter from "../src/CommandCenter";
import {czytajLige,planImport,planPowiazania,przygotujImport} from "../src/liga.mjs";
import {warsawDay} from "../src/calendarEvents.mjs";
import "../src/gangStyles.css";
const T=[["✗13♥asian HEROES✗",26,442],["Spa®tans",24,404],["Blood☆Ravens",23,391],["P⭕rnZoo",21,358],["Family ❤️❤️",19,324],["©CosaNostra",17,289],["Trudnee Sprawy",15,254],["Два ствола",15,247],["GoodJob",11,189],["Синяки⚔️UA⚔️",10,179],["Happy☆Trip",8,134],["Ӈ Ƭ",5,82],["ROZTENTEGOWANI",5,72],["TeBo Team",4,89],["Polo",3,48],["koszmarnesprawy",2,33]];
const G={sezon:57,nazwaSezonu:"New Valhalla",dywizja:1};
const rank=(t,a,b)=>({typ:"ranking",...G,gangi:t.map(([nazwa,korony,punkty],i)=>({pozycja:i+1,nazwa,korony,punkty,nasz:i===4})).slice(a,b)});
const mecz=(dzien,rywal,srodek)=>({typ:"bitwy",...G,dzien,walki:[{lewy:rywal,prawy:"Family ❤️☐❤️☐",srodek,nasza:true}]});
const START=[rank(T,0,9),rank(T,7,16),mecz("28.12.2026","Spa®tans","17 - 0"),mecz("29.12.2026","GoodJob","2 - 15"),mecz("30.12.2026","Trudnee Sprawy","11:00"),mecz("31.12.2026","Два ствола","11:00"),mecz("01.01.2027","Polo","11:00"),mecz("02.01.2027","P⭕rnZoo","09:00")];
// Next upload, whatever pictures are chosen: one renamed gang and one unreadable number to correct.
const N=T.map(([n,k,p],i)=>[n,k+(i%2?0:1),p+(i%2?4:13)]);N[14]=["Bez Litości",4,61];N[1]=["Spa®tans",null,408];
const KOLEJNE=[rank(N,0,16)];
const nicki=["Orzeł","Bizon","Kowal","Wilk","Zorro","Rysiek"],gracze=(k)=>nicki.map((nazwa,i)=>({nazwa,poziom:2000+i*90+k,poziomAkt:2000+i*90+k,obrazenia:(6-i)*700000+k*1000,tarcze:i%3,bylNaWalce:i<5,statusAktywnosci:i<5?"mozliwa":"brak_oznak"}));
const sklad=nicki.map((nazwa,i)=>({id:i+1,nazwa}));
const WALKI=[["Trudnee Sprawy - Walka 14","2026-12-15",true],["13 - Walka 19","2026-12-21",false],["Tebo Team - Walka 20","2026-12-22",false],["Spartans - Walka 28","2026-12-28",false]].map(([nazwa,d,wygrana],k)=>({id:nazwa,nazwa,data:d+"T19:00:00Z",wygrana,wersjaAktywnosci:2,opoznienieAktywnosci:0,gracze:gracze(k)}));
let licznik=0;
window.fetch=async(url,o)=>{
 const p=JSON.parse(o.body).prompt,v=/RANKING ligi/.test(p)?KOLEJNE[licznik++%KOLEJNE.length]:{gracze:gracze(9).map((g,i)=>({miejsce:i+1,...g}))};
 await new Promise(r=>setTimeout(r,500));
 return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(v)}]}}]})};
};
const THEMES={Gold:{},Cyberpunk:{"--family-panel":"#0a1020","--family-surface":"#14224a","--family-line":"#2f6bb0","--family-tone":"#7fe3ff","--family-muted":"#9db4d6","--family-ink":"#eaf4ff"}};
const poczatek=()=>planImport(null,{...przygotujImport(czytajLige(null),START,"2026-12-29"),koniec:"2027-01-02"},1);
function App(){
 const [rola,setRola]=useState("admin"),[widok,setWidok]=useState("walki"),[start,setStart]=useState(true),[motyw,setMotyw]=useState("Gold"),[klucz,setKlucz]=useState(0);
 const dok=useRef(null);if(!dok.current)dok.current=poczatek();
 const sluch=useRef(new Set()),[walki,setWalki]=useState(WALKI);
 const subscribe=useMemo(()=>cb=>{const f=()=>cb(czytajLige(dok.current),true);sluch.current.add(f);f();return()=>sluch.current.delete(f);},[]);
 const zapisz=async r=>{dok.current=r.akcja?planPowiazania(dok.current,r):planImport(dok.current,r,Date.now());sluch.current.forEach(f=>f());return true;};
 const admin=rola!=="czlonek";
 return <div className="demo" style={{"--accent":"#ffd700",...THEMES[motyw]}}>
  <div className="demo-pasek"><b>TESTER LIGI</b><span>Dane tylko w tej karcie, {warsawDay()}</span>
   <select aria-label="Rola" value={rola} onChange={e=>{setRola(e.target.value);setWidok("walki");setKlucz(k=>k+1);}}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select>
   <select aria-label="Motyw" value={motyw} onChange={e=>setMotyw(e.target.value)}>{Object.keys(THEMES).map(m=><option key={m}>{m}</option>)}</select>
   {admin&&<button type="button" onClick={()=>{setStart(false);setWidok(v=>v==="walki"?"command":"walki");}}>{widok==="walki"?"Pokaż COMMAND":"Pokaż WALKI"}</button>}
   <button type="button" onClick={()=>{dok.current=poczatek();licznik=0;setWalki(WALKI);setKlucz(k=>k+1);sluch.current.forEach(f=>f());}}>Od nowa</button></div>
  {widok==="command"&&admin?<CommandCenter user={{rola}} data={{walki,czlonkowie:sklad}} history={[]} statusOnline={{}} gangReady historyReady subscribeLiga={subscribe} onNavigate={(t,s)=>{if(t==="walki"){setStart(s==="liga");setWidok("walki");}}}/>
  :<WalkiView key={rola+klucz} czlonkowie={sklad} walki={walki} isAdmin={admin} initialLiga={start} subscribeLiga={subscribe} zapiszLige={zapisz} backupWalki={async()=>true} zapiszWalki={async w=>{setWalki(w);return true;}} dodajWalke={async w=>{setWalki(o=>[...o,w]);return true;}}/>}
 </div>;
}
createRoot(document.getElementById("root")).render(<App/>);
