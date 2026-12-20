import {canResearch} from "./familyV6.mjs";
export const TOOLS_HOME="menu";
export const TOOLS_KEY="family_tools_favorites_v1";
export const toolsLeader=user=>user?.rola==="admin"||user?.rola==="zastepca";
const groups=[
 {id:"strategy",label:"Strategia i badania",items:[["dashboard","📊","Dashboard"],["kalkulator_event","🧮","Kalkulator eventu"],["tracker_krecen","🎯","Tracker kręceń"],["research_v6","🧪","Laboratorium badań"],["rzadkie_karty","💎","Rzadkie karty"],["kalendarz","📅","Kalendarz"]]},
 {id:"management",label:"Zarządzanie",items:[["postep","📈","Postęp"],["historia","📜","Historia"],["duple","🃏","Duple"],["push","🔔","Powiadomienia"]]},
 {id:"system",label:"Administracja i system",items:[["logi","🛡️","FAMILY SECURITY"],["backup","💾","Backup"],["reset","🔄","Reset"]]}
];
export function toolGroups(user){
 if(!toolsLeader(user))return [];
 return groups.map(g=>({...g,items:g.items.filter(([id])=>id!=="research_v6"||canResearch(user)).map(([id,icon,label])=>({id,icon,label}))}));
}
export const availableTools=user=>toolGroups(user).flatMap(g=>g.items);
export const toolMode=(mode,user)=>availableTools(user).some(t=>t.id===mode)?mode:TOOLS_HOME;
export const defaultFavorites=user=>["dashboard","kalkulator_event","tracker_krecen",canResearch(user)?"research_v6":"kalendarz"].filter(id=>toolMode(id,user)===id);
export function normalizeFavorites(value,user){
 if(!Array.isArray(value))return defaultFavorites(user);
 return [...new Set(value.filter(id=>typeof id==="string"&&toolMode(id,user)===id))].slice(0,4);
}
export function readFavorites(storage,user){
 try{const raw=storage.getItem(TOOLS_KEY+":"+user.rola);return raw===null?defaultFavorites(user):normalizeFavorites(JSON.parse(raw),user);}
 catch{return defaultFavorites(user);}
}
export function writeFavorites(storage,user,value){
 if(!toolsLeader(user))return false;
 try{storage.setItem(TOOLS_KEY+":"+user.rola,JSON.stringify(normalizeFavorites(value,user)));return true;}catch{return false;}
}
