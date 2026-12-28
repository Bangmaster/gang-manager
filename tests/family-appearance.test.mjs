import test from "node:test";
import assert from "node:assert/strict";
import {MOTYWY,ROZMIARY,APPEARANCE_KEY,DEFAULT_APPEARANCE,normalizeAppearance,readAppearance,saveAppearance,nextNavigationVisibility} from "../src/familyAppearance.mjs";
test("appearance: preserve all theme IDs, add casino last, old position defaults",()=>{
 assert.deepEqual(Object.keys(MOTYWY),["gold","gangster","cyberpunk","purple","military","minimal","vice","casino"]);
 assert.deepEqual(normalizeAppearance(null),DEFAULT_APPEARANCE);
 assert.deepEqual(normalizeAppearance({motyw:"vice",uklad:"bottom",rozmiar:"duży"}),{motyw:"vice",uklad:"bottom",rozmiar:"duży",widocznosc:"always"});
 assert.deepEqual(normalizeAppearance({motyw:"military",uklad:"top",rozmiar:"mały",widocznosc:"always"}),{motyw:"military",uklad:"top",rozmiar:"mały",widocznosc:"always"});
 assert.deepEqual(normalizeAppearance({motyw:"gold",uklad:"bottom",widocznosc:"auto"}),{motyw:"gold",uklad:"bottom",rozmiar:"normalny",widocznosc:"auto"});
});
test("appearance: malformed storage and prototype names cannot become CSS tokens",()=>{
 for(const bad of [null,[],11,"gold",{motyw:"__proto__",rozmiar:"constructor",uklad:"right",widocznosc:"evil"}])assert.deepEqual(normalizeAppearance(bad),DEFAULT_APPEARANCE);
 assert.deepEqual(readAppearance({getItem:()=>"{broken"}),DEFAULT_APPEARANCE);
 assert.deepEqual(readAppearance({getItem:()=>{throw Error("blocked");}}),DEFAULT_APPEARANCE);
});
test("appearance: local round-trip, eight themes × both positions × independent visibility × sizes",()=>{
 const mem=new Map(),storage={getItem:k=>mem.get(k),setItem:(k,v)=>mem.set(k,v)};
 for(const motyw of Object.keys(MOTYWY))for(const uklad of ["top","bottom"])for(const widocznosc of ["always","auto"])for(const rozmiar of Object.keys(ROZMIARY)){
  const value={motyw,uklad,widocznosc,rozmiar};assert.equal(saveAppearance(storage,value),true);assert.deepEqual(readAppearance(storage),value);
 }
 assert.equal(mem.size,1);assert.ok(mem.has(APPEARANCE_KEY));assert.equal(saveAppearance({setItem:()=>{throw Error("blocked");}},DEFAULT_APPEARANCE),false);
});
test("appearance: auto-hide uses direction threshold, top and keyboard focus reveal it",()=>{
 assert.equal(nextNavigationVisibility(0,40,false),true);
 assert.equal(nextNavigationVisibility(40,20,true),true);
 assert.equal(nextNavigationVisibility(70,40,true),false);
 assert.equal(nextNavigationVisibility(60,0,true),false);
 assert.equal(nextNavigationVisibility(25,60,false,true),false);
});

test("districts: Gold stays as approved and no district rule can reach it",async()=>{
 const {readFile}=await import("node:fs/promises");
 assert.deepEqual({...MOTYWY.gold,klimat:undefined},{nazwa:"Gold & Black",klimat:undefined,emoji:"🥇",bg:"#0a0a12",card:"rgba(255,215,0,0.06)",border:"rgba(255,215,0,0.18)",accent:"#ffd700",accent2:"#b8860b",text:"#f0e6d3",muted:"#aaa3a0",header:"linear-gradient(135deg,#1a0a00,#2a1500)",btn:"linear-gradient(135deg,#b8860b,#ffd700)",btnText:"#000",font:"'Georgia',serif"});
 const css=(await readFile("src/familyThemes.css","utf8")).replace(/\/\*[\s\S]*?\*\//g,"").replace(/url\("[^"]*"\)/g,"url()");
 for(const [,selector] of css.matchAll(/([^{}]+)\{[^{}]*\}/g)){
  const s=selector.trim();if(s.startsWith("@font-face"))continue;
  assert.match(s.replace(/^@media[^{]*$/,":root[data-family-theme]"),/^:root\[data-family-theme/,s);
 }
 assert.doesNotMatch(css,/data-family-theme="?gold/);assert.doesNotMatch(css,/https?:|animation|@import/);
 for(const id of Object.keys(MOTYWY).filter(x=>x!=="gold"))assert.ok(css.includes('[data-family-theme="'+id+'"],[data-scene="'+id+'"]'),id);
});
test("districts: readable text on every theme background and button",()=>{
 const rgb=h=>[1,3,5].map(i=>parseInt((h.length===4?"#"+[...h.slice(1)].map(c=>c+c).join(""):h).slice(i,i+2),16)/255);
 const lum=h=>{const [r,g,b]=rgb(h).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;};
 const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);};
 for(const [id,m] of Object.entries(MOTYWY)){
  for(const key of ["text","muted","accent"])assert.ok(ratio(m[key],m.bg)>=4.5,id+" "+key);
  if(id!=="gold")for(const stop of m.btn.match(/#[0-9a-f]{3,6}/gi))assert.ok(ratio(m.btnText,stop)>=4.5,id+" button "+stop+" "+ratio(m.btnText,stop));
 }
});
test("header: tip of the day is gone from the signed-in header, kept on login",async()=>{
 const {readFile}=await import("node:fs/promises");const src=await readFile("src/App.js","utf8");
 assert.doesNotMatch(src,/gm-header-tip/);assert.match(src,/const tip = TIPY\[/);assert.match(src,/\{tip\}<\/div>/);
});

test("themes: Gold never defines --family-* values, so every wrapped color falls back to its original",async()=>{
 const {readFile,readdir}=await import("node:fs/promises");
 const view=await readFile("src/FamilyAppearance.jsx","utf8");
 assert.match(view,/motyw===MOTYWY\.gold\?\[\]:\[\s*"--family-tone:/);
 for(const name of ["button","button-text","surface","line","muted","tone","ink"])assert.ok(view.includes('"--family-'+name+':'),name);
 for(const f of (await readdir("src")).filter(f=>/\.(js|jsx|css)$/.test(f)&&f!=="FamilyAppearance.jsx"&&f!=="familyThemes.css")){
  const src=await readFile("src/"+f,"utf8");
  assert.doesNotMatch(src,/--family-[a-z-]+\s*:/,f+" must not define theme values");
  assert.doesNotMatch(src,/var\(--family-[a-z-]+\)/,f+" needs a Gold fallback");
 }
});
