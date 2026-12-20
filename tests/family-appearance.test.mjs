import test from "node:test";
import assert from "node:assert/strict";
import {MOTYWY,ROZMIARY,APPEARANCE_KEY,DEFAULT_APPEARANCE,normalizeAppearance,readAppearance,saveAppearance,nextNavigationVisibility} from "../src/familyAppearance.mjs";
test("appearance: preserve all seven theme IDs and old position defaults",()=>{
 assert.deepEqual(Object.keys(MOTYWY),["gold","gangster","cyberpunk","purple","military","minimal","vice"]);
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
test("appearance: local round-trip, seven themes × both positions × independent visibility × sizes",()=>{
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
