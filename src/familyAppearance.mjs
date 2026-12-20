export const MOTYWY = {
  gold:     { nazwa:"Gold & Black",  emoji:"🥇", bg:"#0a0a12", card:"rgba(255,215,0,0.06)", border:"rgba(255,215,0,0.18)", accent:"#ffd700", accent2:"#b8860b", text:"#f0e6d3", muted:"#aaa3a0", header:"linear-gradient(135deg,#1a0a00,#2a1500)", btn:"linear-gradient(135deg,#b8860b,#ffd700)", btnText:"#000", font:"'Georgia',serif" },
  gangster: { nazwa:"Gangster",      emoji:"🔴", bg:"#0d0000", card:"rgba(180,0,0,0.08)",   border:"rgba(180,0,0,0.3)",   accent:"#f36b71", accent2:"#8a0000", text:"#f5e6d0", muted:"#c6a0a0", header:"linear-gradient(135deg,#2a0000,#8a0000)", btn:"linear-gradient(135deg,#8a0000,#cc0000)", btnText:"#fff" , font:"'Georgia',serif" },
  cyberpunk:{ nazwa:"Cyberpunk",     emoji:"🔵", bg:"#050510", card:"rgba(0,200,255,0.05)",  border:"rgba(0,200,255,0.2)", accent:"#00c8ff", accent2:"#0066cc", text:"#e0f0ff", muted:"#a0bed1", header:"linear-gradient(135deg,#000a2a,#001a4a)", btn:"linear-gradient(135deg,#0044aa,#00c8ff)", btnText:"#000" , font:"'Courier New',monospace" },
  purple:   { nazwa:"Purple Crime",  emoji:"🟣", bg:"#0a0010", card:"rgba(150,0,255,0.06)", border:"rgba(150,0,255,0.22)",accent:"#c99afb", accent2:"#6600cc", text:"#f0e0ff", muted:"#bda8d3", header:"linear-gradient(135deg,#1a0030,#4a0080)", btn:"linear-gradient(135deg,#4a0080,#aa00ff)", btnText:"#fff" , font:"'Georgia',serif" },
  military: { nazwa:"Military",      emoji:"🟢", bg:"#080c08", card:"rgba(80,120,40,0.07)", border:"rgba(80,120,40,0.28)",accent:"#a3c578", accent2:"#3a6010", text:"#d0e0c0", muted:"#abbc9e", header:"linear-gradient(135deg,#0a1408,#1a2a10)", btn:"linear-gradient(135deg,#3a6010,#6aa020)", btnText:"#fff" , font:"'Courier New',monospace" },
  minimal:  { nazwa:"Minimalist",    emoji:"⚫", bg:"#0f0f0f", card:"rgba(255,255,255,0.03)",border:"rgba(255,255,255,0.1)",accent:"#ffffff",accent2:"#aaaaaa", text:"#e8e8e8", muted:"#adadad",   header:"linear-gradient(135deg,#1a1a1a,#0f0f0f)", btn:"linear-gradient(135deg,#444,#fff)", btnText:"#000" , font:"'Arial',sans-serif" },
  vice:     { nazwa:"Vice City",     emoji:"🌴", bg:"#080014", card:"rgba(255,50,180,0.05)",border:"rgba(255,50,180,0.18)",accent:"#ff3eb5",accent2:"#00eeff", text:"#ffe0f5", muted:"#cfa9c4", header:"linear-gradient(135deg,#1a0028,#3a0050)", btn:"linear-gradient(135deg,#aa0080,#ff3eb5)", btnText:"#000" , font:"'Georgia',serif" },
};

export const ROZMIARY = { mały: 12, normalny: 14, duży: 16 };

export const APPEARANCE_KEY = "gang_wyglad_v2";
export const DEFAULT_APPEARANCE = Object.freeze({motyw:"gold",uklad:"top",rozmiar:"normalny",widocznosc:"auto"});
const owns = (object,key) => typeof key==="string" && Object.prototype.hasOwnProperty.call(object,key);
export function normalizeAppearance(value){
 const v=value && typeof value==="object" && !Array.isArray(value)?value:{};
 const uklad=v.uklad==="bottom"?"bottom":"top";
 return {motyw:owns(MOTYWY,v.motyw)?v.motyw:"gold",uklad,
  rozmiar:owns(ROZMIARY,v.rozmiar)?v.rozmiar:"normalny",
  widocznosc:v.widocznosc==="always"||v.widocznosc==="auto"?v.widocznosc:uklad==="bottom"?"always":"auto"};
}
export function readAppearance(storage){
 try{return normalizeAppearance(JSON.parse(storage.getItem(APPEARANCE_KEY)));}catch{return {...DEFAULT_APPEARANCE};}
}
export function saveAppearance(storage,value){
 try{storage.setItem(APPEARANCE_KEY,JSON.stringify(normalizeAppearance(value)));return true;}catch{return false;}
}
export function nextNavigationVisibility(previous,current,hidden,focused=false){
 if(current<=4||focused)return false;
 if(current-previous>=24)return true;
 if(previous-current>=24)return false;
 return hidden;
}
