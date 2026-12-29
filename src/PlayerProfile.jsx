import {LeadershipProfile} from "./LeadershipView";
import {FamilyV5} from "./FamilyV5";
import {DossierDetails} from "./FamilyIntelligence";
import {ownDossier} from "./familyV6.mjs";
import React,{useEffect,useRef,useState} from "react";
import {CircleSelect} from "./CircleControls";
import {profileWar,profileCollection,profileExchanges} from "./playerProfile.mjs";
import {formatWarDamage} from "./walkiSeason";
import {levelStatsNote,levelProvisional,levelOmissionNote} from "./levelProgress.mjs";
import "./playerProfile.css";
import {FAMILY_HEADER_IMAGE} from "./FamilyHeader";
import FamilyIdentityImage from "./FamilyIdentityImage";

const fmt=n=>n===null?"—":n.toLocaleString("pl-PL");
const percent=n=>n===null?"—":n+"%";
const date=v=>v&&Number.isFinite(new Date(v).getTime())?new Date(v).toLocaleDateString("pl-PL"):"—";
const delta=n=>n===null?"—":(n>0?"+":"")+n;
function Metric({label,value}){return <div className="pp-metric"><small>{label}</small><strong>{value}</strong></div>;}
function Section({title,children}){return <section className="pp-section"><h3>{title}</h3>{children}</section>;}
function Trend({history}){
 if(!history.length)return <p className="pp-note">Brak zapisanych wyników.</p>;
 const max=Math.max(1,...history.map(x=>x.damage));
 const points=history.map((x,i)=>[history.length===1?150:12+276*i/(history.length-1),90-70*x.damage/max]);
 return <div className="pp-trend"><p>Obrażenia · ostatnie {history.length} wpisów</p><svg viewBox="0 0 300 106" role="img" aria-label="Wykres zapisanych obrażeń"><path d="M12 20H288 M12 55H288 M12 90H288" stroke="#42403b" strokeWidth="1" fill="none"/><polyline points={points.map(p=>p.join(",")).join(" ")} fill="none" stroke="#e9c66e" strokeWidth="2.5"/>{points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r="4" fill="#ffdf91"><title>{date(history[i].data)}: {formatWarDamage(history[i].damage)}</title></circle>)}</svg><div className="pp-trend-labels"><span>{date(history[0].data)}</span><span>{date(history.at(-1).data)}</span></div><details><summary>Wartości wykresu</summary>{history.map((x,i)=><div className="pp-trend-row" key={i}><span>{date(x.data)} · {x.name}</span><b>{formatWarDamage(x.damage)}</b></div>)}</details></div>;
}
// Current roster identity only. The portrait and decorative hero use the same
// approved resource. Keep the existing neutral artwork until the portrait loads.
// Keyed by URL at the call site so a changed/revoked assignment cannot retain art.
function ProfileHero({portrait,monogram,children}){
 const [loaded,setLoaded]=useState(false);
 const personal=Boolean(portrait&&loaded);
 return <div className={"pp-hero"+(personal?" pp-hero-personal":"")} style={personal?{"--pp-personal-artwork":'url("'+portrait.src+'")'}:undefined}>
  <FamilyIdentityImage asset={portrait} loading="eager" className={"pp-avatar"+(portrait?" pp-avatar-personal":"")} fallback={monogram} onLoad={()=>setLoaded(true)} onError={()=>setLoaded(false)}/>
  {children}
 </div>;
}
export default function PlayerProfile({warStatistics,member,roster,talie=[],posiadane={},duplikaty={},walki=[],historiaWymian=[],event=false,zalogowany={},zapiszStrukture,onClose,resolveFamilyIdentity,leadershipData,onOpenDamage,levelReady=leadershipData?.ready??true}){
 const ref=useRef(null),[adminOpen,setAdminOpen]=useState(false);
 const portrait=resolveFamilyIdentity?.(member.id)?.portrait;
 const monogram=member.nazwa.replace(/[^\p{L}\p{N}]/gu,"").slice(0,1).toUpperCase()||"F";
 const admin=zalogowany.rola==="admin"||zalogowany.rola==="zastepca";
 const own=member.nazwa===zalogowany.login;
 const war=profileWar(walki,member.nazwa,{roster,ready:levelReady,statistics:warStatistics}),c=profileCollection(member,talie,posiadane,duplikaty,event);
 const exchange=admin||own?profileExchanges(historiaWymian,member.nazwa):null;
 useEffect(()=>{const dialog=ref.current;dialog.showModal();return()=>{if(dialog.open)dialog.close();};},[]);
 return <dialog ref={ref} className="pp-dialog" aria-label={"Kartoteka gracza "+member.nazwa} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <article className="pp-body" style={{"--pp-artwork":FAMILY_HEADER_IMAGE}}>
   <header className="pp-top"><span>♛ FAMILY · KARTOTEKA GRACZA</span><button type="button" className="pp-close" aria-label="Zamknij profil" onClick={onClose}>×</button></header>
   <ProfileHero key={portrait?.src||"neutral"} portrait={portrait} monogram={monogram}>
    <div className="pp-identity"><h2>{member.nazwa}</h2><p>Członek FAMILY</p><strong>{war.level===null?"Poziom —":"L"+war.level}</strong><small>Ostatni znany odczyt: {date(war.levelDate)}{war.levelStats.points.at(-1)?.uncertain?" · ostrzeżenie OCR":war.levelStats.points.at(-1)?.verified===false?" · bez flagi":""}</small></div>
    {admin&&zapiszStrukture&&<button type="button" className="pp-menu" aria-label="Opcje administracyjne profilu" aria-expanded={adminOpen} onClick={()=>setAdminOpen(v=>!v)}>⋯</button>}
   </ProfileHero>
   {admin&&zapiszStrukture&&adminOpen&&<div className="pp-admin"><label>{event?"Krąg eventu":"Krąg kolekcji głównej"} <CircleSelect value={c.circle} label={"Krąg profilu "+member.nazwa} prefix={event?"🎉":""} onChange={k=>zapiszStrukture("czlonkowie",roster.map(p=>p.id===member.id?(event?{...p,kragEvent:k}:{...p,krag:k}):p))} style={{minHeight:44}}/></label><small>Dotychczasowy mechanizm zmiany kręgu.</small></div>}
   <DossierDetails privateVisible={admin||ownDossier(roster,zalogowany,leadershipData?.ready===true)?.id===member.id} onOpenDamage={onOpenDamage}/>
   {leadershipData&&<LeadershipProfile data={leadershipData} warStatistics={warStatistics} member={member} analysisVisible={admin||own}/>}
   {leadershipData&&<FamilyV5 data={leadershipData} user={zalogowany} member={member}/>}
   <Section title="⚔ WALKI · aktualny sezon">
    <div className="pp-metrics"><Metric label="Frekwencja" value={percent(war.attendance.procent)}/><Metric label="Średnio na wpis" value={formatWarDamage(war.average)}/><Metric label="Łączne obrażenia" value={formatWarDamage(war.total)}/><Metric label="Rekord obrażeń" value={formatWarDamage(war.record)}/><Metric label="Przyrost poziomu" value={delta(war.progress)+(levelProvisional(war.levelStats)?"*":"")}/><Metric label="Zdjęte tarcze" value={fmt(war.shields)}/></div>
    <p className="pp-note">Wpisy {war.entries}/{war.seasonBattles} · Był {war.attendance.byl} · Nie był {war.attendance.nieByl} · Usp. {war.attendance.usp} · Brak {war.attendance.brak}. Brak danych nie jest nieobecnością.</p>
    <p className="pp-note">{levelStatsNote(war.levelStats)}{levelProvisional(war.levelStats)?" · * wynik wstępny":""}</p>{war.levelStats.omittedDetails?.length>0&&<details className="pp-note"><summary>Dlaczego pominięto odczyty?</summary>{levelOmissionNote(war.levelStats)}</details>}
    <Trend history={war.history}/>
   </Section>
   <Section title={event?"🃏 KOLEKCJA EVENTOWA":"🃏 KOLEKCJA GŁÓWNA"}>
    <div className="pp-progress-head"><b>{c.owned}/{c.total} kart</b><strong>{percent(c.pct)}</strong><span>Krąg K{c.circle}</span></div>
    <div className="pp-progress" role="progressbar" aria-label="Postęp kolekcji" aria-valuenow={c.pct??undefined}><span style={{width:(c.pct??0)+"%"}}/></div>
    <div className="pp-metrics"><Metric label="Talie zamknięte" value={c.closed+"/"+c.decks}/><Metric label="Duplikaty" value={fmt(c.duplicates)}/><Metric label={c.ammoIncomplete?"AMMO znane (niepełne)":"Amunicja z zamkniętych talii"} value={fmt(c.ammo)}/></div>
    <div className="pp-awards">{c.closed>=10&&<span>👑 Mega Kolekcjoner</span>}{c.closed>=5&&<span>🏆 Kolekcjoner</span>}{c.duplicates>=10&&<span>📦 Magazynier</span>}{c.pct>=90&&<span>💎 Perfekcjonista</span>}{c.total>0&&c.closed===0&&c.owned===0&&<span>🐣 Nowicjusz</span>}</div>
   </Section>
   {exchange&&<Section title="🔄 WYMIANY · dostępne archiwum"><div className="pp-metrics"><Metric label="Potwierdzone sesje" value={exchange.assigned?exchange.confirmed+"/"+exchange.assigned:"—"}/><Metric label="Potwierdzenia (znane)" value={percent(exchange.pct)}/></div><p className="pp-note">Sesje z przypisaną wysyłką; {exchange.unknown} bez danych o potwierdzeniu. Nie jest to dowód dostarczenia kart. Archiwum jest ograniczone.</p></Section>}
   <button type="button" className="pp-bottom" onClick={onClose}>Zamknij</button>
  </article>
 </dialog>;
}
