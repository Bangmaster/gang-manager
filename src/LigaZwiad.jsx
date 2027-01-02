import React,{useState} from "react";
import {dataPl} from "./ligaNazwy.mjs";
import {kontrolaZwiadu,liczbaZGry,brakujaceMiejsca,obrazenia,tysiace,znak,procent,zwiadyGangu,porownanieMocy,wzrostGangu,pytaniaNicki} from "./ligaZwiad.mjs";

const Wiersz=({l,children,klasa})=><div><dt>{l}</dt><dd className={klasa}>{children}</dd></div>;
// One damage list waiting for the review. Every correction stays in the draft until the administrator saves.
export function ZwiadSzkic({z,s,widok=s,rywale,dzis,zapis,onChange,onRemove}){
 const [lista,setLista]=useState(false),[edycja,setEdycja]=useState(null);
 const k=kontrolaZwiadu(z,s,widok),nazwa=rywale.find(g=>g.id===z.gang)?.nazwa||z.nazwa;
 const gracz=(i,v)=>onChange({gracze:z.gracze.map((g,j)=>j===i?{...g,...v}:g)});
 const dodaj=()=>{onChange({gracze:[...z.gracze,{m:brakujaceMiejsca(z.gracze)[0]??Math.max(0,...z.gracze.map(g=>g.m??0))+1,nick:"",lvl:null,dmg:null}]});setEdycja(z.gracze.length);};
 return <section className="liga-zwiad-szkic" aria-label={"Zwiad "+nazwa}><h4>Zwiad: {nazwa}</h4>
  <div className="liga-pola">
   <label>Gang<select value={z.gang||""} disabled={zapis} onChange={e=>onChange({gang:e.target.value,uwagi:[]})}><option value="" disabled>Wybierz…</option>{rywale.map(g=><option key={g.id} value={g.id}>{g.nazwa}</option>)}</select></label>
   <label>Data tej walki<input type="date" value={z.dzien} max={dzis} disabled={zapis} onChange={e=>{if(e.target.value&&e.target.value<=dzis)onChange({dzien:e.target.value});}}/></label>
  </div>
  <dl className="liga-fakty">
   <Wiersz l="Walka z">{z.nazwaRywala||"?"}{z.wynik?", "+z.wynik.join(":"):""}</Wiersz><Wiersz l="Gracze">{z.gracze.length}</Wiersz><Wiersz l="Obrażenia">{obrazenia(k.dmg)}</Wiersz>
   <Wiersz l="Suma poziomów">{tysiace(k.poziomy)}</Wiersz><Wiersz l="Moc z nagłówka">{z.moc===null?"nieczytelna":tysiace(z.moc)}</Wiersz>
  </dl>
  {k.pelny&&!k.blokady.length&&<p className="liga-ok liga-zwiad-opis">Zgadza się, nikogo nie brakuje.</p>}
  <div className="liga-akcje"><button type="button" disabled={zapis} aria-expanded={lista} onClick={()=>{setLista(v=>!v);setEdycja(null);}}>{lista?"Zwiń graczy":"Sprawdź i popraw graczy"}</button><button type="button" disabled={zapis} aria-label={"Pomiń zwiad "+nazwa} onClick={onRemove}>Pomiń</button></div>
  {lista&&<><ol className="liga-wiersze">{z.gracze.map((g,i)=><li key={i}>
   <div className="liga-odczyt liga-gracz"><b>#{g.m??"?"}</b><span>{g.nick||"?"} <small>{g.lvl??"?"}</small></span><em>{g.dmg===null?"?":obrazenia(g.dmg,2)}</em><button type="button" disabled={zapis} aria-expanded={edycja===i} aria-label={"Popraw gracza "+(g.nick||"#"+(g.m??"?"))} onClick={()=>setEdycja(edycja===i?null:i)}>{edycja===i?"Gotowe":"Popraw"}</button></div>
   {edycja===i&&<div className="liga-pola liga-edycja">
    <label>Nick<input value={g.nick} maxLength={60} onChange={e=>gracz(i,{nick:e.target.value})}/></label>
    <label>Miejsce<input inputMode="numeric" value={g.m??""} onChange={e=>gracz(i,{m:liczbaZGry(e.target.value.replace(/\D/g,"").slice(0,2)).w})}/></label>
    <label>Poziom<input inputMode="numeric" value={g.lvl??""} onChange={e=>gracz(i,{lvl:liczbaZGry(e.target.value.replace(/\D/g,"").slice(0,5)).w})}/></label>
    <label>Obrażenia<input value={g.wpis??g.dmg??""} placeholder="np. 8,85M" onChange={e=>gracz(i,{wpis:e.target.value,dmg:liczbaZGry(e.target.value).w})}/></label>
    <button type="button" onClick={()=>{onChange({gracze:z.gracze.filter((_,j)=>j!==i)});setEdycja(null);}}>Usuń gracza</button>
   </div>}</li>)}</ol><button type="button" className="liga-zwin" disabled={zapis} onClick={dodaj}>Dodaj brakującego gracza</button></>}
 </section>;
}
function Wzrost({w}){
 if(!w)return <Wiersz l="Wzrost w sezonie">pierwszy pomiar, czekamy na drugi</Wiersz>;
 return <>
  <Wiersz l={"Wzrost od "+dataPl(w.od)+(w.sezon?" (sezon "+w.sezon+")":"")}>{w.dokladny?"":"ok. "}{znak(w.delta)}{w.pct===null?"":" ("+(w.delta>0?"+":"")+w.pct.toFixed(1).replace(".",",").replace("-","−")+"%)"}</Wiersz>
  {w.poziomy!==null&&<><Wiersz l="Wbili levele">{znak(w.poziomy)}</Wiersz><Wiersz l="Zmiany w składzie">{w.doszlo||w.odeszlo?znak(w.sklad)+" (doszło "+w.doszlo+", odeszło "+w.odeszlo+")":"bez zmian"}</Wiersz></>}
  {w.my!==null&&<Wiersz l="My w tym czasie" klasa={w.my>w.delta?"liga-w":w.my<w.delta?"liga-p":undefined}>ok. {znak(w.my)}</Wiersz>}
 </>;
}
// "widok" is the season with scoutings from earlier ones; only the current ones can be changed here.
export function SekcjaZwiad({s:biezacy,widok=biezacy,sezon,rev,mecz,isAdmin,onSave}){
 const s=widok,gangi=Object.keys(s.zwiady||{}).filter(id=>biezacy.gangi[id]&&!biezacy.gangi[id].nasz).map(id=>({id,nazwa:s.gangi[id].nazwa,dzien:Object.keys(s.zwiady[id]).sort().at(-1)})).sort((a,b)=>a.dzien<b.dzien?1:a.dzien>b.dzien?-1:a.nazwa.localeCompare(b.nazwa));
 const [wybor,setWybor]=useState(null),[starsze,setStarsze]=useState(false),[usun,setUsun]=useState(false),[nicki,setNicki]=useState(false),[busy,setBusy]=useState(false),[blad,setBlad]=useState("");
 const jest=id=>gangi.some(g=>g.id===id),gang=jest(wybor)?wybor:jest(mecz?.rywal)?mecz.rywal:gangi[0]?.id,brak=mecz&&!Object.keys(biezacy.zwiady?.[mecz.rywal]||{}).length?s.gangi[mecz.rywal].nazwa:null;
 if(!gang&&!brak)return null;
 const wyslij=async r=>{if(busy)return;setBusy(true);setBlad("");try{await onSave({rev,sezon,...r});setUsun(false);}catch(e){setBlad(e.message||"Nie zapisano.");}finally{setBusy(false);}};
 const lista=gang?zwiadyGangu(s,gang):[],z=lista.at(-1),pytania=isAdmin?gangi.flatMap(g=>pytaniaNicki(s,g.id)):[],pary=gang?biezacy.nicki?.[gang]||[]:[],moc=gang&&porownanieMocy(s,gang),wzrost=gang?wzrostGangu(s,gang):null;
 const nick=k=>lista.flatMap(x=>x.gracze).filter(g=>g.k===k).at(-1)?.nick||k,reszta=z?z.gracze.slice(3):[],sumaReszty=reszta.reduce((a,g)=>a+g.dmg,0);
 const wiersze=z?[...z.gracze.slice(0,3).map((g,i)=>({k:i,nick:g.nick,lvl:g.lvl,dmg:g.dmg})),...(reszta.length?[{k:"r",nick:"Pozostali: "+reszta.length,dmg:sumaReszty}]:[])]:[];
 return <section className="liga-ramka" aria-label="Zwiad"><header><h3>Zwiad</h3>{gangi.length>1?<label><span className="liga-ukryte">Gang ze zwiadu</span><select value={gang} onChange={e=>{setWybor(e.target.value);setUsun(false);setBlad("");}}>{gangi.map(g=><option key={g.id} value={g.id}>{g.nazwa}</option>)}</select></label>:z&&<span>{s.gangi[gang].nazwa}</span>}</header>
  {brak&&<p className="liga-zwiad-brak">{isAdmin?<>Nie ma zwiadu: <b>{brak}</b>. Otwórz w grze jego ostatnią walkę, zrób screeny listy obrażeń po jego stronie i wgraj je tak jak resztę.</>:<>Następny rywal, <b>{brak}</b>, nie ma jeszcze zwiadu.</>}{jest(mecz.rywal)&&" Na razie jest tylko stary, z poprzedniego sezonu."}</p>}
  {pytania.map(p=><div key={p.gang+p.a+p.b} className="liga-pytanie"><p><b>{p.stary.nick}</b> ({p.stary.lvl}) i <b>{p.nowy.nick}</b> ({p.nowy.lvl}). Ten sam gracz w {s.gangi[p.gang].nazwa}?<small> {p.powod==="nick"?"Podobny nick.":"Nick inny, ale poziom pasuje."}</small></p>
   <div className="liga-akcje"><button type="button" className="liga-glowny" disabled={busy} onClick={()=>wyslij({akcja:"nick",gang:p.gang,a:p.a,b:p.b,decyzja:"ten_sam"})}>Tak, ten sam</button><button type="button" disabled={busy} onClick={()=>wyslij({akcja:"nick",gang:p.gang,a:p.a,b:p.b,decyzja:"inny"})}>Nie</button></div></div>)}
  {z?.sezon&&<p className="liga-dawny">Sezon {z.sezon}. Skład i moc mogły się od tego czasu zmienić.</p>}
  {z&&<><div className="liga-wielkie liga-zwiad-suma"><strong>{obrazenia(z.dmg)}</strong><span>obrażeń w walce z {dataPl(z.dzien)}<small>{z.przeciwnik}{z.wynik?", "+z.wynik.join(":"):""}. Strzelało {z.strzelalo} z {z.gracze.length}.</small></span></div>
   <h4>Kto u nich strzela</h4>
   <ul className="liga-strzelcy">{wiersze.map(g=>{const u=z.dmg?g.dmg/z.dmg:0;return <li key={g.k}><div><span>{g.nick}{g.lvl?<small> lvl {g.lvl}</small>:null}</span><span>{obrazenia(g.dmg,2)} <b>{procent(u)}</b></span></div><i aria-hidden="true"><i style={{width:u*100+"%"}}/></i></li>;})}</ul>
   <dl className="liga-fakty"><Wiersz l="Moc">{z.moc===null?"nieznana":tysiace(z.moc)}</Wiersz>{moc&&<Wiersz l={z.sezon&&moc.rywal.sezon?"Różnica mocy wtedy":"Różnica mocy"}>{moc.tekst}</Wiersz>}{(!z.sezon||wzrost)&&<Wzrost w={wzrost}/>}</dl>
   {!z.pelny&&<p className="liga-przypis">Poziomy na liście nie zgadzają się z mocą gangu, więc kogoś może brakować.</p>}
   {lista.length>1&&<><button type="button" className="liga-zwin" aria-expanded={starsze} onClick={()=>setStarsze(v=>!v)}>{starsze?"Zwiń poprzednie zwiady":"Poprzednie zwiady ("+(lista.length-1)+")"}</button>
    {starsze&&<ul className="liga-nazwy">{lista.slice(0,-1).reverse().map(x=><li key={x.dzien}><span>{dataPl(x.dzien)}{x.sezon?", sezon "+x.sezon:""}<small className="liga-blok">{x.przeciwnik}{x.wynik?", "+x.wynik.join(":"):""}</small></span><span className="liga-prawo"><b>{obrazenia(x.dmg)}</b><small className="liga-blok">{x.top3===null?"":"TOP 3 dało "+procent(x.top3)}</small></span></li>)}</ul>}</>}
   {isAdmin&&pary.length>0&&<><button type="button" className="liga-zwin" aria-expanded={nicki} onClick={()=>setNicki(v=>!v)}>{nicki?"Zwiń decyzje o nickach":"Decyzje o nickach ("+pary.length+")"}</button>
    {nicki&&<ul className="liga-nazwy">{pary.map(p=><li key={p.a+"|"+p.b}><span>{nick(p.a)} {p.t?"to":"to nie"} {nick(p.b)}</span><button type="button" disabled={busy} aria-label={"Cofnij: "+nick(p.a)+" i "+nick(p.b)} onClick={()=>wyslij({akcja:"nick",gang,a:p.a,b:p.b,decyzja:"cofnij"})}>Cofnij</button></li>)}</ul>}</>}
   {isAdmin&&!z.sezon&&(usun?<div className="liga-pytanie"><p>Usunąć zwiad {s.gangi[gang].nazwa} z {dataPl(z.dzien)}? Tego nie da się cofnąć.</p><div className="liga-akcje"><button type="button" disabled={busy} onClick={()=>wyslij({akcja:"usun_zwiad",gang,dzien:z.dzien})}>Usuń zwiad</button><button type="button" disabled={busy} onClick={()=>setUsun(false)}>Zostaw</button></div></div>:<button type="button" className="liga-zwin" onClick={()=>setUsun(true)}>Usuń ten zwiad</button>)}
  </>}
  {blad&&<p role="alert" className="liga-blad">{blad}</p>}
 </section>;
}
