import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const src=await readFile(new URL("../src/gangiLogika.js",import.meta.url),"utf8");
const L=await import("data:text/javascript;base64,"+Buffer.from(src).toString("base64"));
const sn=ls=>({gracze:ls.map(l=>({l})),moc:999999});
test("GANGI median and mean use actual levels, even and odd counts, no input mutation",()=>{
 const a=sn([90,10,20,30]);assert.deepEqual(L.statystykiPoziomow(a),{liczba:4,srednia:37.5,mediana:25});assert.equal(a.gracze[0].l,90);
 assert.deepEqual(L.statystykiPoziomow(sn([100,1,2])),{liczba:3,srednia:103/3,mediana:2});
 assert.deepEqual(L.statystykiPoziomow(sn([1,null,"3",NaN,-1])),{liczba:1,srednia:1,mediana:1});
 assert.deepEqual(L.statystykiPoziomow(undefined),{liczba:0,srednia:null,mediana:null});
});
test("GANGI ranking prioritizes chosen metric, missing data last, stable ties",()=>{
 const a={g:{id:"a"},moc:100,w:{pctNaTydzien:5,delta:15},poziomy:{mediana:30,srednia:35}},b={g:{id:"b"},moc:200,w:{pctNaTydzien:2,delta:40},poziomy:{mediana:50,srednia:60}},c={g:{id:"c"},moc:300,w:null,poziomy:{mediana:null,srednia:null}};
 const rows=[c,b,a], ids=mode=>L.sortujStatystykiGangow(rows,mode).map(w=>w.g.id);
 assert.deepEqual(ids("tempo"),["a","b","c"]);assert.deepEqual(ids("moc"),["c","b","a"]);assert.deepEqual(ids("mediana"),["b","a","c"]);assert.deepEqual(ids("srednia"),["b","a","c"]);assert.deepEqual(ids("przyrost"),["b","a","c"]);assert.deepEqual(rows,[c,b,a]);
});
