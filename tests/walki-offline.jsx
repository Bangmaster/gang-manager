// Offline tester shell. Real WALKI, LIGA and COMMAND views, synthetic players, public league names from the game.
import React,{useMemo,useRef,useState} from "react";
import {createRoot} from "react-dom/client";
import WalkiView from "../src/WalkiView";
import CommandCenter from "../src/CommandCenter";
import {czytajLige,planImport,planPowiazania,przygotujImport} from "../src/liga.mjs";
import {warsawDay} from "../src/calendarEvents.mjs";
import {MotywStyle} from "../src/FamilyAppearance";
import {MOTYWY} from "../src/familyAppearance.mjs";
import {IDENTITY_FIELD} from "../src/familyIdentities.mjs";
import {createWarIdentityVisualResolver,warIdentityVersion} from "../src/warIdentityVisual.mjs";
import "../src/gangStyles.css";
// Swap app image paths for the embedded copies before the browser asks for them.
const ART=window.__ART,podmien=e=>{if(e.nodeType!==1)return;for(const n of [e,...e.querySelectorAll("img,[style]")]){const s=n.tagName==="IMG"&&n.getAttribute("src");if(s&&ART[s])n.src=ART[s];const st=n.getAttribute("style");if(st&&st.includes("/static/"))n.setAttribute("style",st.replace(/\/static\/[\w/.-]+\.webp/g,m=>ART[m]||m));}};
new MutationObserver(z=>z.forEach(x=>{if(x.type==="attributes")podmien(x.target);else x.addedNodes.forEach(podmien);})).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["src","style"]});
const T=[["✗13♥asian HEROES✗",26,442],["Spa®tans",24,404],["Blood☆Ravens",23,391],["P⭕rnZoo",21,358],["Family ❤️❤️",19,324],["©CosaNostra",17,289],["Trudnee Sprawy",15,254],["Два ствола",15,247],["GoodJob",11,189],["Синяки⚔️UA⚔️",10,179],["Happy☆Trip",8,134],["Ӈ Ƭ",5,82],["ROZTENTEGOWANI",5,72],["TeBo Team",4,89],["Polo",3,48],["koszmarnesprawy",2,33]];
const G={sezon:57,nazwaSezonu:"New Valhalla",dywizja:1};
const rank=(t,a,b)=>({typ:"ranking",...G,gangi:t.map(([nazwa,korony,punkty],i)=>({pozycja:i+1,nazwa,korony,punkty,nasz:i===4})).slice(a,b)});
const mecz=(dzien,rywal,srodek)=>({typ:"bitwy",...G,dzien,walki:[{lewy:rywal,prawy:"Family ❤️☐❤️☐",srodek,nasza:true}]});
const START=[rank(T,0,9),rank(T,7,16),mecz("28.12.2026","Spa®tans","17 - 0"),mecz("29.12.2026","GoodJob","2 - 15"),mecz("30.12.2026","Trudnee Sprawy","0 - 17"),mecz("31.12.2026","Два ствола","11:00"),mecz("01.01.2027","Polo","11:00"),mecz("02.01.2027","P⭕rnZoo","09:00")];
// Synthetic players. Upload 1: the gang we have just fought. Upload 2: tomorrow's opponent with one unreadable number and a changed nick.
const ZA=[["★Alfa2★",1131,"29,36M"],["WP™Bravo",2457,"8,85M"],["WP™Cezar",2257,"3,07M"],["Delta",2738,"1,93M"],["Echo",1380,"1,37M"],["ⱤØBERT",1484,"908,68k"],["Gamma",2094,"761,53k"],["Hektor",1535,"625,6k"],["Iwan",1476,"588,18k"],["Młody",1453,"34,28k"],["Kordian",1883,"31,57k"],["Lew♥",1956,"14,33k"],["Mars☠️®",1476,"10,98k"],["Neon",1413,"10,48k"],["Oskar",1156,"8 727"],["Pirat",3164,"7 467"],["Rysiek",2511,"2 482"],["☆彡Sokół彡☆",2019,"2 015"],["Tytan",1559,"1 528"],["Wiktor",1136,"1 135"]];
const ZB=["♛Królik♛","Bestia","Cichy","Dynamit","Fryderyk","Grubas","Igła","Jastrząb","Kosa","Łysy","Młotek","Nóż","Ogień","Piorun","Rekin","Szpila","Taran","Uszaty","Wampir","Zgred"].map((n,i)=>[n,2900-i*61,(21-i)/2+"M"]);
const ZB2=ZB.map(([n,l,d],i)=>[i===5?"Grubas_PL":n,l+(i%3?14:31),i===7?"7,xM":(23-i)/2+"M"]);
const k=t=>(t.reduce((a,g)=>a+g[1],0)/1000).toFixed(2).replace(".",",")+"k";
const zwiad=(t,rywal,z,moc,wynik)=>({typ:"obrazenia",lewy:{nazwa:z,moc},prawy:{nazwa:rywal,moc:k(t)},wynik,strona:"prawa",gracze:t.map(([nick,poziom,obrazenia],i)=>({miejsce:i+1,nick,poziom,obrazenia}))});
const KOLEJNE=[zwiad(ZA,"Trudnee Sprawy","Family ❤️☐❤️☐","43,98k","17 - 0"),zwiad(ZB2,"Два ствола","Polo","30,1k","6 - 11")];
const KLUCZE=["krystian","bangmasta","ponton","kasia","zielu","szumi"],nicki=["Orzeł","Bizon","Kowal","Wilk","Zorro","Rysiek","Sowa","Żbik"];
const sklad=nicki.map((nazwa,i)=>({id:i+1,nazwa,...(KLUCZE[i]?{[IDENTITY_FIELD]:{version:1,approved:true,memberId:String(i+1),assetKey:KLUCZE[i],restoreRevision:null}}:{})}));
// A different player leads each battle, so different art shows up while unfolding.
const gracze=(k)=>nicki.map((nazwa,i)=>{const m=(i+k)%nicki.length;return {nazwa,poziom:2000+i*90+k*3,poziomAkt:2000+i*90+k*3,obrazenia:Math.round((9-m)**2*910000+k*31000+i*777),tarcze:i%3,bylNaWalce:m<6?true:m===6?"U":false,statusAktywnosci:m<6?"mozliwa":"brak_oznak"};}).sort((a,b)=>b.obrazenia-a.obrazenia);
const RYWALE=["Trudnee Sprawy","GoodJob","Spa®tans","CosaNostra","Polo","Два ствола","TeBo Team","Happy☆Trip","P⭕rnZoo","Blood☆Ravens","Синяки⚔️UA⚔️","koszmarnesprawy","BardzoDługaNazwaGanguBezSpacji","Ӈ Ƭ"];
const WALKI=RYWALE.map((r,k)=>({id:"w"+(30-k),nazwa:r+" - Walka "+(30-k),data:"2026-12-"+String(30-k).padStart(2,"0")+"T19:00:00Z",wygrana:k===7?null:k%4!==2,wazna:k===2||k===9,wersjaAktywnosci:2,opoznienieAktywnosci:5,gracze:gracze(k)}));
const ARCHIWUM=[{sezon:"Sezon 56",data:Date.parse("2026-12-04"),walki:WALKI.slice(3,9).map(w=>({...w,data:w.data.replace("-12-","-11-")}))},{sezon:"Sezon 55",data:Date.parse("2026-11-04"),walki:WALKI.slice(5,12).map(w=>({...w,data:w.data.replace("-12-","-10-")}))}];
let licznik=0;
window.fetch=async(url,o)=>{
 const p=JSON.parse(o.body).prompt,v=/RANKING ligi/.test(p)?KOLEJNE[licznik++%KOLEJNE.length]:/"czlonkowie"/.test(p)?{czlonkowie:gracze(14).map((g,i)=>({miejsce:i+1,nazwa:g.nazwa,poziom:g.poziom,minutTemu:i<6?12:90}))}:{gracze:gracze(14).map((g,i)=>({miejsce:i+1,nazwa:g.nazwa,poziom:g.poziom,obrazenia:g.obrazenia,tarcze:g.tarcze}))};
 await new Promise(r=>setTimeout(r,500));
 return {ok:true,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify(v)}]}}]})};
};
const poczatek=()=>{const l=planImport(null,{...przygotujImport(czytajLige(null),START,"2026-12-29"),koniec:"2027-01-02"},1);return planImport(l,przygotujImport(l,[zwiad(ZB,"Два ствола","GoodJob","33,4k","9 - 8")],"2026-12-19"),2);};
function App(){
 const [rola,setRola]=useState("admin"),[widok,setWidok]=useState("walki"),[start,setStart]=useState(false),[motyw,setMotyw]=useState("gold"),[klucz,setKlucz]=useState(0);
 const dok=useRef(null);if(!dok.current)dok.current=poczatek();
 const sluch=useRef(new Set()),[walki,setWalki]=useState(WALKI);
 const subscribe=useMemo(()=>cb=>{const f=()=>cb(czytajLige(dok.current),true);sluch.current.add(f);f();return()=>sluch.current.delete(f);},[]);
 const zapisz=async r=>{dok.current=r.akcja?planPowiazania(dok.current,r):planImport(dok.current,r,Date.now());sluch.current.forEach(f=>f());return true;};
 const admin=rola!=="czlonek";
 const wizual=useMemo(()=>createWarIdentityVisualResolver({data:{czlonkowie:sklad,walki},ready:true,proofs:walki.flatMap(w=>w.gracze.filter(g=>sklad.find(m=>m.nazwa===g.nazwa)?.[IDENTITY_FIELD]).map(g=>({version:1,approved:true,battleId:w.id,memberId:String(sklad.find(m=>m.nazwa===g.nazwa).id),restoreRevision:null,battleVersion:warIdentityVersion(w),rowVersion:warIdentityVersion(g)})))}),[walki]);
 return <div className="demo gang-main-content"><MotywStyle motyw={MOTYWY[motyw]} rozmiar="normalny"/>
  <div className="demo-pasek"><b>TESTER WALK</b><span>Dane tylko w tej karcie, {warsawDay()}</span>
   <select aria-label="Rola" value={rola} onChange={e=>{setRola(e.target.value);setWidok("walki");setKlucz(k=>k+1);}}><option value="admin">Admin</option><option value="zastepca">Zastępca</option><option value="czlonek">Członek</option></select>
   <select aria-label="Motyw" value={motyw} onChange={e=>setMotyw(e.target.value)}>{Object.keys(MOTYWY).map(m=><option key={m} value={m}>{MOTYWY[m].nazwa||m}</option>)}</select>
   {admin&&<button type="button" onClick={()=>{setStart(false);setWidok(v=>v==="walki"?"command":"walki");}}>{widok==="walki"?"Pokaż COMMAND":"Pokaż WALKI"}</button>}
   <button type="button" onClick={()=>{dok.current=poczatek();licznik=0;setWalki(WALKI);setKlucz(k=>k+1);sluch.current.forEach(f=>f());}}>Od nowa</button></div>
  {widok==="command"&&admin?<CommandCenter user={{rola}} data={{walki,czlonkowie:sklad}} history={[]} statusOnline={{}} gangReady historyReady subscribeLiga={subscribe} onNavigate={(t,s)=>{if(t==="walki"){setStart(s==="liga");setWidok("walki");}}}/>
  :<WalkiView key={rola+klucz} czlonkowie={sklad} walki={walki} isAdmin={admin} initialLiga={start} initialHistory identityVisual={wizual} archiwumWalk={ARCHIWUM} levelReady subscribeLiga={subscribe} zapiszLige={zapisz} backupWalki={async()=>true} zapiszWalki={async w=>{setWalki(w);return true;}} dodajWalke={async w=>{setWalki(o=>[...o,w]);return true;}}/>}
 </div>;
}
createRoot(document.getElementById("root")).render(<App/>);
