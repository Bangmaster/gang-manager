import {useId} from "react";
import {WAR_BADGES,WAR_BADGE_PALETTES} from "./walkiSeasonBadges";
import {compareWarSeasons,formatWarDamage} from "./walkiSeason";
const delta=(n,unit)=>n===null?"—":(n>0?"+":"")+n.toLocaleString("pl-PL",{maximumFractionDigits:1})+unit;
export function WarComparison({walki,previous,readonly}){
 if(!previous)return null;
 const c=compareWarSeasons(walki,previous.walki||[]);
 const metrics=[["Łączne obrażenia",c.damage,"%",formatWarDamage(c.now.obrazenia),formatWarDamage(c.old.obrazenia)],["Średnio na walkę",c.average,"%",formatWarDamage(c.now.srednia),formatWarDamage(c.old.srednia)],["Skuteczność",c.wins," p.p.",c.now.skutecznosc===null?"—":c.now.skutecznosc+"%",c.old.skutecznosc===null?"—":c.old.skutecznosc+"%"],["Frekwencja",c.attendance," p.p.",c.now.frekwencja===null?"—":c.now.frekwencja.toFixed(1)+"%",c.old.frekwencja===null?"—":c.old.frekwencja.toFixed(1)+"%"]];
 return <details className="war-section war-comparison"><summary>📊 Rozwój FAMILY <small>Porównanie sezonów</small></summary><div className="war-content"><p className="war-note">Ten sezon: {c.now.walki} walk · poprzedni ({previous.sezon||"archiwum"}): {c.old.walki} walk. {!readonly&&"Aktualny sezon trwa; suma nie jest porównaniem równych okresów."}</p>
 {!c.now.walki||!c.old.walki?<p className="war-note">Za mało danych do porównania.</p>:metrics.map(([label,n,unit,now,old])=><div key={label} className="war-comparison-row"><b>{label}</b><strong className={n===null||n===0?"":n>0?"war-positive":"war-negative"}>{delta(n,unit)}</strong><small>{now} vs {old}</small></div>)}
 <p className="war-note">Frekwencja: tylko potwierdzone statusy w zapisanych wierszach. Znane: {c.now.byl+c.now.nieByl} vs {c.old.byl+c.old.nieByl}; brak: {c.now.brak} vs {c.old.brak}; usp.: {c.now.usp} vs {c.old.usp}. Zmiany składu i brak wpisów ograniczają porównywalność.</p></div></details>;
}
export function WarCommand({report}){
 const sections=[["absences","Potwierdzone nieobecności na ważnych walkach","war-negative"],["falling","Spadająca forma","war-negative"],["rising","Rosnąca forma","war-positive"],["missing","Braki danych do uzupełnienia",""]];
 return <details className="war-section war-command"><summary>🎖️ Centrum dowodzenia <small>Administracja · bez AI</small></summary><div className="war-content"><p className="war-note">Aktualni członkowie. Forma: ostatnie 3 vs poprzednie 3 zapisane wyniki, zmiana co najmniej 25%. Brak danych przed pierwszym wpisem nie jest nieobecnością. Sygnały do weryfikacji, nie automatyczne decyzje kadrowe.</p>{sections.map(([key,label,color])=><div className="war-command-group" key={key}><h4>{label} <strong className={color}>{report[key].length}</strong></h4>{report[key].length?report[key].map(x=><div className="war-command-row" key={x.nazwa}><span>{x.nazwa}</span><b className={color}>{x.noEntries?"Brak wpisów":key==="rising"||key==="falling"?delta(x.value,"%"):x.value}</b></div>):<p className="war-note">Brak sygnałów w dostępnych danych.</p>}</div>)}</div></details>;
}

export function WarBadge({title,fallback,small=false}){
 const id=useId(),def=WAR_BADGES[title];
 if(!def)return <span className="war-badge-fallback" aria-hidden="true">{fallback}</span>;
 const [motif,palette,path]=def,[light,dark,base]=WAR_BADGE_PALETTES[palette];
 return <svg className={"war-badge"+(small?" war-badge-small":"")} data-badge={motif} viewBox="0 0 64 72" aria-hidden="true" focusable="false">
  <defs><linearGradient id={id} x1="0" x2="1" y1="0" y2="1"><stop stopColor={light}/><stop offset=".52" stopColor={dark}/><stop offset="1" stopColor={light}/></linearGradient></defs>
  <path d="M32 2 59 12 56 48Q50 62 32 70Q14 62 8 48L5 12Z" fill={base} stroke={dark} strokeWidth="2"/>
  <path d="M32 7 54 15 51 46Q45 57 32 64Q19 57 13 46L10 15Z" fill="#141315" stroke={light} strokeWidth="1.2"/>
  <path d="M12 43 6 36M14 50 7 46M19 56 12 55M52 43 58 36M50 50 57 46M45 56 52 55" stroke={light} strokeWidth="1.5" strokeLinecap="round"/>
  <g transform="translate(9 11) scale(.96)"><path d={path} fill={"url(#"+id+")"} fillRule="evenodd" stroke={dark} strokeWidth=".55"/></g>
  <path d="M26 61H38" stroke={light} strokeWidth="1.3"/>
 </svg>;
}
export function WarBadgeGallery({awards}){
 const earned=new Map();
 for(const [name,list] of Object.entries(awards))for(const item of list){if(!earned.has(item.tytul))earned.set(item.tytul,[]);earned.get(item.tytul).push(name);}
 return <details className="war-section war-badge-gallery"><summary>🏛️ Galeria odznak <small>20 emblematów FAMILY</small></summary><div className="war-content"><p className="war-note">Przyznane na podstawie zapisanych danych. Puste odznaki nie zostały zdobyte w wybranym sezonie.</p><div className="war-badge-grid">{Object.keys(WAR_BADGES).map(title=><div key={title} className={"war-badge-card"+(earned.has(title)?" earned":"")}><WarBadge title={title}/><b>{title}</b><small>{earned.get(title)?.join(", ")||"Nieprzyznana"}</small></div>)}</div></div></details>;
}
