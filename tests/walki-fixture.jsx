import React,{useState,useMemo} from "react";
import ReactDOM from "react-dom/client";
import WalkiView from "./WalkiView";
import GangiView from "./GangiView";
import "./gangStyles.css";
const raw=[["MarTur",3087,9960000,420],["Krystian",1983,6150000,120],["Ponton",1934,3850000,180],["B4stek",2618,3150000,240],["Trójkąt71",2381,2800000,60],["KaY4k",1721,2330000,420],["Arczi",2802,2330000,180],["Tatuś",2662,2100000,3],["Kasia",1416,1370000,120],["Chupacabra",2014,984940,60],["Sonny",2635,857610,4],["Bangmasta",2474,838190,0],["Zielu",1888,384880,180],["Szumi",2168,214590,480],["BUBU",2396,143800,38],["Krime",1909,66380,540],["CHMARSONN",2541,48560,120],["Joker",1784,41350,1],["Fallven",3072,11490,900]];
const players=raw.map(([nazwa,poziom,obrazenia,minutTemu],i)=>({nazwa,poziom,poziomAkt:poziom,obrazenia,tarcze:0,minutTemu,statusAktywnosci:minutTemu<=218?"mozliwa":"brak_oznak",bylNaWalce:i===0?true:null}));
const roster=players.map((g,i)=>({id:i+1,nazwa:g.nazwa}));
const battles=[{id:"29",nazwa:"H_T - Walka 29",data:"2026-12-02T18:00:00Z",wygrana:true,wersjaAktywnosci:2,opoznienieAktywnosci:188,gracze:players},{id:"28",nazwa:"BardzoDługaNazwaPrzeciwnika - Walka 28",data:"2026-12-01T18:00:00Z",wygrana:false,wazna:true,gracze:players.map((g,i)=>({...g,statusAktywnosci:undefined,bylNaWalce:i===0?"U":i%2===0}))}];
function Fixture(){
 const [walki,setWalki]=useState(battles);
 // Test fixture only: never use URL parameters as authorization in production.
 const isAdmin=new URLSearchParams(window.location.search).get("role")!=="member";
 return <main style={{padding:14,boxSizing:"border-box",fontFamily:"Georgia,serif",color:"#ddd","--accent":"#ffd700"}}><style>{'input,select,button{font-family:Georgia,serif} input,select{font-size:14px!important}'}</style><WalkiView czlonkowie={roster} walki={walki} isAdmin={isAdmin} zapiszWalki={async rows=>{if(!isAdmin)throw Error("Unexpected member write");setWalki(rows);return true;}} dodajWalke={async()=>{throw Error("Unexpected write");}}/></main>;
}
const snaps=[{data:"2026-11-25",ts:1795564800000,moc:100,mocZLvl:100,liczba:1,gracze:[{m:1,n:"Tester",l:100}]},{data:"2026-12-01",ts:1796083200000,moc:110,mocZLvl:110,liczba:1,gracze:[{m:1,n:"Tester",l:110}]}];
const family={id:"fam",nazwa:"FAMILY",nasz:true,snapshoty:snaps};
const other={id:"other",nazwa:"RIVAL",nasz:false,snapshoty:snaps};
const current={fam:family,other};
const archive={fam:family,old:{...other,id:"old",nazwa:"OLD RIVAL"}};
function GangiFixture(){
 const [reset,setReset]=useState(false);
 const subscriptions=useMemo(()=>({
  seasons:cb=>{cb({aktywny:reset?"next":"live",historia:reset?[{id:"live",zakonczono:1796256000000,gangow:2},{id:"archive",zakonczono:1796083200000,gangow:2}]:[{id:"archive",zakonczono:1796083200000,gangow:2}]});return ()=>{};},
  season:(id,archived,cb)=>{cb(id==="archive"?archive:id==="live"?current:{});return ()=>{};}
 }),[reset]);
 return <main style={{padding:14,boxSizing:"border-box",color:"#ddd","--accent":"#ffd700"}}><button onClick={()=>setReset(true)}>Symuluj reset (fixture)</button><GangiView isAdmin subscriptions={subscriptions}/></main>;
}
ReactDOM.createRoot(document.getElementById("root")).render(new URLSearchParams(window.location.search).get("view")==="gangi"?<GangiFixture/>:<Fixture/>);
