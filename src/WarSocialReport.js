import {useState,useRef} from "react";
import {smartWarRanking,formatWarDamage,warLevelProgress} from "./walkiSeason";
import {frekwencjaDane} from "./walkiQuality";
import {levelProvisional,levelStatsNote} from "./levelProgress.mjs";
import {profileMember} from "./playerProfile.mjs";
import "./playerProfile.css";
import {WarIdentityEmblem} from "./WarIdentityVisual";
const modes=[["general","Raport ogólny"],["damage","Ranking obrażeń"],["priority","Ważne walki"],["attendance","Frekwencja"],["level","Progres poziomów"]];
function reportData(players,war,mode,compact){
 const priority=new Map(war.priorytet.map(x=>[x.nazwa,x]));
 const headers=mode==="attendance"?["Był","Nie był","Usp.","Brak"]:mode==="priority"?["Obrażenia","Wpisy","Był"]:mode==="level"?["Poziom","Progres"]:mode==="damage"?["Obrażenia","Śr./wpis"]:["Obrażenia","Śr./wpis","Lvl +"];
 const rows=smartWarRanking(players,mode==="general"?"damage":mode,war.priorytet).map(({g,rank})=>{
  const p=priority.get(g.nazwa),lvl=warLevelProgress(g),last=g.levelStats?.last;
  const sum=formatWarDamage(g.obrazeniaLacznie),avg=g.uczestnictwa?formatWarDamage(g.obrazeniaLacznie/g.uczestnictwa):"—",progress=lvl===null?"—":(lvl>0?"+":"")+lvl+(levelProvisional(g.levelStats)?"*":"");
  const cells=mode==="attendance"?[g.obecnosciLacznie||0,g.nieobecnosciLacznie||0,g.usprawiedliwieniaLacznie||0,Math.max(0,war.walki-(g.obecnosciLacznie||0)-(g.nieobecnosciLacznie||0)-(g.usprawiedliwieniaLacznie||0))]:mode==="priority"?[p?.wpisy?formatWarDamage(p.obrazenia):"—",p?.wpisy||0,p?.byl||0]:mode==="level"?[last==null?"—":"L"+last,progress]:mode==="damage"?[sum,avg]:[sum,avg,progress];
  return {rank:rank??"—",name:g.nazwa,cells};
 });
 return {headers,rows:compact?rows.slice(0,12):rows,total:rows.length};
}
// Read-only live season overview; export controls and their state stay independent.
export function WarSummaryTables({players,war,roster=[],onOpenProfile,identityEmblem}){
 const [criterion,setCriterion]=useState("damage");
 const ranking=smartWarRanking(players,criterion,war.priorytet);
 const attendance=smartWarRanking(players,"attendance",war.priorytet);
 const nameCell=g=><><WarIdentityEmblem asset={identityEmblem?.(g)}/>{onOpenProfile&&profileMember(roster,g.nazwa)?<button type="button" className="pp-name" aria-label={"Profil "+g.nazwa} onClick={()=>onOpenProfile(g.nazwa)}>{g.nazwa}</button>:g.nazwa}</>;
 if(!players.length)return null;
 return <>
 <section className="war-section war-summary-damage" aria-label="Ranking obrażeń i poziomów">
  <h3>⚔ Ranking obrażeń i poziomów</h3>
  <div className="war-summary-body">
   <div className="war-summary-sort" role="group" aria-label="Sortowanie podsumowania">
    <button type="button" aria-pressed={criterion==="damage"} onClick={()=>setCriterion("damage")}>Obrażenia</button>
    <button type="button" aria-pressed={criterion==="level"} onClick={()=>setCriterion("level")}>Przyrost lvl</button>
   </div>
   <table className="war-overview-table war-damage-table" aria-label="Obrażenia i przyrost poziomów">
    <thead><tr><th scope="col">#</th><th scope="col">Gracz</th><th scope="col" aria-sort={criterion==="damage"?"descending":"none"}>DMG</th><th scope="col">Śr./wpis</th><th scope="col" aria-sort={criterion==="level"?"descending":"none"}>Lvl +</th></tr></thead>
    <tbody>{ranking.map(({g,rank})=>{const progress=warLevelProgress(g);return <tr key={g.nazwa} data-player={g.nazwa}>
      <td>{rank??"—"}</td><th scope="row">{nameCell(g)}</th><td className="war-damage-value">{formatWarDamage(g.obrazeniaLacznie)}</td><td>{g.uczestnictwa?formatWarDamage(g.obrazeniaLacznie/g.uczestnictwa):"—"}</td><td className={progress>0?"war-positive":progress<0?"war-negative":""} title={levelStatsNote(g.levelStats)}>{progress===null?"—":(progress>0?"+":"")+progress+(levelProvisional(g.levelStats)?"*":"")}</td>
    </tr>;})}</tbody>
   </table>
   <p className="war-note">{players.length} graczy z zapisanymi wpisami · Śr. na wpis, nie na obecność · — = brak danych · * przyrost wstępny (bez flagi pewności).</p>
  </div>
 </section>
 <section className="war-section war-summary-attendance" aria-label="Aktywność na walkach">
  <h3>📊 Frekwencja na walkach</h3>
  <div className="war-summary-body">
   <table className="war-overview-table war-attendance" aria-label="Frekwencja na walkach">
    <thead><tr><th scope="col">Gracz</th><th scope="col">Był</th><th scope="col">Nie był</th><th scope="col">Usp.</th><th scope="col">Brak</th><th scope="col" aria-sort="descending">% zn.</th></tr></thead>
    <tbody>{attendance.map(({g})=>{const fr=frekwencjaDane(g,war.walki);return <tr key={g.nazwa} data-player={g.nazwa}>
     <th scope="row">{nameCell(g)}</th><td className={fr.byl?"war-positive":""}>{fr.byl}</td><td className={fr.nieByl?"war-negative":""}>{fr.nieByl}</td><td className={fr.usp?"war-excused":""}>{fr.usp}</td><td>{fr.brak}</td><td className={fr.procent===null?"":fr.procent>=80?"war-positive":fr.procent>=50?"war-excused":"war-negative"}>{fr.procent===null?"—":fr.procent+"%"}</td>
    </tr>;})}</tbody>
   </table>
   <p className="war-note">Frekwencja = Był / (Był + Nie był). Usp. i brak danych nie obniżają wyniku. Brak wpisu nie jest nieobecnością; nie znamy dat dołączenia wszystkich graczy.</p>
   <details className="war-threshold-details"><summary>Aktywność czasowa · szczegóły</summary><p className="war-note">Odczyt czasu aktywności jest niezależny od zapisanego statusu obecności.</p>
    <table className="war-overview-table war-threshold-table" aria-label="Aktywność czasowa">
     <thead><tr><th scope="col">Gracz</th><th scope="col">W progu</th><th scope="col">Poza</th></tr></thead>
     <tbody>{players.map(g=><tr key={g.nazwa}><th scope="row">{g.nazwa}</th><td className="war-positive">{g.aktywnoscWProgu||0}</td><td className="war-negative">{g.aktywnoscPozaProgiem||0}</td></tr>)}</tbody>
    </table>
   </details>
  </div>
 </section>
 </>;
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
 line("Pokazano "+data.rows.length+" / "+data.total+" graczy · "+(mode==="attendance"?"Brak ≠ nieobecność":"— = brak danych"+(["level","general"].includes(mode)?" · * przyrost wstępny":"")),width/2,bottom+24,24,"#c5bdac","center",1000);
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
 <footer>Pokazano {data.rows.length}/{data.total} graczy · — = brak danych{mode==="attendance"?" · Brak ≠ nieobecność":["level","general"].includes(mode)?" · * przyrost wstępny":""}<br/>FAMILY · LOYALTY · POWER · RESPECT</footer></div>
 <button type="button" className="war-social-save" onClick={save} disabled={busy}>{busy?"Generowanie…":"Zapisz raport PNG"}</button>{error&&<p role="alert">{error}</p>}
 <p className="war-note">Zapisany obraz możesz wysłać na Messengerze. Raport obejmuje wyłącznie statystyki sezonu; nie zawiera panelu administracji ani analizy AI.</p></div></details>;
}
