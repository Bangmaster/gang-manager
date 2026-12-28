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
function V5Content({data,user,member}){
 const report=useMemo(()=>buildFamilyV5(data),[data]);
 if(!report.ready)return <p className="fv5-note" role="status">V5 oczekuje na potwierdzone dane.</p>;
 return <LegacyBoard key={String(member.id)} player={report.players.find(p=>p.id===member.id)} user={user}/>;
}
// Player dossier only. The gang-wide view lives in FamilyAchievements.
export function FamilyV5({data,user,member}){
 const [open,setOpen]=useState(false);
 return <section className="fv5-panel" aria-label="FAMILY LEGACY profil"><button type="button" className="fv5-toggle" aria-expanded={open} onClick={()=>setOpen(v=>!v)}><span aria-hidden="true">♛</span><span><b>FAMILY LEGACY</b><small>40 odznak gracza</small></span><strong aria-hidden="true">{open?"−":"+"}</strong></button>{open&&<V5Content data={data} user={user} member={member}/>}</section>;
}
