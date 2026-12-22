import React from "react";
import {createRoot} from "react-dom/client";
import GangiDualView from "../src/GangiDualView";
const names=["FAMILY","NIGHT WOLVES","IRON CREW","BLACK DRAGONS","RED STARS","NEON CITY","GOLDEN OAK","STORM RIDERS","BLUE HAWKS","WILD CARDS","PHOENIX"];
const dates=["2026-12-01","2026-12-07","2026-12-13","2026-12-21"];
const sample=(shift=0)=>Object.fromEntries(names.map((n,i)=>{
 const id=i===0?"fam":"r"+i;
 const snapshoty=dates.map((data,j)=>{
  const gracze=Array.from({length:20},(_,k)=>({m:k+1,n:"Demo "+(k+1),l:Math.round(1500+i*25-k*35+j*(9+((i*7+shift)%23))+(j===2&&i%3===0?12:0))}));
  const moc=gracze.reduce((sum,g)=>sum+g.l,0);
  return {data,ts:Date.parse(data+"T12:00:00Z"),gracze,moc,mocZLvl:moc,liczba:20,dywizja:1};
 });
 return [id,{id,nazwa:n,nasz:i===0,snapshoty}];
}));
const old=sample(4),modern=sample(11);
const blocked=async()=>{throw Error("Zapis, OCR i kopie są wyłączone w testerze offline.");};
const adapter=(id,data)=>({
 seasons:cb=>{cb({aktywny:id,historia:[]});return ()=>{};},
 season:(season,archived,cb)=>{cb(!archived&&season===id?data:{});return ()=>{};},
 save:blocked,remove:blocked,reset:blocked,export:blocked,import:blocked,decision:blocked
});
const classicSubscriptions=adapter("demo-classic",old),subscriptions=adapter("demo-new",modern);
createRoot(document.getElementById("root")).render(<main className="demo-shell">
 <header className="demo-header"><strong>🛡️ FAMILY – GANGI COLOR EDITION</strong><small>Tester offline · dane demonstracyjne · bez zapisu i OCR</small><small>W legendzie kliknij nazwę, aby podświetlić gang, albo kolorową kropkę, aby zmienić kolor.</small><small> Kandydat: {__FAMILY_CANDIDATE_SHA__.slice(0,12)}</small></header>
 <GangiDualView isAdmin={true} subscriptions={subscriptions} classicSubscriptions={classicSubscriptions}/>
</main>);
