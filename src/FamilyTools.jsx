import React,{useState} from "react";
import {availableTools,toolGroups,toolMode,TOOLS_HOME,toolsLeader,readFavorites,writeFavorites} from "./familyTools.mjs";
import "./familyTools.css";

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
 const tile=t=><button type="button" className="ft-tile" key={t.id} data-tool={t.id} onClick={()=>onOpen(t.id)}><span aria-hidden="true">{t.icon}</span><strong>{t.label}</strong></button>;
 return <section className="ft-shell" aria-label="Narzędzia FAMILY">
  <div className="ft-title"><h2>⭐ Ulubione</h2><button type="button" className="ft-action" aria-expanded={editing} onClick={()=>setEditing(v=>!v)}>{editing?"Gotowe":"Edytuj"}</button></div>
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
