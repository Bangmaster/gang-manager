import React,{useState,useEffect,useLayoutEffect,useRef} from "react";
import {FamilyCrown} from "./FamilyHeader";
import {MOTYWY,ROZMIARY,DEFAULT_APPEARANCE,normalizeAppearance,readAppearance,saveAppearance,nextNavigationVisibility} from "./familyAppearance.mjs";
import "./familyAppearance.css";
import "./familyThemes.css";

export function useWyglad(){
 const [wyglad,setState]=useState(()=>{try{return readAppearance(window.localStorage);}catch{return {...DEFAULT_APPEARANCE};}});
 const [storageOk,setStorageOk]=useState(true);
 const current=useRef(wyglad);
 const setWyglad=patch=>{
  const merged=normalizeAppearance({...current.current,...patch});
  current.current=merged;
  setState(merged);
  let ok=false;
  try{ok=saveAppearance(window.localStorage,merged);}catch{}
  setStorageOk(ok);
 };
 return [wyglad,setWyglad,MOTYWY[wyglad.motyw],storageOk];
}

export function useAppearanceNavigation(wyglad,activeTab){
 const [navHidden,setNavHidden]=useState(false);
 const navScroll=useRef(0),appearanceScrollRef=useRef(null);
 useEffect(()=>{
  navScroll.current=appearanceScrollRef.current?.scrollTop||0;
  setNavHidden(false);
 },[wyglad.uklad,wyglad.widocznosc,activeTab]);
 const handleAppearanceScroll=e=>{
  if(wyglad.widocznosc!=="auto")return;
  const top=Math.max(0,e.currentTarget.scrollTop);
  if(top<=4||Math.abs(top-navScroll.current)>=24){
   const previous=navScroll.current;
   navScroll.current=top;
   const focused=!!(document.activeElement?.matches(":focus-visible")&&document.activeElement?.closest(".family-nav"));
   setNavHidden(old=>nextNavigationVisibility(previous,top,old,focused));
  }
 };
 return {appearanceScrollRef,handleAppearanceScroll,navHidden:wyglad.widocznosc==="auto"&&navHidden};
}

export function MotywStyle({ motyw, rozmiar }) {
  // Gold never sets the attribute, so none of the district rules can reach it.
  const district = motyw===MOTYWY.gold?undefined:Object.keys(MOTYWY).find(id=>MOTYWY[id]===motyw);
  useLayoutEffect(()=>{
    const root=document.documentElement;
    if(!district)return undefined;
    root.setAttribute("data-family-theme",district);
    return ()=>root.removeAttribute("data-family-theme");
  },[district]);
  const r = ROZMIARY[rozmiar] || 14;
  const fnt = motyw.font || "'Georgia',serif";
  const parts = [
    ":root{",
    "--bg:"+motyw.bg+";",
    "--card:"+motyw.card+";",
    "--border:"+motyw.border+";",
    "--accent:"+motyw.accent+";",
    "--accent2:"+motyw.accent2+";",
    "--text:"+motyw.text+";",
    "--muted:"+motyw.muted+";",
    "--btn:"+motyw.btn+";",
    "--btn-text:"+motyw.btnText+";",
    "--fnt:"+r+"px;",
    "--font:"+fnt+";",
    "--card-solid:color-mix(in srgb,"+motyw.bg+" 80%,white 20%);",
    ...(motyw===MOTYWY.gold?[]:[
      "--family-tone:"+motyw.accent+";",
      "--family-tone-secondary:"+motyw.accent2+";",
      "--family-surface:color-mix(in srgb,"+motyw.bg+" 87%,"+motyw.accent+" 13%);",
      "--family-panel:color-mix(in srgb,"+motyw.bg+" 94%,"+motyw.accent+" 6%);",
      "--family-line:color-mix(in srgb,"+motyw.bg+" 55%,"+motyw.accent+" 45%);",
      "--family-muted:"+motyw.muted+";",
      "--family-ink:"+motyw.text+";",
      "--family-button:"+motyw.btn+";",
      "--family-button-text:"+motyw.btnText+";",
    ]),
    "}",
    "html{font-size:"+r+"px!important;-webkit-text-size-adjust:"+r+"px!important}",
    ".gang-main-content *{font-size:inherit}",
    "body,#root{background:"+motyw.bg+"!important;color:"+motyw.text+"!important;font-family:"+fnt+"!important;font-size:"+r+"px!important}",
    "div,span,p,label,li{font-family:"+fnt+"!important}",
    "button{font-family:"+fnt+"!important;font-size:"+r+"px}",
    "input,textarea,select{background:color-mix(in srgb,"+motyw.bg+" 85%,white 15%)!important;color:"+motyw.text+"!important;border-color:"+motyw.border+"!important;font-family:"+fnt+"!important;font-size:"+r+"px!important}",
    "input::placeholder,textarea::placeholder{color:"+motyw.muted+"!important;opacity:1!important}",
    "::-webkit-scrollbar{width:3px;height:3px}",
    "::-webkit-scrollbar-track{background:"+motyw.bg+"}",
    "::-webkit-scrollbar-thumb{background:"+motyw.border+";border-radius:2px}",
    "::selection{background:"+motyw.accent+"44;color:"+motyw.text+"}",
  ].join("");
  return <style>{parts}</style>;
}

const ICON_PATHS={
 dane:<><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M9 9v11"/></>,
 osiagniecia:<path d="M7 4h10v5a5 5 0 0 1-10 0ZM7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3M12 14v4M8 20h8"/>,
 duplikaty:<><rect x="7" y="7" width="13" height="13" rx="2"/><path d="M16 7V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h2M11 13h5m-2.5-2.5v5"/></>,
 aktywna:<><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V2h6v2M8 10h8M8 14h8M8 18h5"/></>,
 walki:<><path d="m3 3 6 1 11 14-2 2L5 9 3 3Zm18 0-6 1-3 4m-3 4-5 6 2 2 5-5M14 18l4-4M6 14l4 4"/></>,
 generatory:<path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>,
 wynik:<path d="m13 2-9 12h7l-1 8 10-13h-7l1-7Z"/>,
 wynikV3:<><path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5"/></>,
 wynikV4:<><path d="m12 3 8 3v6c0 4-4 7-8 9-4-2-8-5-8-9V6l8-3Z"/><path d="m8 12 3 3 5-6"/></>,
 gangi:<><path d="M4 20V4m0 16h17M8 15l4-4 4 2 5-7m-5 0h5v5"/></>,
 raport:<><path d="M5 3h10l4 4v14H5zM15 3v5h4M8 12h8M8 16h8"/></>,
 edycja:<><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M4 10h16M10 10v10M14 15h3m-1.5-1.5v3"/></>,
 edycja_event:<><rect x="3" y="7" width="18" height="14" rx="2"/><path d="M3 11h18M12 7v14M12 7C7 7 6 1 9 3c2 1 3 4 3 4Zm0 0c5 0 6-6 3-4-2 1-3 4-3 4Z"/></>,
 czlonkowie:<><circle cx="9" cy="8" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 3 5"/></>,
 testy:<><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
};
export function NavIcon({id}){
 return id==="command"?<FamilyCrown size={22}/>:<svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{ICON_PATHS[id]||<circle cx="12" cy="12" r="8"/>}</svg>;
}
export function FamilyNavigation({tabs,activeTab,onSelect,position,hidden=false,hasActiveExchange=false}){
 const ref=useRef(null);
 useEffect(()=>{
  if(hidden)return;
  const nav=ref.current,active=nav?.querySelector('[aria-current="page"]');
  if(!active)return;
  const left=active.offsetLeft,right=left+active.offsetWidth;
  if(left<nav.scrollLeft)nav.scrollLeft=left;
  else if(right>nav.scrollLeft+nav.clientWidth)nav.scrollLeft=right-nav.clientWidth;
 },[activeTab,position,hidden]);
 return <nav ref={ref} className={'family-nav family-nav-'+position} aria-label="Główna nawigacja" hidden={hidden} data-position={position}>
  {tabs.map(t=>{
   const label=t.label.split(" ").slice(1).join(" ").replace(/ ●$/,"");
   const active=activeTab===t.id,notice=t.id==="aktywna"&&hasActiveExchange;
   return <button type="button" key={t.id} data-tab={t.id} aria-current={active?"page":undefined} aria-label={label+(notice?", aktywna rozpiska":"")} onClick={()=>onSelect(t.id)}>
    <span className="family-nav-icon"><NavIcon id={t.id}/>{notice&&<span className="family-nav-notice" aria-hidden="true"/>}</span>
    <span className="family-nav-label">{label}</span>
    <span className="family-nav-marker" aria-hidden="true"/>
   </button>;
  })}
 </nav>;
}

function LayoutPreview({position}){
 return <span className={'appearance-layout-preview appearance-layout-'+position} aria-hidden="true"><i/><b/><i/><i/></span>;
}
export function WygladView({wyglad,setWyglad,storageOk=true}){
 return <section className="family-appearance" aria-label="Wygląd aplikacji">
  <header><h2>Wygląd aplikacji</h2><p>{storageOk?"Ustawienia zapisują się automatycznie na tym urządzeniu.":"Nie można zapisać ustawień na tym urządzeniu."}</p></header>
  <h3>Motyw</h3>
  <div className="appearance-theme-grid">
   {Object.entries(MOTYWY).map(([id,m])=><button type="button" key={id} aria-label={m.nazwa} aria-pressed={wyglad.motyw===id} className="appearance-theme" onClick={()=>setWyglad({motyw:id})} style={{"--preview-bg":m.bg,"--preview-accent":m.accent,"--preview-muted":m.muted}}>
    <span className="appearance-theme-mini" data-scene={id==="gold"?undefined:id} aria-hidden="true"><FamilyCrown size={16}/><span>FAMILY</span><i/><i/><b/></span>
    <span className="appearance-theme-label">{m.nazwa}{wyglad.motyw===id&&<span aria-hidden="true">✓</span>}</span>
    <span className="appearance-theme-mood">{m.klimat}</span>
    <span className="appearance-swatches" aria-hidden="true">{[m.bg,m.accent,m.accent2,m.text].map((c,i)=><i key={i} style={{background:c}}/>)}</span>
   </button>)}
  </div>
  <h3>Położenie paska</h3>
  <div className="appearance-layout-grid">{[["top","Na górze"],["bottom","Na dole"]].map(([id,label])=><button type="button" key={id} aria-pressed={wyglad.uklad===id} onClick={()=>setWyglad({uklad:id})}><LayoutPreview position={id}/><span>{label}</span></button>)}</div>
  <h3>Widoczność paska</h3>
  <div className="appearance-options">
   {[["always","Zawsze widoczny","Pozostaje na ekranie podczas przewijania."],["auto","Automatyczne ukrywanie","Chowa się podczas przewijania w dół, wraca przy przewijaniu w górę."]].map(([id,label,desc])=><button type="button" key={id} aria-pressed={wyglad.widocznosc===id} onClick={()=>setWyglad({widocznosc:id})}><strong>{label}</strong><small>{desc}</small></button>)}
  </div>
  <h3>Rozmiar tekstu</h3>
  <div className="appearance-size-grid">{Object.entries(ROZMIARY).map(([id,size])=><button type="button" key={id} aria-pressed={wyglad.rozmiar===id} onClick={()=>setWyglad({rozmiar:id})}><span style={{fontSize:size+5}}>Aa</span><small>{id}</small></button>)}</div>
  <button className="appearance-reset" type="button" onClick={()=>setWyglad(DEFAULT_APPEARANCE)}>Przywróć domyślny wygląd (Gold & Black)</button>
 </section>;
}
