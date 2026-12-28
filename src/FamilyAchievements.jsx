import React,{useMemo,useState} from "react";
import {buildFamilyV5} from "./familyV5.mjs";
import {buildLeadership} from "./leadership.mjs";
import {ownDossier} from "./familyV6.mjs";
import {formatWarDamage} from "./walkiSeason";
import {NOUNS,plural,TIER_LABELS,TIER_CLASSES,badgeSummary,groupAwards,nearestBadge,progressText,rankPlayers,weekView} from "./familyAchievements.mjs";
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
const ICONS={war:SWORDS,streak:SHIELD,damage:FLAME,record:TARGET,wins:CUP,priority:STAR,circles:CARDS,cards:"M7 4h10l4 6-9 11L3 10zM3 10h18M9 10l3 11 3-11",decks:"M4 8h16v12H4zM6 5h12M8 2h8M9 14l2 2 4-4",trend:WING};
const AWARD_ICONS={don:CROWN,record:TARGET,streak:SHIELD,progress:WING,collector:CARDS};
const TROPHY_ICONS={wins:CUP,streak:STAR,damage:FLAME,presence:SHIELD,cards:CARDS,active:SWORDS};
const AWARD_NAMES={don:"Don Family",record:"Egzekutor",streak:"Niezłomny",progress:"Feniks",collector:"Kolekcjoner"};
const awardValue=a=>a.unit==="damage"?formatWarDamage(a.value):a.unit==="pct"?"+"+a.value.toFixed(1).replace(".",",")+"%":a.value+" "+plural(a.value,NOUNS[a.unit==="cards"?"karty":"walki"]);
const trophyValue=t=>t.value===null?"—":t.id==="damage"?formatWarDamage(t.value):t.value.toLocaleString("pl-PL");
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
  <Rules><p>Odznaki liczymy z zapisów bieżącego sezonu dla aktualnego nicku. Nie są zapisane na stałe, więc mogą się zmienić po zmianie danych. Liczby walk i DMG to potwierdzone minimum, a brak danych nie oznacza zera. Kręgi i karty dotyczą głównej kolekcji.</p></Rules>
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
function AwardList({rows}){
 return <div className="fa-card fa-list">{rows.map(a=><div key={a.id} className="fa-award"><span className="fa-medal fa-gold"><Icon path={AWARD_ICONS[a.id]||STAR}/></span><span className="fa-grow"><small>{AWARD_NAMES[a.id]||a.title}</small><b>{a.names.join(", ")}</b></span><em>{awardValue(a)}</em></div>)}</div>;
}
function Records({hall,report}){
 const rows=groupAwards(hall.awards),don=rows.find(a=>a.id==="don"),others=rows.filter(a=>a!==don);
 const old=hall.records.filter(r=>r.season!=="Aktualny sezon");
 return <><h3 className="fa-heading">Hall of Fame</h3>
  {don&&<div className="fa-card fa-don"><Icon path={CROWN} size={46}/><small>Don Family</small><strong>{don.names.join(", ")}</strong><span>{awardValue(don)} DMG w sezonie</span></div>}
  {others.length>0&&<AwardList rows={others}/>}
  {!rows.length&&<p className="fa-note">Brak osiągnięć spełniających kryteria w dostępnych danych.</p>}
  {hall.excluded>0&&<p className="fa-note">Część wyników jest sprzeczna lub niepełna, więc ranking walk jest wstrzymany.</p>}
  {old.map((r,i)=><p key={i} className="fa-note">Rekord dostępnej historii: {r.name}, {awardValue(r)} ({r.season})</p>)}
  <h3 className="fa-heading">Trofea gangu</h3>
  <div className="fa-trophies">{report.trophies.map(t=><div key={t.id} className="fa-card fa-trophy"><Icon path={TROPHY_ICONS[t.id]||CUP} size={26}/><strong>{trophyValue(t)}</strong><b>{t.title}</b><small>{t.seasons.map(s=>s.label).join(", ")||"Brak potwierdzonego rekordu"}</small></div>)}</div>
  {hall.seasons.length>0&&<details className="fa-rules"><summary>Archiwum sezonów ({hall.seasons.length})</summary>{hall.seasons.map(s=><section key={s.key}><h4>{s.label}</h4>{s.awards.length?<AwardList rows={groupAwards(s.awards)}/>:<p>Brak wyróżnień.</p>}</section>)}<p>Nicki pochodzą z dawnych zapisów i nie są łączone z obecnymi graczami.</p></details>}
  <Rules>{rows.map(a=><p key={a.id}><b>{AWARD_NAMES[a.id]||a.title}:</b> {a.rule}</p>)}{report.trophies.map(t=><p key={t.id}><b>{t.title}:</b> {t.rule}</p>)}<p>Wyniki pochodzą z dostępnych zapisów i nie są trwałymi trofeami. Przy remisie wygrywają wszyscy.</p>{!report.archiveAvailable&&<p>Brak potwierdzonego archiwum walk.</p>}</Rules>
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
   <section><h5>Najwięcej DMG</h5>{issue.top.length?issue.top.map(t=><div key={t.name} className={"fa-top fa-"+["gold","silver","bronze"][t.rank-1]}><i>{t.rank}</i><b>{t.name}</b><span>{formatWarDamage(t.value)}</span></div>):<p className="fa-note">Brak graczy z min. 3 wpisami DMG.</p>}</section>
   <div className="fa-progress"><small>Progres tygodnia</small><b>{v.progress}</b></div>
   {m.unknown>0&&<p className="fa-note">Walki bez zapisanego wyniku: {m.unknown}.</p>}
   {(v.partial||v.sourceNote)&&<p className="fa-note">{v.damageNote} {v.sourceNote}</p>}</article>
  <button type="button" className="fa-primary" onClick={copy}>Kopiuj tekst na czat</button><p className="fa-note" role="status">{notice}</p>
  <Rules><p>Tydzień trwa od poniedziałku do niedzieli, osobno dla każdego sezonu. W zestawieniu są gracze z min. 3 poprawnymi wpisami DMG.</p><p>Progres porównuje 5 wpisów z tygodnia z 5 wcześniejszymi.</p><p>W tym wydaniu: {v.coverage}.</p><p>Wydania powstają z dostępnych zapisów, więc po zmianie danych mogą się zmienić.</p></Rules>
 </>;
}
export default function FamilyAchievements({data,user,resolveFamilyIdentity,onOpenProfile}){
 const {walki,roster,archive,talie,posiadane,ready}=data;
 const report=useMemo(()=>buildFamilyV5({walki,roster,archive,talie,posiadane,ready}),[walki,roster,archive,talie,posiadane,ready]);
 const hall=useMemo(()=>buildLeadership({walki,roster,archive,talie,posiadane,ready}),[walki,roster,archive,talie,posiadane,ready]);
 const own=ownDossier(roster,user,ready),player=own?report.players.find(p=>String(p.id)===String(own.id)):null;
 const [picked,setPicked]=useState(null);
 const isReady=report.ready&&hall.ready;
 // Leadership logins without a player card land on the shared list instead of an empty page.
 const section=picked||(isReady&&!player?"gracze":"moje");
 return <section className="fa-root" aria-label="Osiągnięcia">
  <header className="fa-title"><Icon path={CUP} size={40}/><div><h2>Osiągnięcia</h2><p>Odznaki, rekordy i tygodnik FAMILY</p></div></header>
  <div className="fa-tabs" role="group" aria-label="Działy osiągnięć">{SECTIONS.map(([id,label])=><button type="button" key={id} aria-pressed={section===id} onClick={()=>setPicked(id)}>{label}</button>)}</div>
  {!isReady?<p className="fa-note" role="status">Osiągnięcia oczekują na potwierdzone dane.</p>:<>
   {section==="moje"&&(player?<Mine player={player} asset={resolveFamilyIdentity?.(player.id)?.emblem}/>:<p className="fa-note">To konto nie ma swojej kartoteki gracza. Odznaki wszystkich znajdziesz w dziale Gracze.</p>)}
   {section==="gracze"&&<Players players={report.players} resolve={resolveFamilyIdentity} onOpenProfile={onOpenProfile}/>}
   {section==="rekordy"&&<Records hall={hall} report={report}/>}
   {section==="tygodnik"&&<Weekly issues={report.issues}/>}
  </>}
 </section>;
}
