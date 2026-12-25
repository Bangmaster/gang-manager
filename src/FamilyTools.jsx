import React,{useState} from "react";
import {availableTools,toolGroups,toolMode,TOOLS_HOME,toolsLeader,readFavorites,writeFavorites} from "./familyTools.mjs";
import "./familyTools.css";

// Line icons in the style of the FAMILY navigation; colour follows the active theme.
const TOOL_ICONS={
 dashboard:"M4 20V10M10 20V4M16 20v-7M3 20h18",
 kalkulator_event:"M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01",
 tracker_krecen:"M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 12h.01",
 research_v6:"M9 3h6M10 3v6l-5 10a1.5 1.5 0 0 0 1.4 2h11.2a1.5 1.5 0 0 0 1.4-2L14 9V3M8 15h8",
 rzadkie_karty:"M6 4h12l3 5-9 11L3 9zM3 9h18M9 4l-1 5 4 11 4-11-1-5",
 kalendarz:"M4 6h16v14H4zM4 10h16M8 3v5M16 3v5",
 postep:"M3 17l6-6 4 4 8-9M15 6h6v6",
 historia:"M6 3h12v18H6zM9 8h6M9 12h6M9 16h4",
 duple:"M8 8h11v13H8zM5 16V3h11",
 push:"M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
 logi:"M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4",
 backup:"M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7",
 reset:"M20 12a8 8 0 1 1-3-6.2M17 3v4h-4"
};
const ToolIcon=({id})=><svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round"><path d={TOOL_ICONS[id]}/></svg>;
function storage(){try{return window.localStorage;}catch{return null;}}
function ToolsMenu({user,onOpen}){
 const [favorites,setFavorites]=useState(()=>readFavorites(storage(),user));
 const [editing,setEditing]=useState(false),[storageOk,setStorageOk]=useState(true);
 const groups=toolGroups(user),all=availableTools(user);
 const change=id=>{
  const selected=favorites.includes(id);
  if(!selected&&favorites.length>=4)return;
  const next=selected?favorites.filter(x=>x!==id):[...favorites,id];
  setFavorites(next);setStorageOk(writeFavorites(storage(),user,next));
 };
 const tile=t=><button type="button" className="ft-tile" key={t.id} data-tool={t.id} onClick={()=>onOpen(t.id)}><span className="ft-icon" aria-hidden="true"><ToolIcon id={t.id}/></span><strong>{t.label}</strong></button>;
 return <section className="ft-shell" aria-label="Narzędzia FAMILY">
  <header className="ft-hero"><span aria-hidden="true">♛</span><h2>FAMILY</h2><strong>NARZĘDZIA</strong><small>LOYALTY · POWER · RESPECT</small></header>
  <div className="ft-title"><h2>Ulubione</h2><button type="button" className="ft-action" aria-expanded={editing} onClick={()=>setEditing(v=>!v)}>{editing?"Gotowe":"Edytuj"}</button></div>
  {editing?<><p className="ft-help">Wybierz do 4 narzędzi ({favorites.length}/4).</p><div className="ft-grid">{all.map(t=><button key={t.id} className="ft-tile ft-choice" type="button" aria-pressed={favorites.includes(t.id)} disabled={!favorites.includes(t.id)&&favorites.length>=4} onClick={()=>change(t.id)}><span aria-hidden="true">{favorites.includes(t.id)?"★":"☆"}</span><strong>{t.label}</strong></button>)}</div></>:<div className="ft-grid ft-favorites">{favorites.map(id=>all.find(t=>t.id===id)).filter(Boolean).map(tile)}{favorites.length===0&&<p className="ft-help">Dodaj swoje ulubione narzędzia.</p>}</div>}
  {!storageOk&&<p role="status" className="ft-help">Nie udało się zapisać ulubionych na urządzeniu.</p>}
  {!editing&&groups.map(g=>{const remaining=g.items.filter(t=>!favorites.includes(t.id));return remaining.length>0&&<section key={g.id} className="ft-group"><h2>{g.label}</h2><div className="ft-grid">{remaining.map(tile)}</div></section>;})}
 </section>;
}
export function ToolsPanel({user,mode,onMode,children}){
 if(!toolsLeader(user))return null;
 const active=toolMode(mode,user),tool=availableTools(user).find(t=>t.id===active);
 const open=id=>onMode(toolMode(id,user));
 if(active===TOOLS_HOME)return <ToolsMenu key={user.rola} user={user} onOpen={open}/>;
 return <div className="ft-workspace"><div className="ft-toolbar"><button className="ft-action" type="button" onClick={()=>open(TOOLS_HOME)}>‹ Narzędzia</button><strong>{tool.label}</strong></div>{children}</div>;
}
