// UI-only colors. Never part of snapshots, backups or Firebase.
export const GANG_COLORS = Object.freeze(["#38BDF8","#FF5252","#22C55E","#C084FC","#FF982E","#F472B6","#2DD4BF","#6366F1","#F5F5F5","#A1887F","#BEF264","#E879F9","#94A3B8","#F43F5E","#0891B2","#D97706"]);
export const OWN_COLOR = "#ffd700";
export const colorKey = (edition, season) => "family-gangi-colors-v1:"+JSON.stringify([edition,season]);
export function readGangColors(storage,key){
  try{
    const raw=JSON.parse(storage.getItem(key)||"{}");
    return raw && typeof raw==="object" && !Array.isArray(raw)
      ? Object.fromEntries(Object.entries(raw).filter(([,color])=>GANG_COLORS.includes(color))) : {};
  }catch{return {};}
}
export function assignGangColors(gangs, saved={}){
  const colors=new Map(), used=new Set();
  const rivals=gangs.filter(g=>!g.nasz).slice().sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  for(const g of gangs)if(g.nasz)colors.set(g.id,OWN_COLOR);
  for(const g of rivals){
    const c=Object.hasOwn(saved,g.id)?saved[g.id]:null;
    if(GANG_COLORS.includes(c)&&!used.has(c)){colors.set(g.id,c);used.add(c);}
  }
  let overflow=0;
  for(const g of rivals)if(!colors.has(g.id)){
    const c=GANG_COLORS.find(c=>!used.has(c))||GANG_COLORS[overflow++%GANG_COLORS.length];
    colors.set(g.id,c);used.add(c);
  }
  return colors;
}
export function availableGangColor(colors,id,color){
  return GANG_COLORS.includes(color) && (colors.get(id)===color || ![...colors].some(([other,c])=>other!==id&&c===color));
}
export function changeGangColor(gangs,colors,id,color){
  if(!gangs.some(g=>g.id===id&&!g.nasz)||!availableGangColor(colors,id,color))return null;
  return Object.fromEntries(gangs.filter(g=>!g.nasz).map(g=>[g.id,g.id===id?color:colors.get(g.id)]));
}
export function activeGangSelection(series,id){return series.some(s=>s.id===id)?id:null;}
export function orderedGangSeries(series,id){return id===null?series:[...series.filter(s=>s.id!==id),...series.filter(s=>s.id===id)];}
