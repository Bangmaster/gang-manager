// Offline tester shell. Real WALKI, LIGA and COMMAND views, synthetic players, public league names from the game.
import React,{useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import WalkiView from "../src/WalkiView";
import CommandCenter from "../src/CommandCenter";
import {czytajLige,planImport,planPowiazania,przygotujImport} from "../src/liga.mjs";
import {warsawDay,shiftDay} from "../src/calendarEvents.mjs";
import "../src/gangStyles.css";
const ART=window.__ART,podmien=e=>{if(e.nodeType!==1)return;for(const n of [e,...e.querySelectorAll("img,[style]")]){const s=n.tagName==="IMG"&&n.getAttribute("src");if(s&&ART[s])n.src=ART[s];const st=n.getAttribute("style");if(st&&st.includes("/static/"))n.setAttribute("style",st.replace(/\/static\/[\w/.-]+\.webp/g,m=>ART[m]||m));}};
new MutationObserver(z=>z.forEach(x=>{if(x.type==="attributes")podmien(x.target);else x.addedNodes.forEach(podmien);})).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["src","style"]});
const T=[["✗13♥asian HEROES✗",26,442],["Spa®tans",24,404],["Blood☆Ravens",23,391],["P⭕rnZoo",21,358],["Family ❤️❤️",19,324],["©CosaNostra",17,289],["Trudnee Sprawy",15,254],["Два ствола",15,247],["GoodJob",11,189],["Синяки⚔️UA⚔️",10,179],["Happy☆Trip",8,134],["Ӈ Ƭ",5,82],["ROZTENTEGOWANI",5,72],["TeBo Team",4,89],["Polo",3,48],["koszmarnesprawy",2,33]];
const G={sezon:57,nazwaSezonu:"New Valhalla",dywizja:1};
const rank=(t,a,b)=>({typ:"ranking",...G,gangi:t.map(([nazwa,korony,punkty],i)=>({pozycja:i+1,nazwa,korony,punkty,nasz:i===4})).slice(a,b)});
const mecz=(dzien,rywal,srodek)=>({typ:"bitwy",...G,dzien,walki:[{lewy:rywal,prawy:"Family ❤️☐❤️☐",srodek,nasza:true}]});
const START=[rank(T,0,9),rank(T,7,16),mecz("28.12.2026","Spa®tans","17 - 0"),mecz("29.12.2026","GoodJob","2 - 15"),mecz("30.12.2026","Trudnee Sprawy","0 - 17"),mecz("31.12.2026","Два ствола","11 - 6"),mecz("01.01.2027","Polo","3 - 14"),mecz("02.01.2027","P⭕rnZoo","09:00")];
// Synthetic players. Upload 1: the gang we have just fought. Upload 2: tomorrow's opponent with one unreadable number and a changed nick.
const ZA=[["★Alfa2★",1131,"29,36M"],["WP™Bravo",2457,"8,85M"],["WP™Cezar",2257,"3,07M"],["Delta",2738,"1,93M"],["Echo",1380,"1,37M"],["ⱤØBERT",1484,"908,68k"],["Gamma",2094,"761,53k"],["Hektor",1535,"625,6k"],["Iwan",1476,"588,18k"],["Młody",1453,"34,28k"],["Kordian",1883,"31,57k"],["Lew♥",1956,"14,33k"],["Mars☠️®",1476,"10,98k"],["Neon",1413,"10,48k"],["Oskar",1156,"8 727"],["Pirat",3164,"7 467"],["Rysiek",2511,"2 482"],["☆彡Sokół彡☆",2019,"2 015"],["Tytan",1559,"1 528"],["Wiktor",1136,"1 135"]];
const ZB=["♛Królik♛","Bestia","Cichy","Dynamit","Fryderyk","Grubas","Igła","Jastrząb","Kosa","Łysy","Młotek","Nóż","Ogień","Piorun","Rekin","Szpila","Taran","Uszaty","Wampir","Zgred"].map((n,i)=>[n,2900-i*61,(21-i)/2+"M"]);
const ZB2=ZB.map(([n,l,d],i)=>[i===5?"Grubas_PL":n,l+(i%3?14:31),i===7?"7,xM":(23-i)/2+"M"]);
const k=t=>(t.reduce((a,g)=>a+g[1],0)/1000).toFixed(2).replace(".",",")+"k";
const zwiad=(t,rywal,z,moc,wynik)=>({typ:"obrazenia",lewy:{nazwa:z,moc},prawy:{nazwa:rywal,moc:k(t)},wynik,strona:"prawa",gracze:t.map(([nick,poziom,obrazenia],i)=>({miejsce:i+1,nick,poziom,obrazenia}))});
// Season 58: known gangs, one similar name, one renamed gang and a few new ones. All numbers are invented.
const T58=["Blood☆Ravens","Trudnee Sprawy","Два ствола PL","GoodJob","Family ❤️❤️","Spa®tans","Bez Litości","Nocna Zmiana","TeBo Team","Zimne Łokcie"].map(n=>[n,0,0]);
const S58={sezon:58,nazwaSezonu:"Tester",dywizja:1,koniec:"29d 3g"};
const jutroPl=()=>{const [r,m,d]=shiftDay(warsawDay(),1).split("-");return d+"."+m+"."+r;};
const KOLEJNE=[()=>({...rank(T58,0,10),...S58}),()=>({...mecz(jutroPl(),"Trudnee Sprawy","11:00"),...S58}),()=>zwiad(ZA.map(([n,l,d],i)=>[i===5?"RobertPL":n,l+35,i?d:"31M"]),"Trudnee Sprawy","GoodJob","33,4k","9 - 8")];
const nicki=["Orzeł","Bizon","Kowal","Wilk","Zorro","Rysiek"],gracze=(k)=>nicki.map((nazwa,i)=>({nazwa,poziom:2000+i*90+k,poziomAkt:2000+i*90+k,obrazenia:(6-i)*700000+k*1000,tarcze:i%3,bylNaWalce:i<5,statusAktywnosci:i<5?"mozliwa":"brak_oznak"}));
const sklad=nicki.map((nazwa,i)=>({id:i+1,nazwa}));
const WALKI=[["Trudnee Sprawy - Walka 14","2026-12-15",true],["13 - Walka 19","2026-12-21",false],["Tebo Team - Walka 20","2026-12-22",false],["Spartans - Walka 28","2026-12-28",false]].map(([nazwa,d,wygrana],k)=>({id:nazwa,nazwa,data:d+"T19:00:00Z",wygrana,wersjaAktywnosci:2,opoznienieAktywnosci:0,gracze:gracze(k)}));
let licznik=0;
window.fetch=async(url,o)=>{
 const p=JSON.parse(o.body).prompt,v=/RANKING ligi/.test(p)?KOLEJNE[licznik++%KOLEJNE.length]():{gracze:gracze(9).map((g,i)=>({miejsce:i+1,...g}))};
 await new Promise(r=>setTimeout(r,500));
 return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(v)}]}}]})};
};
const THEMES={Gold:{},Cyberpunk:{"--family-panel":"#0a1020","--family-surface":"#14224a","--family-line":"#2f6bb0","--family-tone":"#7fe3ff","--family-muted":"#9db4d6","--family-ink":"#eaf4ff"}};
const poczatek=()=>{let l=planImport(null,{...przygotujImport(czytajLige(null),START,"2027-01-01"),koniec:"2027-01-02"},Date.parse("2026-12-29T20:00:00Z"));
 l=planImport(l,przygotujImport(l,[zwiad(ZA,"Trudnee Sprawy","Family ❤️☐❤️☐","43,98k","17 - 0")],"2026-12-30"),2);
 return planImport(l,przygotujImport(l,[zwiad(ZB,"Два ствола","GoodJob","33,4k","9 - 8")],"2026-12-31"),2);};
const RESET={sezon:"2.01.2027",data:Date.parse("2027-01-02T15:30:00Z")};
function App(){
 const [rola,setRola]=useState("admin"),[widok,setWidok]=useState("walki"),[start,setStart]=useState(true),[motyw,setMotyw]=useState("Gold"),[klucz,setKlucz]=useState(0);
 const dok=useRef(null);if(!dok.current)dok.current=poczatek();
 const sluch=useRef(new Set()),[walki,setWalki]=useState(WALKI),[archiwum,setArchiwum]=useState([]);
 const subscribe=useMemo(()=>cb=>{const f=()=>cb(czytajLige(dok.current),true);sluch.current.add(f);f();return()=>sluch.current.delete(f);},[]);
 const zapisz=async r=>{dok.current=r.akcja?planPowiazania(dok.current,r):planImport(dok.current,r,Date.now());sluch.current.forEach(f=>f());return true;};
 const admin=rola!=="czlonek";
 return <div className="demo" style={{"--accent":"#ffd700",...THEMES[motyw]}}>
  <div className="demo-pasek"><b>TESTER LIGI</b><span>Dane tylko w tej karcie, {warsawDay()}</span>
   <select aria-label="Rola" value={rola} onChange={e=>{setRola(e.target.value);setWidok("walki");setKlucz(k=>k+1);}}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select>
   <select aria-label="Motyw" value={motyw} onChange={e=>setMotyw(e.target.value)}>{Object.keys(THEMES).map(m=><option key={m}>{m}</option>)}</select>
   {admin&&<button type="button" onClick={()=>{setStart(false);setWidok(v=>v==="walki"?"command":"walki");}}>{widok==="walki"?"Pokaż COMMAND":"Pokaż WALKI"}</button>}
   {!archiwum.length&&<button type="button" onClick={()=>{setArchiwum([{...RESET,walki}]);setWalki([]);}}>1. Zrób reset sezonu</button>}
   <button type="button" onClick={()=>{dok.current=poczatek();licznik=0;setArchiwum([]);setWalki(WALKI);setKlucz(k=>k+1);sluch.current.forEach(f=>f());}}>Od nowa</button></div>
  {widok==="command"&&admin?<CommandCenter user={{rola}} data={{walki,archiwumWalk:archiwum,czlonkowie:sklad}} history={[]} statusOnline={{}} gangReady historyReady subscribeLiga={subscribe} onNavigate={(t,s)=>{if(t==="walki"){setStart(s==="liga");setWidok("walki");}}}/>
  :<WalkiView key={rola+klucz} czlonkowie={sklad} walki={walki} archiwumWalk={archiwum} isAdmin={admin} initialLiga={start} subscribeLiga={subscribe} zapiszLige={zapisz} backupWalki={async()=>true} zapiszWalki={async w=>{setWalki(w);return true;}} dodajWalke={async w=>{setWalki(o=>[...o,w]);return true;}}/>}
 </div>;
}
createRoot(document.getElementById("root")).render(<App/>);
