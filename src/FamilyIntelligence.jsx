import React,{useEffect,useRef,useState} from "react";
import {MODES,allowedMultipliers,optionalNumber,damageScenario,eventScenario} from "./familyV6.mjs";
import "./familyV6.css";
const fmt=n=>n===null||n===undefined?"—":Number(n).toLocaleString("pl-PL",{maximumFractionDigits:2});
const names={damage:"Kalkulator obrażeń",event:"Kalkulator eventu"};
function Launch({icon,title,description,onClick,disabled}){
 return <button type="button" className="f6-launch" disabled={disabled} onClick={onClick}><span className="f6-icon" aria-hidden="true">{icon}</span><span><b>{title}</b><small>{description}</small></span><i aria-hidden="true">›</i></button>;
}
export function IntelligenceEntry({onOpen}){
 return <section className="f6 f6-entry" aria-label="FAMILY INTELLIGENCE"><Launch icon="♛" title="FAMILY INTELLIGENCE" description="Twój profil, kalkulator obrażeń i eventu." onClick={onOpen}/></section>;
}
export function NumericField({label,value,onChange,decimal=false,signed=false,placeholder="Nieznane",min=0,max=1e9}){
 const parsed=optionalNumber(value,{min:signed?-max:min,max,integer:!decimal});
 return <label className="f6-field">{label}<input type="text" inputMode={decimal||signed?"decimal":"numeric"} value={value} maxLength={14} placeholder={placeholder} aria-invalid={value!==""&&parsed===null} onChange={e=>onChange(e.target.value)}/></label>;
}
export function ModeFields({mode,multiplier,onMode,onMultiplier,disabled=false}){
 return <div className="f6-grid"><label className="f6-field">Tryb gry<select value={mode} disabled={disabled} onChange={e=>onMode(e.target.value)}>{Object.entries(MODES).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label className="f6-field">Mnożnik<select value={multiplier} disabled={disabled} onChange={e=>onMultiplier(Number(e.target.value))}>{allowedMultipliers(mode).map(m=><option key={m} value={m}>×{m}</option>)}</select></label></div>;
}
export function Calculator({type}){
 const [mode,setMode]=useState("walki"),[multiplier,setMultiplier]=useState(100);
 const [attack,setAttack]=useState(""),[critical,setCritical]=useState(""),[ammo,setAmmo]=useState(""),[series,setSeries]=useState(false),[bonus,setBonus]=useState(""),[unblocked,setUnblocked]=useState(true);
 const [current,setCurrent]=useState(""),[target,setTarget]=useState("");
 const dm=damageScenario({mode,multiplier,attack:optionalNumber(attack),critical:optionalNumber(critical),ammo:optionalNumber(ammo),seriesBonus:series?optionalNumber(bonus,{max:1000,integer:false}):0,unblocked});
 const ev=eventScenario({mode,multiplier,current:optionalNumber(current),target:optionalNumber(target)});
 const changeMode=m=>{setMode(m);if(!allowedMultipliers(m).includes(multiplier))setMultiplier(100);};
 return <div className="f6-calculator">
  <div className="f6-card"><ModeFields mode={mode} multiplier={multiplier} onMode={changeMode} onMultiplier={setMultiplier}/><small>W grze dostępność zależy również od zapasu ammo.</small></div>
  {type==="damage"?<>
   <div className="f6-result"><small>JEŚLI TRAFISZ KRYTYK</small><strong data-testid="f6-critical">{fmt(dm?.critical)}</strong><small>obrażeń przy wybranych warunkach</small><div className="f6-line"><span>Zwykły atak</span><b data-testid="f6-normal">{fmt(dm?.normal)}</b></div></div>
   <p className="f6-note">Scenariusz, nie gwarantowany wynik. Liniowe skalowanie z mnożnikiem jest hipotezą do pomiaru.</p>
   <div className="f6-card"><h3>Twój scenariusz</h3><div className="f6-grid"><NumericField label="Zwykły atak" value={attack} onChange={setAttack}/><NumericField label="Krytyk" value={critical} onChange={setCritical}/></div><small>Wpisz efektywne wartości widoczne w grze (z wyposażeniem). Nie dodajemy bonusów ponownie.</small>
    <details><summary>Więcej ustawień</summary><div className="f6-grid"><NumericField label="Zapas ammo" value={ammo} onChange={setAmmo}/><label className="f6-field">Seria<select value={series?"on":"off"} onChange={e=>setSeries(e.target.value==="on")}><option value="off">Bez bonusu</option><option value="on">Własne założenie</option></select></label></div>{series&&<NumericField label="Założony bonus serii (%)" value={bonus} onChange={setBonus} max={1000} decimal/>}<label className="f6-field">Warunki celu<select value={unblocked?"clear":"unknown"} onChange={e=>setUnblocked(e.target.value==="clear")}><option value="clear">Cel bez blokady (scenariusz)</option><option value="unknown">Kamizelka / efekty nieznane</option></select></label><div className="f6-line"><span>Losowania bez odzysku</span><b>{fmt(dm?.spins)}</b></div><p className="f6-note">Supertrafienie ×2 bazowego trafienia. Wpływ bonusu serii na supertrafienia jest hipotezą.</p></details>
   </div>
   <div className="f6-card"><details><summary>Wszystkie rodzaje trafień</summary><div className="f6-grid">{[["Zwykły atak",dm?.normal],["Krytyk",dm?.critical],["Superatak",dm?.super],["Superkrytyk",dm?.supercritical]].map(([l,v])=><div className="f6-mini" key={l}><small>{l}</small><b>{fmt(v)}</b></div>)}</div><p className="f6-note">Szanse trafień i oczekiwane DMG: brak skalibrowanych danych.</p></details></div>
  </>:<>
   <div className="f6-card"><h3>Twój cel</h3><div className="f6-grid"><NumericField label="Masz punktów" value={current} onChange={setCurrent}/><NumericField label="Potrzebujesz" value={target} onChange={setTarget}/></div></div>
   <div className="f6-result"><small>DO NAGRODY BRAKUJE</small><strong data-testid="f6-missing">{fmt(ev?.missing)}</strong><small>punktów</small>{ev?.progress!==null&&ev?.progress!==undefined&&<div className="f6-bar" role="progressbar" aria-label="Postęp celu" aria-valuenow={Math.round(ev.progress)}><i style={{width:ev.progress+"%"}}/></div>}</div>
   <div className="f6-card"><h3>Punkty za losowanie</h3>{ev?.points.map((v,i)=><div className="f6-line" key={i}><span>{i} {i===1?"symbol eventowy":"symbole eventowe"}{!ev.observed[i]&&<small> · hipoteza</small>}</span><b>{fmt(v)} pkt</b></div>)}<p className="f6-note">×100: 1/2/3 symbole zgodne z obserwacją właściciela. ×250: obserwacja dwóch symboli. Pozostałe wartości są hipotezą. Brak danych o szansach i przewidywanym koszcie ammo.</p></div>
  </>}
 </div>;
}
// Open this native dialog only from a logged-in view; no database or network access.
export function IntelligenceDialog({page,onPage,onClose,onOpenOwn,ownAvailable}){
 const ref=useRef(null);
 useEffect(()=>{const d=ref.current;d.showModal();return()=>{if(d.open)d.close();};},[]);
 return <dialog ref={ref} className="f6 f6-dialog" aria-label="FAMILY INTELLIGENCE" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <article className="f6-body">
   <header className="f6-top"><div><b>♛ FAMILY V6</b><small>INTELLIGENCE EDITION</small></div><button type="button" aria-label={page==="home"?"Zamknij Intelligence":"Powrót do Intelligence"} onClick={page==="home"?onClose:()=>onPage("home")}>{page==="home"?"×":"‹ Powrót"}</button></header>
   {page==="home"?<><div className="f6-hero"><span aria-hidden="true">♛</span><h2>Witaj w FAMILY</h2><p>Co chcesz dzisiaj sprawdzić?</p></div><Launch icon="♙" title="Mój profil" description={ownAvailable?"Twój rozwój, rekordy i wyposażenie.":"Brak jednoznacznego profilu w aktualnym składzie."} onClick={onOpenOwn} disabled={!ownAvailable}/><Launch icon="◎" title={names.damage} description="Obrażenia przy wybranym mnożniku." onClick={()=>onPage("damage")}/><Launch icon="◆" title={names.event} description="Sprawdź, ile punktów brakuje do nagrody." onClick={()=>onPage("event")}/></>:<><div className="f6-hero f6-hero-small"><small>AMMO LAB</small><h2>{names[page]}</h2><p>{page==="damage"?"Wybierz mnożnik. Wynik pokazuje obrażenia, jeśli nastąpi trafienie.":"Sprawdź brakujące punkty i wartość symboli."}</p></div><Calculator key={page} type={page}/></>}
  </article>
 </dialog>;
}
export function DossierDetails({privateVisible,onOpenDamage}){
 return <section className="f6 f6-dossier" aria-label="DOSSIER"><details><summary>♛ DOSSIER · karta gracza</summary><div className="f6-line"><span>Data dołączenia / staż</span><b>Nieudokumentowane</b></div><div className="f6-line"><span>Awanse i powroty</span><b>Brak potwierdzenia</b></div><p className="f6-note">Rekordy, rozwój, odznaki i kolekcja poniżej pochodzą z dostępnych zapisów bieżącego sezonu. Dawnych nicków nie łączymy automatycznie.</p>{privateVisible&&<><h3>Twój atak i wyposażenie</h3><div className="f6-grid"><div className="f6-mini"><small>Zwykły atak</small><b>—</b></div><div className="f6-mini"><small>Krytyk</small><b>—</b></div></div><p className="f6-note">Brak udokumentowanego odczytu wyposażenia i ataku. Kalkulator korzysta z ręcznie wpisanych wartości, nie z DMG walk.</p>{onOpenDamage&&<button type="button" className="f6-primary" onClick={onOpenDamage}>Sprawdź obrażenia ›</button>}</>}</details></section>;
}
