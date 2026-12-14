import React,{useState} from "react";
import ReactDOM from "react-dom/client";
import VersionGate from "./VersionGate";
import * as L from "./gangiLogika";
function Preview(){
 const [data,setData]=useState(null),[error,setError]=useState(""),[season,setSeason]=useState(0),[open,setOpen]=useState("");
 const all=data?[data.aktualny,...data.historia]:[],gangs=Object.values(all[season]?.gangi||{});
 const load=async e=>{try{
  const file=e.target.files?.[0];if(!file)return;if(file.size>20000000)throw Error("Plik przekracza 20 MB.");
  const d=JSON.parse(await file.text());
  if(d.typ!=="family-gangi"||d.wersja!==1||!d.aktualny?.gangi||!Array.isArray(d.historia))throw Error("Nieprawidłowa kopia GANGI.");
  for(const s of [d.aktualny,...d.historia])for(const g of Object.values(s.gangi||{}))if(!Array.isArray(g.snapshoty)||g.snapshoty.some(x=>!Array.isArray(x.gracze)||x.gracze.length>20||x.gracze.some(r=>typeof r.n!=="string"||r.n.length>200)))throw Error("Nieprawidłowe pomiary.");
  setData(d);setSeason(0);setOpen("");setError("");
 }catch(e){setError(e.message);setData(null);}};
 const box={background:"#171922",padding:12,border:"1px solid #49422f",borderRadius:10,marginBottom:10,overflowWrap:"anywhere"};
 return <main style={{background:"#101117",color:"#eee",minHeight:"100vh",padding:12,fontFamily:"system-ui",boxSizing:"border-box",maxWidth:760,margin:"auto"}}>
  <h1 style={{fontSize:24,color:"#d4af37"}}>FAMILY · GANGI 3.0</h1>
  <p>HYBRID MATCHING – izolowane laboratorium. Plik jest analizowany w pamięci telefonu. Brak zapisu do Firebase.</p>
  <label style={{display:"block",...box}}>Wczytaj kopię GANGI JSON<input style={{display:"block",maxWidth:"100%",marginTop:8}} type="file" accept=".json,application/json" onChange={load}/></label>
  {error&&<p role="alert">{error}</p>}
  {data&&<><label>Sezon <select value={season} onChange={e=>{setSeason(Number(e.target.value));setOpen("");}}>{all.map((s,i)=><option key={i} value={i}>{i===0?"Aktualny":"Archiwum "+i}</option>)}</select></label>
  {gangs.map(g=>{
   const w=L.wzrostOrganiczny(g),plan=L.planDopasowan(g),events=L.zmianyDoWeryfikacji(g);
   return <section key={g.id} style={box}><button onClick={()=>setOpen(open===g.id?"":g.id)} style={{width:"100%",textAlign:"left",background:"transparent",color:"#d4af37",border:0,fontSize:18,minHeight:44}}>{g.nazwa}</button>
   <div>Przyrost: <b>{w?("+"+w.delta+" lvl"):"Brak kolejnego pomiaru"}</b> {w&&(" · rotacja odczytów +"+w.nowi+"/−"+w.odeszli)}</div>
   <small>Automatyczne powiązania: {plan.auto.length} · kroki do sprawdzenia: {events.length}</small>
   {open===g.id&&<><h3>Automatyczne dopasowania</h3>{plan.auto.map((a,i)=><div key={i} style={{padding:5,borderBottom:"1px solid #444"}}>{a.a} ↔ {a.b} · {a.kind==="tag"?"tag":a.kind==="unicode"?"Unicode":"powtarzalna literówka"}</div>)}<h3>Nierozstrzygnięte odczyty</h3>{events.map(e=><div key={e.do} style={{...box,fontSize:13}}><b>{new Date(e.od).toLocaleDateString("pl-PL")} → {new Date(e.do).toLocaleDateString("pl-PL")}</b><div>Poprzedni: {e.odeszli.map(x=>x.n+" ("+x.l+")").join(", ")}</div><div>Nowy: {e.nowi.map(x=>x.n+" ("+x.l+")").join(", ")}</div></div>)}</>}
   </section>;
  })}</>}
 </main>;
}
ReactDOM.createRoot(document.getElementById("root")).render(<VersionGate><Preview/></VersionGate>);
