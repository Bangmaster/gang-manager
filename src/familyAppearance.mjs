export const MOTYWY = {
  gold:     { nazwa:"Gold & Black",  klimat:"Klasyk FAMILY", emoji:"🥇", bg:"#0a0a12", card:"rgba(255,215,0,0.06)", border:"rgba(255,215,0,0.18)", accent:"#ffd700", accent2:"#b8860b", text:"#f0e6d3", muted:"#aaa3a0", header:"linear-gradient(135deg,#1a0a00,#2a1500)", btn:"linear-gradient(135deg,#b8860b,#ffd700)", btnText:"#000", font:"'Georgia',serif" },
  gangster: { nazwa:"Gangster",      klimat:"Krwawy Aksamit", emoji:"🔴", bg:"#120305", card:"rgba(150,30,42,0.16)",  border:"rgba(200,92,82,0.42)",  accent:"#f58a8c", accent2:"#c8323f", text:"#f8e8d8", muted:"#d3aaa4", header:"linear-gradient(135deg,#2a0000,#8a0000)", btn:"linear-gradient(#b81f34,#7d0d1e)", btnText:"#fff", font:"'Georgia',serif" },
  cyberpunk:{ nazwa:"Cyberpunk",     klimat:"Neonowy Zaułek", emoji:"🔵", bg:"#050a16", card:"rgba(20,120,180,0.13)", border:"rgba(37,150,210,0.42)", accent:"#3fd8ff", accent2:"#ff4fa3", text:"#e6f6ff", muted:"#a0bed1", header:"linear-gradient(135deg,#000a2a,#001a4a)", btn:"linear-gradient(90deg,#25d4ff,#7deaff)", btnText:"#03111d", font:"'Family Chakra','Trebuchet MS',sans-serif" },
  purple:   { nazwa:"Purple Crime",  klimat:"Klub Nocny",     emoji:"🟣", bg:"#0e031b", card:"rgba(140,70,220,0.14)", border:"rgba(150,95,215,0.45)", accent:"#d3a2ff", accent2:"#a24df5", text:"#f3e8ff", muted:"#c4addb", header:"linear-gradient(135deg,#1a0030,#4a0080)", btn:"linear-gradient(#8f3fe6,#6a1fc0)", btnText:"#fff", font:"'Trebuchet MS',Arial,sans-serif" },
  military: { nazwa:"Military",      klimat:"Bunkier",        emoji:"🟢", bg:"#0d110a", card:"rgba(110,135,75,0.13)", border:"rgba(120,142,86,0.45)", accent:"#b9d889", accent2:"#7e9f52", text:"#e6ecd9", muted:"#b4c2a2", header:"linear-gradient(135deg,#0a1408,#1a2a10)", btn:"linear-gradient(#a3c578,#7e9f52)", btnText:"#11170c", font:"Arial,Helvetica,sans-serif" },
  minimal:  { nazwa:"Minimalist",    klimat:"Czarny Garnitur",emoji:"⚫", bg:"#0f0f0f", card:"rgba(255,255,255,0.04)",border:"rgba(255,255,255,0.18)",accent:"#ffffff", accent2:"#aaaaaa", text:"#ececec", muted:"#b5b5b5", header:"linear-gradient(135deg,#1a1a1a,#0f0f0f)", btn:"linear-gradient(#f2f2f2,#d9d9d9)", btnText:"#111", font:"'Arial',sans-serif" },
  vice:     { nazwa:"Vice City",     klimat:"Zachód w Miami", emoji:"🌴", bg:"#10052a", card:"rgba(200,50,170,0.11)", border:"rgba(190,85,190,0.45)", accent:"#ff7ccb", accent2:"#5fe6ee", text:"#ffeaf7", muted:"#d9b4d6", header:"linear-gradient(135deg,#1a0028,#3a0050)", btn:"linear-gradient(90deg,#ff62b8,#ffab66)", btnText:"#2a0633", font:"'Trebuchet MS',Arial,sans-serif" },
  casino:   { nazwa:"Kasyno",        klimat:"Rodzinny Stół",  emoji:"♠️", bg:"#170c07", card:"rgba(150,95,50,0.17)",  border:"rgba(185,135,80,0.45)", accent:"#f0cf8e", accent2:"#e0616c", text:"#fbf0dc", muted:"#d2b999", header:"linear-gradient(135deg,#0b3d29,#1f8055)", btn:"linear-gradient(#f7e6bd,#d9b877)", btnText:"#2b160c", font:"'Georgia',serif" },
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
