import test from "node:test";
import assert from "node:assert/strict";
import {GANG_COLORS,OWN_COLOR,colorKey,readGangColors,assignGangColors,availableGangColor,changeGangColor,activeGangSelection,orderedGangSeries} from "../src/gangiColors.js";
const gang=(id,nasz=false)=>({id,nasz});
const gangs=[gang("family",true),...Array.from({length:10},(_,i)=>gang("r"+i))];
test("10 rivals have distinct non-gold colors and stable defaults after reordering",()=>{
 const colors=assignGangColors(gangs);
 assert.equal(colors.get("family"),OWN_COLOR);
 assert.equal(new Set(colors.values()).size,11);
 assert.deepEqual(assignGangColors([...gangs].reverse()),colors);
 assert.equal(new Set(assignGangColors([gang("family",true),...GANG_COLORS.map((_,i)=>gang("r"+i))]).values()).size,17);
});
test("manual choice changes only chosen gang; no gold or collision",()=>{
 const colors=assignGangColors(gangs);
 const free=GANG_COLORS.find(c=>![...colors.values()].includes(c));
 assert.equal(availableGangColor(colors,"r0",colors.get("r1")),false);
 assert.equal(changeGangColor(gangs,colors,"family",free),null);
 assert.equal(changeGangColor(gangs,colors,"r0",OWN_COLOR),null);
 assert.equal(changeGangColor(gangs,colors,"missing",free),null);
 const saved=changeGangColor(gangs,colors,"r0",free);
 const updated=assignGangColors(gangs,saved);
 for(const [id,c] of colors)assert.equal(updated.get(id),id==="r0"?free:c);
 assert.equal(assignGangColors([...gangs].reverse(),saved).get("r0"),free);
});
test("corrupt, duplicate, unavailable storage and separate season/edition keys",()=>{
 const c=GANG_COLORS[0], saved={r0:c,r1:c,family:GANG_COLORS[1],r2:OWN_COLOR};
 const colors=assignGangColors(gangs,saved);
 assert.equal(new Set(colors.values()).size,11);assert.equal(colors.get("family"),OWN_COLOR);
 assert.deepEqual(readGangColors({getItem:()=>JSON.stringify(saved)},"key"),{r0:c,r1:c,family:GANG_COLORS[1]});
 for(const value of ["null","[]","{broken","3"])assert.deepEqual(readGangColors({getItem:()=>value},"key"),{});
 assert.deepEqual(readGangColors({getItem(){throw Error("blocked");}},"key"),{});
 assert.notEqual(colorKey("classic","live"),colorKey("new","live"));
 assert.notEqual(colorKey("classic","live"),colorKey("classic","archive"));
 assert.equal(assignGangColors([]).size,0);
 assert.equal(assignGangColors(Array.from({length:17},(_,i)=>gang("r"+i))).size,17);
});
test("highlight only reorders painting; all points remain unchanged",()=>{
 const a={id:"a",punkty:[1]},b={id:"b",punkty:[2]},series=[a,b];
 assert.equal(activeGangSelection(series,"missing"),null);
 assert.equal(activeGangSelection([], "a"),null);
 assert.equal(activeGangSelection(series,"a"),"a");
 assert.deepEqual(orderedGangSeries(series,"a"),[b,a]);
 assert.deepEqual(series,[a,b]);
 assert.equal(orderedGangSeries(series,null),series);
});
