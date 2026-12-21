import { useMemo, useState } from "react";
import { GANG_COLORS, colorKey, readGangColors, assignGangColors, availableGangColor, changeGangColor } from "./gangiColors";

export function useGangColors(gangs,edition,season){
  const key=colorKey(edition,season);
  const [saved,setSaved]=useState(()=>{try{return readGangColors(window.localStorage,key);}catch{return {};}});
  const [notSaved,setNotSaved]=useState(false);
  const colors=useMemo(()=>assignGangColors(gangs,saved),[gangs,saved]);
  function choose(id,color){
    const next=changeGangColor(gangs,colors,id,color);
    if(!next)return;
    setSaved(next);
    try{window.localStorage.setItem(key,JSON.stringify(next));setNotSaved(false);}
    catch{setNotSaved(true);}
  }
  return {colors,choose,notSaved};
}

export function GangColorLegend({series,selected,onSelect,colorState,isAdmin}){
  const [editing,setEditing]=useState(null);
  const target=isAdmin?series.find(s=>s.id===editing&&!s.nasz):null;
  const control={font:"inherit",background:"transparent",border:0,cursor:"pointer",color:"inherit",padding:0};
  return <>
    <div role="group" aria-label="Legenda gangów" style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:6,fontSize:11}}>
      {series.map(s=><span key={s.id} style={{display:"inline-flex",alignItems:"center",maxWidth:"100%",color:s.kolor,opacity:selected===null||selected===s.id?1:0.65}}>
        {isAdmin&&!s.nasz?<button type="button" aria-label={"Zmień kolor gangu "+s.nazwa} title="Zmień kolor" aria-expanded={editing===s.id} onClick={()=>setEditing(editing===s.id?null:s.id)} style={{...control,width:30,minHeight:32,flexShrink:0}}><span aria-hidden="true" style={{display:"inline-block",width:12,height:12,borderRadius:"50%",background:s.kolor,border:"1px solid currentColor"}}/></button>:<span aria-hidden="true" style={{margin:"0 6px"}}>●</span>}
        <button type="button" aria-pressed={selected===s.id} aria-label={"Podświetl gang "+s.nazwa} onClick={()=>onSelect(selected===s.id?null:s.id)} style={{...control,minHeight:32,textAlign:"left",overflowWrap:"anywhere",minWidth:0,fontWeight:selected===s.id?700:400,textDecoration:selected===s.id?"underline":"none"}}>{s.nasz?"⭐ ":""}{s.nazwa}</button>
      </span>)}
    </div>
    {target&&<div role="group" aria-label={"Wybierz kolor gangu "+target.nazwa} style={{marginTop:6,padding:8,border:"1px solid var(--muted)",borderRadius:8}}>
      <div style={{fontSize:12,marginBottom:6,color:target.kolor,overflowWrap:"anywhere"}}>{target.nazwa} – wybierz kolor</div>
      <div style={{display:"flex",flexWrap:"wrap",gap:6}}>
        {GANG_COLORS.map(c=>{const available=availableGangColor(colorState.colors,target.id,c);return <button key={c} type="button" aria-label={"Kolor "+c} aria-pressed={target.kolor===c} disabled={!available} title={available?c:"Kolor używany przez inny gang"} onClick={()=>{colorState.choose(target.id,c);setEditing(null);}} style={{width:36,height:36,border:target.kolor===c?"2px solid var(--text)":"1px solid transparent",borderRadius:6,background:c,opacity:available?1:0.3,cursor:available?"pointer":"default",color:"#111",fontWeight:700}}>{target.kolor===c?"✓":""}</button>;})}
      </div>
      <button type="button" onClick={()=>setEditing(null)} style={{...control,color:"var(--muted)",marginTop:6,minHeight:32}}>Anuluj</button>
    </div>}
    {colorState.notSaved&&<div role="status" style={{fontSize:11,color:"var(--muted)"}}>Kolor zmieniony tylko na czas tej sesji.</div>}
  </>;
}
