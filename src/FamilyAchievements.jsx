import React,{useMemo,useState} from "react";
import {buildFamilyV5} from "./familyV5.mjs";
import {buildRecords} from "./familyRecords.mjs";
import {ownDossier} from "./familyV6.mjs";
import {formatWarDamage} from "./walkiSeason";
import {NOUNS,plural,TIER_LABELS,TIER_CLASSES,badgeSummary,nearestBadge,progressText,rankPlayers,weekView} from "./familyAchievements.mjs";
import FamilyIdentityImage from "./FamilyIdentityImage";
import "./familyAchievements.css";

const CUP="M7 4h10v5a5 5 0 0 1-10 0zM7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3M12 14v4M8 20h8";
const SWORDS="M4 4l12 12M20 4L8 16M14 18l4-4M6 14l4 4M17 17l3 3M7 17l-3 3";
const SHIELD="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z";
const FLAME="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2.5-5 0 2 1 3 2 3 1.5-2 .5-5 1.5-9z";
const TARGET="M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 1v4M12 19v4M1 12h4M19 12h4";
const STAR="M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2-5.6-3-5.6 3 1.2-6.2L3 9.5l6.3-.8z";
const CARDS="M8 7h11v14H8zM5 17V3h11";
const WING="M12 20V9M12 9c0-4 4-6 9-6 0 6-3 10-9 10M12 9C12 5 8 3 3 3c0 6 3 10 9 10";
const CROWN="M4 8l4 4 4-7 4 7 4-4-2 10H6zM6 21h12";
const ICONS={war:SWORDS,streak:SHIELD,damage:FLAME,record:TARGET,wins:CUP,podium:STAR,circles:CARDS,cards:"M7 4h10l4 6-9 11L3 10zM3 10h18M9 10l3 11 3-11",decks:"M4 8h16v12H4zM6 5h12M8 2h8M9 14l2 2 4-4",trend:WING};
const LEVEL_UP="M12 20V5M5 12l7-7 7 7M5 21h14",CALENDAR="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4";
const RECORD_ICONS={don:CROWN,record:TARGET,average:FLAME,priority:SWORDS,podium:STAR,progress:WING,presence:SWORDS,attendance:ICONS.decks,streak:SHIELD,wins:CUP,shields:SHIELD,level:LEVEL_UP,
 collector:CARDS,decks:ICONS.decks,circles:ICONS.cards,battles:FLAME,hits:TARGET,"season-damage":CROWN,weeks:CALENDAR,"win-streak":STAR,mobilization:SHIELD};
const UNIT_NOUNS={battles:NOUNS.walki,cards:NOUNS.karty,decks:NOUNS.talie,circles:NOUNS["kręgi"],times:["raz","razy","razy"],shields:["tarcza","tarcze","tarcz"],levels:["poziom","poziomy","poziomów"],people:["osoba","osoby","osób"]};
const decimal=v=>v.toLocaleString("pl-PL",{maximumFractionDigits:1});
const recordValue=(v,unit)=>unit==="damage"?formatWarDamage(v):unit==="pct"?"+"+decimal(v)+"%":unit==="share"?decimal(v)+"%":v.toLocaleString("pl-PL")+" "+plural(v,UNIT_NOUNS[unit]);
const RECORD_GROUPS=[["gracze","Gracze"],["gang","Gang"],["sezony","Sezony"]];
const SECTIONS=[["moje","Moje"],["gracze","Gracze"],["rekordy","Rekordy"],["tygodnik","Tygodnik"]];

function Icon({path,size=22}){
 return <svg aria-hidden="true" focusable="false" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={path}/></svg>;
}
const Medal=({id,tierClass})=><span className={"fa-medal fa-"+tierClass}><Icon path={ICONS[id]}/></span>;
const Crest=({asset,name,large})=><FamilyIdentityImage asset={asset} className={"fa-crest"+(large?" fa-crest-large":"")} fallback={<span className="fa-letter">{name.slice(0,1).toUpperCase()}</span>}/>;
function Bar({value,label}){
 return <span className="fa-bar" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value===null?undefined:Math.floor(value)}><i style={{width:(value??0)+"%"}}/></span>;
}
function Rules({children}){return <details className="fa-rules"><summary>Jak to liczymy</summary>{children}</details>;}

function Mine({player,asset}){
 const [open,setOpen]=useState(null);
 const s=useMemo(()=>badgeSummary(player.awards),[player]);
 const near=nearestBadge(s.rows,formatWarDamage);
 return <>
  <div className="fa-card fa-score"><div className="fa-score-top"><Crest asset={asset} name={player.name} large/><div className="fa-grow"><h3>{player.name}</h3><small>Bieżący sezon</small></div><span className="fa-total"><b>{s.total}</b> / {s.max}</span></div>
   <div className="fa-tiers">{s.tiers.map(t=><div key={t.label} className={"fa-"+t.tierClass}><b>{t.count}</b><small>{t.label}</small></div>)}</div></div>
  {near&&<div className="fa-card fa-near"><small>Najbliżej awansu</small><strong>{near.text}</strong><Bar value={near.progress} label="Postęp do najbliższej odznaki"/></div>}
  <h3 className="fa-heading">Moje odznaki</h3>
  <div className="fa-card fa-list">{s.rows.map(r=>{
   const value=r.next?r.next.progress:100;
   return <div key={r.id} className="fa-badge"><button type="button" className="fa-row" aria-expanded={open===r.id} onClick={()=>setOpen(v=>v===r.id?null:r.id)}>
    <Medal id={r.id} tierClass={r.tierClass}/><span className={"fa-grow fa-"+r.tierClass}><span className="fa-line"><b>{r.title}</b><em>{r.tier}</em></span><Bar value={value} label={"Postęp "+r.title}/><small>{progressText(r,formatWarDamage)}</small></span></button>
    {open===r.id&&<div className="fa-targets"><small>{r.rule}</small><div>{r.targets.map((t,i)=><span key={t} className={"fa-"+(i<r.level?TIER_CLASSES[i]:"none")}><b>{r.unit==="DMG"?formatWarDamage(t):t+(r.unit==="%"?"%":"")}</b><small>{TIER_LABELS[i]}{i<r.level?" ✓":""}</small></span>)}</div></div>}
   </div>;})}</div>
  <Rules><p>Odznaki liczymy z tych samych zapisów co ranking w Walkach, dla aktualnego nicku i bieżącego sezonu. Nie są zapisane na stałe, więc mogą się zmienić po zmianie danych. Brak danych nie oznacza zera. Kręgi i karty dotyczą głównej kolekcji.</p></Rules>
 </>;
}
function Players({players,resolve,onOpenProfile}){
 const [open,setOpen]=useState(null);
 const ranked=useMemo(()=>rankPlayers(players),[players]);
 if(!ranked.length)return <p className="fa-note">Brak graczy do pokazania.</p>;
 return <><h3 className="fa-heading">Odznaki graczy</h3><p className="fa-note">Dotknij gracza, aby zobaczyć jego odznaki.</p>
  <div className="fa-players">{ranked.map(p=>{
   const id=String(p.id),shown=open===id;
   return <div key={id} className={"fa-card fa-player"+(shown?" fa-open":"")}><button type="button" className="fa-row" aria-expanded={shown} onClick={()=>setOpen(shown?null:id)}>
    <Crest asset={resolve?.(p.id)?.emblem} name={p.name}/><span className="fa-grow"><b>{p.name}</b><small>{p.best}</small></span><span className="fa-total"><b>{p.total}</b> / {p.max}</span><Icon path={shown?"M5 15l7-7 7 7":"M5 9l7 7 7-7"} size={18}/></button>
    {shown&&<div className="fa-player-body"><div className="fa-mini">{p.rows.map(r=><div key={r.id} className={"fa-"+r.tierClass}><Medal id={r.id} tierClass={r.tierClass}/><span><b>{r.title}</b><small className="fa-tier">{r.tier}</small></span></div>)}</div>
     {onOpenProfile&&<button type="button" className="fa-secondary" onClick={()=>onOpenProfile(p.id)}>Otwórz kartotekę</button>}</div>}
   </div>;})}</div></>;
}
function Ranking({record,first=3}){
 const [open,setOpen]=useState(false);
 const more=record.rows.length>first,rows=record.rows.slice(0,open?10:first);
 return <article className="fa-card fa-record" aria-label={record.title}>
  <header><span className="fa-medal fa-gold"><Icon path={RECORD_ICONS[record.id]||CUP}/></span><span className="fa-grow"><h4>{record.title}</h4><small>{record.subtitle}</small></span></header>
  {rows.length?<ol>{rows.map((r,i)=><li key={r.name+i} className={"fa-top fa-"+(["gold","silver","bronze"][r.rank-1]||"none")}><i>{r.rank}</i><span className="fa-grow"><b>{r.name}</b>{r.note&&<small>{r.note}</small>}</span><em>{recordValue(r.value,record.unit)}</em></li>)}</ol>:<p className="fa-note">Brak zapisów w tej kategorii.</p>}
  {more&&<button type="button" className="fa-more" aria-expanded={open} aria-label={(open?"Zwiń: ":"Pokaż TOP 10: ")+record.title} onClick={()=>setOpen(v=>!v)}>{open?"Zwiń":"Pokaż TOP 10"}</button>}
 </article>;
}
function Records({records}){
 const [group,setGroup]=useState("gracze");
 const {players,collection,gang,totals,seasons}=records,[don,...others]=players,leaders=don.rows.filter(r=>r.rank===1);
 const rules=group==="gracze"?[...players,...collection]:group==="gang"?gang:[];
 return <><div className="fa-tabs fa-groups" role="group" aria-label="Rodzaj rekordów">{RECORD_GROUPS.map(([id,label])=><button type="button" key={id} aria-pressed={group===id} onClick={()=>setGroup(id)}>{label}</button>)}</div>
  {group==="gracze"&&<>
   <h3 className="fa-heading">Walki, bieżący sezon</h3>
   {leaders.length>0&&<div className="fa-card fa-don"><Icon path={CROWN} size={46}/><small>Don Family</small><strong>{leaders.map(r=>r.name).join(", ")}</strong><span>{formatWarDamage(leaders[0].value)} DMG w sezonie</span></div>}
   {[don,...others].map(r=><Ranking key={r.id} record={r}/>)}
   <h3 className="fa-heading">Kolekcja kart</h3>{collection.map(r=><Ranking key={r.id} record={r}/>)}</>}
  {group==="gang"&&<>
   <h3 className="fa-heading">Wszystkie zapisane sezony</h3>
   <div className="fa-card fa-totals"><div className="fa-stats"><div><b>{totals.battles}</b><small>{plural(totals.battles,NOUNS.walki)}</small></div><div><b>{totals.wins}</b><small>{plural(totals.wins,["wygrana","wygrane","wygranych"])}</small></div><div><b>{formatWarDamage(totals.damage)}</b><small>łącznie DMG</small></div></div></div>
   {gang.map(r=><Ranking key={r.id} record={r}/>)}</>}
  {group==="sezony"&&seasons.map(s=><section key={s.key} className="fa-season" aria-label={"Sezon "+s.label}><h3 className="fa-heading">{s.key==="current"?s.label:"Sezon "+s.label}</h3>
   {s.battles?<><div className="fa-card fa-totals"><div className="fa-stats"><div><b>{s.wins}:{s.losses}</b><small>bilans walk</small></div><div><b>{s.winRate===null?"—":decimal(s.winRate)+"%"}</b><small>wygranych</small></div><div><b>{formatWarDamage(s.damage)}</b><small>zapisane DMG</small></div></div>{s.unknown>0&&<p className="fa-note">Walki bez zapisanego wyniku: {s.unknown}.</p>}</div>
   {s.records.map(r=><Ranking key={r.id} record={r}/>)}</>:<p className="fa-note">Brak zapisanych walk.</p>}</section>)}
  {records.skipped>0&&<p className="fa-note">Nieczytelne lub sprzeczne zapisy całych walk, których nie da się policzyć: {records.skipped}.</p>}
  <Rules><p>Rekordy liczymy z tych samych zapisów co ranking w Walkach. Żaden gracz nie jest pomijany.</p>{rules.map(r=><p key={r.id}><b>{r.title}:</b> {r.rule}</p>)}<p>Przy remisie gracze dzielą miejsce. Brak zapisu nie oznacza zera. W dawnych sezonach nicki są takie jak w zapisie.</p></Rules>
 </>;
}
function Weekly({issues}){
 const [key,setKey]=useState(null),[notice,setNotice]=useState("");
 const found=issues.findIndex(i=>i.key===key),index=found<0?0:found,issue=issues[index];
 if(!issue)return <p className="fa-note">Brak potwierdzonych walk do wydania.</p>;
 const v=weekView(issue,formatWarDamage),m=issue.metrics;
 const go=i=>{setKey(issues[i].key);setNotice("");};
 const copy=async()=>{try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(v.text);setNotice("Tekst skopiowany.");}catch{setNotice("Kopiowanie niedostępne w tej przeglądarce.");}};
 return <><div className="fa-week"><button type="button" aria-label="Starszy tydzień" disabled={index>=issues.length-1} onClick={()=>go(index+1)}>‹</button>
   <span className="fa-week-pick"><select aria-label="Wybierz tydzień" value={issue.key} onChange={e=>{setKey(e.target.value);setNotice("");}}>{issues.map(i=><option key={i.key} value={i.key}>{i.start.split("-").reverse().join(".")} · {i.season}</option>)}</select></span>
   <button type="button" aria-label="Nowszy tydzień" disabled={index===0} onClick={()=>go(index-1)}>›</button></div>
  <article className="fa-card fa-times"><header><h3>FAMILY TIMES</h3><small>{v.range}{issue.ongoing?" · tydzień trwa":""}</small></header><h4>{v.title}</h4>
   <div className="fa-stats"><div><b>{v.score}</b><small>bilans walk</small></div><div><b className="fa-week-damage">{formatWarDamage(m.damageTotal)}</b><small>zapisane DMG</small></div><div><b>{formatWarDamage(m.damage)}</b><small>rekord walki{m.recordPartial?" (niepełny)":""}</small></div></div>
   <section><h5>Najwięcej DMG</h5>{issue.top.length?issue.top.map(t=><div key={t.name} className={"fa-top fa-"+["gold","silver","bronze"][t.rank-1]}><i>{t.rank}</i><b>{t.name}</b><span>{formatWarDamage(t.value)}</span></div>):<p className="fa-note">Brak zapisanych DMG w tym tygodniu.</p>}</section>
   <div className="fa-progress"><small>Progres tygodnia</small><b>{v.progress}</b></div>
   {m.unknown>0&&<p className="fa-note">Walki bez zapisanego wyniku: {m.unknown}.</p>}
   {(v.partial||v.sourceNote)&&<p className="fa-note">{v.damageNote} {v.sourceNote}</p>}</article>
  <button type="button" className="fa-primary" onClick={copy}>Kopiuj tekst na czat</button><p className="fa-note" role="status">{notice}</p>
  <Rules><p>Tydzień trwa od poniedziałku do niedzieli, osobno dla każdego sezonu. Liczby pochodzą z tych samych zapisów co ranking w Walkach, żaden gracz nie jest pomijany.</p><p>Progres porównuje 5 wpisów z tygodnia z 5 wcześniejszymi.</p><p>W tym wydaniu: {v.coverage}.</p><p>Wydania powstają z dostępnych zapisów, więc po zmianie danych mogą się zmienić.</p></Rules>
 </>;
}
export default function FamilyAchievements({data,warStatistics,user,resolveFamilyIdentity,onOpenProfile}){
 const {walki,roster,archive,talie,posiadane,ready}=data;
 const report=useMemo(()=>buildFamilyV5({walki,roster,archive,talie,posiadane,ready,statistics:warStatistics}),[walki,roster,archive,talie,posiadane,ready,warStatistics]);
 const records=useMemo(()=>buildRecords({walki,roster,archive,talie,posiadane,ready,statistics:warStatistics}),[walki,roster,archive,talie,posiadane,ready,warStatistics]);
 const own=ownDossier(roster,user,ready),player=own?report.players.find(p=>String(p.id)===String(own.id)):null;
 const [picked,setPicked]=useState(null);
 const isReady=report.ready&&records.ready;
 // Leadership logins without a player card land on the shared list instead of an empty page.
 const section=picked||(isReady&&!player?"gracze":"moje");
 return <section className="fa-root" aria-label="Osiągnięcia">
  <header className="fa-title"><Icon path={CUP} size={40}/><div><h2>Osiągnięcia</h2><p>Odznaki, rekordy i tygodnik FAMILY</p></div></header>
  <div className="fa-tabs" role="group" aria-label="Działy osiągnięć">{SECTIONS.map(([id,label])=><button type="button" key={id} aria-pressed={section===id} onClick={()=>setPicked(id)}>{label}</button>)}</div>
  {!isReady?<p className="fa-note" role="status">Osiągnięcia oczekują na potwierdzone dane.</p>:<>
   {section==="moje"&&(player?<Mine player={player} asset={resolveFamilyIdentity?.(player.id)?.emblem}/>:<p className="fa-note">To konto nie ma swojej kartoteki gracza. Odznaki wszystkich znajdziesz w dziale Gracze.</p>)}
   {section==="gracze"&&<Players players={report.players} resolve={resolveFamilyIdentity} onOpenProfile={onOpenProfile}/>}
   {section==="rekordy"&&<Records records={records}/>}
   {section==="tygodnik"&&<Weekly issues={report.issues}/>}
  </>}
 </section>;
}
