import React,{useMemo,useState} from "react";
import {buildFamilyV5,LEGACY_TIERS} from "./familyV5.mjs";
import {formatWarDamage} from "./walkiSeason";
import "./familyV5.css";

const format=(v,unit)=>v===null||v===undefined?"—":unit==="DMG"?formatWarDamage(v):v.toLocaleString("pl-PL",{maximumFractionDigits:1})+(unit==="%"?"%":"");
const tierClass=["bronze","silver","gold","legend"];
const maySeeTrend=(player,user)=>user?.rola==="admin"||user?.rola==="zastepca"||player.name===user?.login;
const visibleValue=(award,privateAllowed)=>award.id!=="trend"||privateAllowed;
function Bar({value,label}){
 return <div className="fv5-track" role="progressbar" aria-label={label} aria-valuenow={value??undefined}><span style={{width:(value??0)+"%"}}/></div>;
}
function Medal({a}){return <span aria-hidden="true" className={"fv5-medal "+tierClass[a.tier]+(a.earned?"":" locked")}>{a.icon}</span>;}
function LegacyBoard({player,user}){
 const [filter,setFilter]=useState("all"),[selected,setSelected]=useState(null);
 if(!player)return <p className="fv5-note">Brak jednoznacznego profilu.</p>;
 const allowed=maySeeTrend(player,user),awards=player.awards;
 const earned=awards.filter(a=>a.earned),list=awards.filter(a=>filter==="all"||(filter==="earned"&&a.earned)||(filter==="locked"&&!a.earned)||(filter==="near"&&!a.earned&&visibleValue(a,allowed)&&a.progress!==null&&a.progress>=60));
 const detail=selected&&awards.find(a=>a.id+":"+a.tier===selected);
 return <>
  <div className="fv5-hero"><span aria-hidden="true" className="fv5-avatar">♛</span><div><h3>{player.name}</h3><span className="fv5-note">Bieżący sezon · potwierdzone zapisy</span></div></div>
  <div className="fv5-stats"><div><strong>{earned.length}/40</strong><small>Odznaki</small></div><div><strong>{earned.filter(a=>a.tier===2).length}</strong><small>Złote</small></div><div><strong>{earned.filter(a=>a.tier===3).length}</strong><small>Legendarne</small></div></div>
  <div className="fv5-progress-label"><span>Kolekcja odznak</span><b>{Math.round(earned.length/40*100)}%</b></div><Bar value={earned.length/40*100} label="Kolekcja odznak"/>
  <div className="fv5-filters">{[["all","Wszystkie"],["earned","Zdobyte"],["locked","Zablokowane"],["near","Blisko celu"]].map(([id,label])=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>{setFilter(id);setSelected(null);}}>{label}</button>)}</div>
  <div className="fv5-grid">{list.map(a=>{
   const id=a.id+":"+a.tier,show=visibleValue(a,allowed);
   return <React.Fragment key={id}><button type="button" className={"fv5-award"+(a.earned?"":" locked")} aria-expanded={selected===id} onClick={()=>setSelected(v=>v===id?null:id)}>
    <Medal a={a}/><b>{a.title}</b><small>{LEGACY_TIERS[a.tier]}</small>{show&&<Bar label={"Postęp "+a.title} value={a.progress}/>}
    <span>{a.earned?"✓ Zdobyta":!show?"Prywatny postęp":a.value===null?"Brak danych":format(a.value,a.unit)+" / "+format(a.target,a.unit)}</span>
   </button>{selected===id&&detail&&<section className="fv5-detail" aria-label="Szczegóły odznaki"><Medal a={detail}/><h3>{detail.title} · {LEGACY_TIERS[detail.tier]}</h3><p>{detail.rule} · próg {format(detail.target,detail.unit)}</p>{visibleValue(detail,allowed)?<p>{detail.value===null?"Brak potwierdzonych danych.":detail.earned?"Warunek spełniony.":"Pozostało: "+format(detail.target-detail.value,detail.unit)}</p>:<p>Dokładny progres jest widoczny we własnej kartotece i dla kierownictwa.</p>}<button type="button" onClick={()=>setSelected(null)}>Zamknij szczegóły</button></section>}</React.Fragment>;
  })}</div>
  {!list.length&&<p className="fv5-note">Brak odznak w tej kategorii.</p>}

  <p className="fv5-note">Odznaki wyliczane z dostępnych danych bieżącego sezonu według aktualnych nicków; nie są zapisane na stałe. Liczby walk i DMG pokazują potwierdzone minimum; brak danych nie jest zerem. Kolekcja główna.</p>
 </>;
}
function TrophyRoom({report}){
 const [selected,setSelected]=useState(null);
 const detail=report.trophies.find(t=>t.id===selected);
 return <><h3>TROPHY ROOM</h3><div className="fv5-grid fv5-trophies">{report.trophies.map(t=><button type="button" key={t.id} className="fv5-trophy" aria-expanded={selected===t.id} onClick={()=>setSelected(v=>v===t.id?null:t.id)}><span aria-hidden="true">{t.icon}</span><strong>{format(t.value,t.id==="damage"?"DMG":"")}</strong><b>{t.title}</b><small>{t.seasons.map(s=>s.label).join(" · ")||"Brak potwierdzonego rekordu"}</small></button>)}</div>
 {detail&&<section className="fv5-detail" aria-label="Szczegóły trofeum"><h3>{detail.title}</h3><p>{detail.rule}</p><p>{detail.seasons.map(s=>s.label).join(" · ")||"Brak wyniku."}</p><button type="button" onClick={()=>setSelected(null)}>Zamknij szczegóły</button></section>}
 <p className="fv5-note">Rekordy dostępnych zweryfikowanych walk, remisy ex aequo. Kolekcja tylko bieżąca; nie są to trwałe trofea. {!report.archiveAvailable?"Brak potwierdzonego archiwum walk.":""}</p></>;
}
const issueDate=s=>s.split("-").reverse().join(".");
const titleFor=m=>m.wins>m.losses?"FAMILY NA FALI":m.wins<m.losses?"RODZINA WALCZY DALEJ":"TYDZIEŃ Z FAMILY";
function Times({report}){
 const [key,setKey]=useState(null),[notice,setNotice]=useState("");
 const issue=report.issues.find(i=>i.key===key)||report.issues[0];
 if(!issue)return <p className="fv5-note">Brak potwierdzonych walk do wydania.</p>;
 const m=issue.metrics,range=issueDate(issue.start)+" – "+issueDate(issue.end),title=titleFor(m);
 const hero=issue.hero?issue.hero.names.join(", "):"Brak próbki min. 3 wpisów";
 const progress=issue.progress?issue.progress.names.join(", ")+" · +"+format(issue.progress.value,"%"):issue.comparable?"Brak dodatniego progresu":"Brak porównywalnej próbki (5 + 5)";
 const coverage=m.damageRows+"/"+m.observations+" poprawnych wierszy DMG · "+m.damageBattles+"/"+m.battles+" walk z DMG";
 const partial=m.completeDamageBattles<m.battles||issue.sourceInvalid>0;
 const damageNote=partial?"Niepełny zapis — tylko potwierdzone DMG.":"Wszystkie dostępne wiersze DMG poprawne.";
 const record=format(m.damage,"DMG")+(m.recordPartial?" (niepełny zapis)":"");
 const sourceNote=issue.sourceInvalid?"Pominięto nieprawidłowe lub sprzeczne zapisy sezonu.":"";
 const copy=async()=>{try{if(!navigator.clipboard?.writeText)throw Error();await navigator.clipboard.writeText(["THE FAMILY TIMES",range,issue.season,title,"Wygrane: "+m.wins+" / przegrane: "+m.losses+" / nieznane: "+m.unknown,"Zapisane DMG: "+format(m.damageTotal,"DMG"),coverage,damageNote,sourceNote,"Bohater (min. 3 wpisy): "+hero,"Progres (5 wpisów w tygodniu vs 5 wcześniejszych): "+progress,"Rekord zapisanych DMG: "+record,"Wydanie z dostępnych zapisów, nie trwałe archiwum."].join("\n"));setNotice("Tekst skopiowany.");}catch{setNotice("Kopiowanie niedostępne w tej przeglądarce.");}};
 return <><label className="fv5-label">Wybierz tydzień<select value={issue.key} onChange={e=>{setKey(e.target.value);setNotice("");}}>{report.issues.map(i=><option key={i.key} value={i.key}>{issueDate(i.start)} · {i.season}</option>)}</select></label>
  <article className="fv5-paper"><header><small>TYGODNIK FAMILY · {issue.ongoing?"W TOKU":"DOSTĘPNA HISTORIA"}</small><h3>THE FAMILY TIMES</h3><small>{range} · {issue.season}</small></header><h4>{title}</h4><p className="fv5-lede">Podsumowanie {m.battles} zapisanych walk.</p><div className="fv5-seal" aria-hidden="true">♛<small>FAMILY FOREVER</small></div><div className="fv5-columns"><div><b>Bilans tygodnia</b><strong>{m.wins} : {m.losses}</strong><p>Wygrane / przegrane · {m.unknown} nieznanych</p><b>Zapisane DMG</b><strong className="fv5-dmg-value">{format(m.damageTotal,"DMG")}</strong><p>{coverage}</p><p>{damageNote}</p></div><div><b>Bohater tygodnia</b><p>{hero}</p><b>Największy progres</b><p>{progress}</p><b>Rekord zapisanych DMG</b><p>{record}</p></div></div>{sourceNote&&<p>{sourceNote}</p>}<footer>HONOR · LOJALNOŚĆ · RODZINA</footer></article>
  <button type="button" className="fv5-copy" onClick={copy}>Kopiuj tekst wydania</button><p className="fv5-note" role="status">{notice||"Wydania odtwarzane z dostępnych zapisów tygodnia (pon.–niedz., Polska), osobno dla każdego sezonu. Nie gwarantują kompletności ani niezmienności."}</p></>;
}
function V5Content({data,user,member}){
 const report=useMemo(()=>buildFamilyV5(data),[data]);
 const [tab,setTab]=useState("legacy"),[id,setId]=useState(null);
 if(!report.ready)return <p className="fv5-note" role="status">V5 oczekuje na potwierdzone dane.</p>;
 const player=member?report.players.find(p=>p.id===member.id):report.players.find(p=>String(p.id)===id)||report.players.find(p=>p.name===user?.login)||report.players[0];
 if(member)return <LegacyBoard key={String(member.id)} player={player} user={user}/>;
 return <><div className="fv5-tabs" aria-label="Moduły FAMILY V5">{[["legacy","♛","LEGACY"],["trophy","🏆","TROPHY ROOM"],["times","▤","FAMILY TIMES"]].map(([value,icon,label])=><button type="button" key={value} aria-pressed={tab===value} onClick={()=>setTab(value)}><span aria-hidden="true">{icon}</span>{label}</button>)}</div>
 {tab==="legacy"&&<>{player&&<label className="fv5-label">Profil gracza<select value={String(player.id)} onChange={e=>setId(e.target.value)}>{report.players.map(p=><option key={p.id} value={String(p.id)}>{p.name}</option>)}</select></label>}<LegacyBoard key={String(player?.id)} player={player} user={user}/></>}
 {tab==="trophy"&&<TrophyRoom report={report}/>}
 {tab==="times"&&<Times report={report}/>}
 </>;
}
export function FamilyV5({data,user,member}){
 const [open,setOpen]=useState(false);
 return <section className="fv5-panel" aria-label={member?"FAMILY LEGACY profil":"FAMILY V5"}><button type="button" className="fv5-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><span aria-hidden="true">♛</span><span><b>{member?"FAMILY LEGACY":"FAMILY V5 · LEGACY EDITION"}</b><small>{member?"40 odznak gracza":"Osiągnięcia · trofea · tygodnik"}</small></span><strong aria-hidden="true">{open?"−":"+"}</strong></button>{open&&<V5Content data={data} user={user} member={member}/>}</section>;
}
