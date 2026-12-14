import {useState,useRef} from "react";
import {smartWarRanking,formatWarDamage,warLevelProgress} from "./walkiSeason";
const modes=[["general","Raport ogólny"],["damage","Ranking obrażeń"],["priority","Ważne walki"],["attendance","Frekwencja"],["level","Progres poziomów"]];
function reportData(players,war,mode,compact){
 const priority=new Map(war.priorytet.map(x=>[x.nazwa,x]));
 const headers=mode==="attendance"?["Był","Nie był","Usp.","Brak"]:mode==="priority"?["Obrażenia","Wpisy","Był"]:mode==="level"?["Poziom","Progres"]:mode==="damage"?["Obrażenia","Śr./wpis"]:["Obrażenia","Śr./wpis","Lvl +"];
 const rows=smartWarRanking(players,mode==="general"?"damage":mode,war.priorytet).map(({g,rank})=>{
  const p=priority.get(g.nazwa),lvl=warLevelProgress(g),last=g.historiaPoziomow?.slice(-1)[0]?.poziom;
  const sum=formatWarDamage(g.obrazeniaLacznie),avg=g.uczestnictwa?formatWarDamage(g.obrazeniaLacznie/g.uczestnictwa):"—",progress=lvl===null?"—":(lvl>0?"+":"")+lvl;
  const cells=mode==="attendance"?[g.obecnosciLacznie||0,g.nieobecnosciLacznie||0,g.usprawiedliwieniaLacznie||0,Math.max(0,war.walki-(g.obecnosciLacznie||0)-(g.nieobecnosciLacznie||0)-(g.usprawiedliwieniaLacznie||0))]:mode==="priority"?[p?.wpisy?formatWarDamage(p.obrazenia):"—",p?.wpisy||0,p?.byl||0]:mode==="level"?[last==null?"—":"L"+last,progress]:mode==="damage"?[sum,avg]:[sum,avg,progress];
  return {rank:rank??"—",name:g.nazwa,cells};
 });
 return {headers,rows:compact?rows.slice(0,12):rows,total:rows.length};
}
async function renderReport(data,war,caption,title,mode){
 const canvas=document.createElement("canvas"),width=1080,rowHeight=58,top=266,footer=96;
 canvas.width=width;canvas.height=top+data.rows.length*rowHeight+footer;
 const ctx=canvas.getContext("2d");if(!ctx)throw Error("Brak obsługi grafiki");
 ctx.fillStyle="#101012";ctx.fillRect(0,0,width,canvas.height);ctx.strokeStyle="#96753d";ctx.lineWidth=3;ctx.strokeRect(12,12,width-24,canvas.height-24);
 const line=(str,x,y,size,color,align="left",max)=>{ctx.font="bold "+size+"px Arial,sans-serif";ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline="middle";let value=String(str);if(max){while(value.length>1&&ctx.measureText(value).width>max)value=value.slice(0,-2)+"…";}ctx.fillText(value,x,y);};
 try{const img=new Image();img.src="/static/walki-2-4/family.webp";await img.decode();ctx.drawImage(img,36,32,104,104);}catch{/* Decorative artwork is optional. */}
 line("FAMILY WAR REPORT",width/2+45,58,43,"#e5c27b","center",850);
 line(caption,width/2+45,108,27,"#c5bdac","center",850);
 line(title,width/2,152,34,"#e5c27b","center");
 line(war.walki+" walk  ·  "+war.wygrane+"W / "+war.przegrane+"P  ·  "+formatWarDamage(war.obrazenia),width/2,199,30,"#e5c27b","center");
 const first=380,col=(width-first-35)/data.headers.length;
 line("#",35,242,25,"#c5bdac");line("Gracz",100,242,25,"#c5bdac");
 data.headers.forEach((h,i)=>line(h,first+col*(i+1)-10,242,24,"#c5bdac","right",col-12));
 data.rows.forEach((r,i)=>{const y=top+i*rowHeight;ctx.fillStyle=i%2?"#1d1b18":"#151515";ctx.fillRect(25,y,width-50,rowHeight-2);
 const color=r.rank===1?"#e5c27b":r.rank===2?"#c0c0c0":r.rank===3?"#d39b6c":"#ddd";
 line(r.rank,35,y+rowHeight/2,28,color);line(r.name,100,y+rowHeight/2,27,"#eee","left",first-110);
 r.cells.forEach((value,j)=>line(value,first+col*(j+1)-10,y+rowHeight/2,27,j===0?"#e5c27b":"#ddd","right",col-12));});
 const bottom=top+data.rows.length*rowHeight;
 line("Pokazano "+data.rows.length+" / "+data.total+" graczy · "+(mode==="attendance"?"Brak ≠ nieobecność":"— = brak danych"),width/2,bottom+24,24,"#c5bdac","center",1000);
 line("FAMILY · LOYALTY · POWER · RESPECT",width/2,bottom+63,24,"#c7a86c","center");
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error("Nie udało się wygenerować PNG")),"image/png"));
}
export default function WarSocialReport({players,war,caption}){
 const [mode,setMode]=useState("general"),[compact,setCompact]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const lock=useRef(false);
 const data=reportData(players,war,mode,compact),title=modes.find(x=>x[0]===mode)[1];
 const save=async()=>{
  if(lock.current)return;lock.current=true;setBusy(true);setError("");
  try{const blob=await renderReport(data,war,caption,title,mode),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="FAMILY-"+mode+(compact?"-kompakt":"-pelny")+".png";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
  catch(e){setError(e.message||"Nie udało się zapisać obrazu.");}finally{lock.current=false;setBusy(false);}
 };
 return <details className="war-section war-social"><summary>📸 Raport dla gangu <small>Social Reports</small></summary><div className="war-content">
 <label className="war-rank-label">Rodzaj raportu<select aria-label="Rodzaj raportu" value={mode} onChange={e=>setMode(e.target.value)}>{modes.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
 <div className="war-social-controls"><button type="button" aria-pressed={compact} onClick={()=>setCompact(true)}>Kompakt · TOP 12</button><button type="button" aria-pressed={!compact} onClick={()=>setCompact(false)}>Pełny · wszyscy</button></div>
 <div className="war-social-sheet"><header><img src="/static/walki-2-4/family.webp" alt="" width="42" height="42"/><h3>FAMILY WAR REPORT</h3><p>{caption} · {title}</p><b>{war.walki} walk · {war.wygrane}W / {war.przegrane}P · {formatWarDamage(war.obrazenia)}</b></header>
 <table><thead><tr><th>#</th><th>Gracz</th>{data.headers.map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{data.rows.map(r=><tr key={r.name}><td>{r.rank}</td><td>{r.name}</td>{r.cells.map((x,i)=><td key={i}>{x}</td>)}</tr>)}</tbody></table>
 <footer>Pokazano {data.rows.length}/{data.total} graczy · — = brak danych{mode==="attendance"?" · Brak ≠ nieobecność":""}<br/>FAMILY · LOYALTY · POWER · RESPECT</footer></div>
 <button type="button" className="war-social-save" onClick={save} disabled={busy}>{busy?"Generowanie…":"Zapisz raport PNG"}</button>{error&&<p role="alert">{error}</p>}
 <p className="war-note">Zapisany obraz możesz wysłać na Messengerze. Raport obejmuje wyłącznie statystyki sezonu; nie zawiera panelu administracji ani analizy AI.</p></div></details>;
}
