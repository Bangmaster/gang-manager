import test from "node:test";
import assert from "node:assert/strict";
import {availableTools,toolMode,defaultFavorites,normalizeFavorites,readFavorites,writeFavorites,TOOLS_HOME,TOOLS_KEY} from "../src/familyTools.mjs";
const admin={rola:"admin"},deputy={rola:"zastepca"},member={rola:"czlonek"};
test("tools: exact roles, unique IDs, old and unknown routes safely fall back",()=>{
 assert.equal(availableTools(admin).length,13);assert.equal(availableTools(deputy).length,12);
 assert.deepEqual(availableTools(member),[]);assert.deepEqual(availableTools(null),[]);
 for(const user of [admin,deputy]){const ids=availableTools(user).map(t=>t.id);assert.equal(new Set(ids).size,ids.length);assert.equal(toolMode("szybkie",user),TOOLS_HOME);assert.equal(toolMode("backup",user),"backup");}
 assert.equal(toolMode("research_v6",deputy),TOOLS_HOME);assert.equal(toolMode("backup",member),TOOLS_HOME);assert.equal(toolMode("research_v6",admin),"research_v6");
});
test("tools: favorites normalize duplicate, invalid, forbidden and oversize inputs",()=>{
 assert.deepEqual(defaultFavorites(admin),["dashboard","kalkulator_event","tracker_krecen","research_v6"]);
 assert.deepEqual(defaultFavorites(deputy),["dashboard","kalkulator_event","tracker_krecen","kalendarz"]);
 assert.deepEqual(normalizeFavorites(["research_v6","backup","backup","szybkie",null,"logi","reset","duple","postep"],deputy),["backup","logi","reset","duple"]);
 assert.deepEqual(normalizeFavorites([],admin),[]);assert.deepEqual(normalizeFavorites(null,admin),defaultFavorites(admin));assert.deepEqual(normalizeFavorites(["backup"],member),[]);
});
test("tools: per-role local favorites, storage failure, empty versus missing",()=>{
 const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 assert.deepEqual(readFavorites(storage,admin),defaultFavorites(admin));
 assert.equal(writeFavorites(storage,admin,["reset"]),true);assert.deepEqual(readFavorites(storage,admin),["reset"]);assert.deepEqual(readFavorites(storage,deputy),defaultFavorites(deputy));
 assert.equal(writeFavorites(storage,deputy,[]),true);assert.deepEqual(readFavorites(storage,deputy),[]);
 assert.equal(writeFavorites(storage,member,["backup"]),false);
 data.set(TOOLS_KEY+":admin","invalid");assert.deepEqual(readFavorites(storage,admin),defaultFavorites(admin));
 assert.deepEqual(readFavorites(null,admin),defaultFavorites(admin));assert.equal(writeFavorites(null,admin,[]),false);
});
