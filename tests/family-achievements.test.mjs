import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildFamilyV5,LEGACY_FAMILIES} from "../src/familyV5.mjs";
import {commandRoute} from "../src/commandCenter.mjs";
import {ACHIEVEMENTS_TAB,plural,badgeRows,badgeSummary,progressText,nearestBadge,rankPlayers,groupAwards,weekView} from "../src/familyAchievements.mjs";
const dmg=n=>Number.isFinite(n)?String(n):"—";
// values: one number (or null) per badge family, in LEGACY_FAMILIES order.
const awards=values=>LEGACY_FAMILIES.flatMap((f,i)=>f.targets.map((target,tier)=>({...f,tier,target,value:values[i],earned:values[i]!==null&&values[i]>=target,progress:values[i]===null?null:Math.min(100,values[i]/target*100)})));
const empty=Array(10).fill(null);
const set=o=>empty.map((v,i)=>o[LEGACY_FAMILIES[i].id]??v);
test("achievements badge rows: level, next threshold, zero is not missing",()=>{
 const rows=badgeRows(awards(set({war:24,wins:0,circles:10})));
 const row=id=>rows.find(r=>r.id===id);
 assert.equal(rows.length,10);
 assert.deepEqual([row("war").level,row("war").tier,row("war").next.target],[2,"Srebro",25]);
 assert.equal(progressText(row("war"),dmg),"24 z 25 do złota");
 assert.equal(progressText(badgeRows(awards(set({damage:3e6}))).find(r=>r.id==="damage"),dmg),"3000000 z 50000000 DMG do brązu");
 assert.equal(progressText(row("wins"),dmg),"0 z 8 do brązu");
 assert.equal(progressText(row("streak"),dmg),"Brak potwierdzonych danych");
 assert.equal(row("circles").next,null);assert.match(progressText(row("circles"),dmg),/^Najwyższy próg/);
 assert.doesNotMatch(progressText(row("war"),dmg,false),/24/);
 assert.equal(badgeRows(undefined).every(r=>r.level===0&&r.value===null),true);
});
test("achievements summary counts tiers cumulatively up to 40",()=>{
 const s=badgeSummary(awards(set({war:24,circles:10,cards:300})));
 assert.equal(s.max,40);assert.equal(s.total,7);
 assert.deepEqual(s.tiers.map(t=>t.count),[3,2,1,1]);
 assert.equal(s.tiers.reduce((n,t)=>n+t.count,0),s.total);
});
test("achievements nearest badge uses only cumulative totals and correct Polish forms",()=>{
 const near=o=>nearestBadge(badgeRows(awards(set(o))),dmg);
 assert.equal(near({war:22,cards:90}).text,"Wojownik: jeszcze 3 walki do złota");
 assert.equal(near({war:24}).text,"Wojownik: jeszcze 1 walka do złota");
 assert.equal(near({cards:895}).text,"Skarbiec: jeszcze 5 kart do legendy");
 // Streak, single-hit record and trend may reset, so they never promise a remainder.
 assert.equal(near({streak:27,record:299e6,trend:499}),null);
 assert.equal(near({}),null);assert.equal(near({war:0}),null);assert.equal(near({war:100}),null);
 assert.deepEqual([1,2,5,12,22,25].map(n=>plural(n,["walka","walki","walk"])),["walka","walki","walk","walk","walki","walk"]);
});
test("achievements ranking is stable and ex aequo awards share one entry",()=>{
 const p=rankPlayers([{id:1,name:"Żuk",awards:awards(set({war:10}))},{id:2,name:"Ada",awards:awards(set({war:10}))},{id:3,name:"Top",awards:awards(set({war:100}))},{id:4,name:"Nowy",awards:awards(empty)}]);
 assert.deepEqual(p.map(x=>x.name),["Top","Ada","Żuk","Nowy"]);
 assert.equal(p[0].best,"Legenda × 1");assert.equal(p[3].best,"Jeszcze bez odznak");
 const source=[{id:"don",name:"A",value:1},{id:"don",name:"B",value:1},{id:"record",name:"A",value:2}];
 assert.deepEqual(groupAwards(source).map(a=>[a.id,a.names]),[["don",["A","B"]],["record",["A"]]]);
 assert.equal(source[0].names,undefined);
});
const now=Date.UTC(2026,11,20,12);
const roster=["A","B","C","D"].map((nazwa,i)=>({id:i+1,nazwa,krag:1}));
const war=(i,scores,over={})=>({id:"w"+i,data:Date.UTC(2026,11,14+i,12),wygrana:true,gracze:scores.map((obrazenia,k)=>({nazwa:roster[k].nazwa,obrazenia,bylNaWalce:true})),...over});
test("achievements weekly top: nobody is left out, ties share a rank, hero agrees",()=>{
 const walki=[0,1,2].map(i=>war(i,i===0?[300,200,200,9000]:[300,200,200]));
 const issue=buildFamilyV5({ready:true,now,roster,walki,archive:[],talie:null,posiadane:null}).issues[0];
 // D fought once, but the recorded sum counts as in WALKI.
 assert.deepEqual(issue.top.map(t=>[t.rank,t.name,t.value]),[[1,"D",9000],[2,"A",900],[3,"B",600],[3,"C",600]]);
 assert.deepEqual(issue.hero.names,["D"]);
 const v=weekView(issue,dmg);
 assert.equal(v.score,"3:0");assert.equal(v.range,"14.12.2026 – 20.12.2026");assert.equal(v.title,"FAMILY na fali");
 assert.match(v.text,/1\. D 9000/);assert.match(v.text,/3 \/ przegrane: 0/);assert.equal(v.partial,false);
 const few=buildFamilyV5({ready:true,now,roster,walki:walki.slice(0,1).map(w=>({...w,gracze:w.gracze.map(g=>({...g,obrazenia:null}))})),archive:[],talie:null,posiadane:null}).issues[0];
 assert.deepEqual(few.top,[]);assert.match(weekView(few,dmg).text,/brak zapisów/);
});
test("achievements weekly view flags incomplete damage and unknown results",()=>{
 const rows=[0,1,2].map(i=>war(i,[300,200],{wygrana:i===0?false:undefined}));rows[0].gracze[1].obrazenia=null;
 const issue=buildFamilyV5({ready:true,now,roster,walki:rows,archive:[],talie:null,posiadane:null}).issues[0],v=weekView(issue,dmg);
 assert.equal(v.partial,true);assert.equal(v.score,"0:1");assert.equal(v.title,"Rodzina walczy dalej");
 assert.match(v.text,/nieznane: 2/);assert.match(v.text,/Niepełny zapis/);
});
test("achievements tab is wired for every role and replaces the Dane panels",()=>{
 const app=readFileSync(new URL("../src/App.js",import.meta.url),"utf8");
 const tabs=app.slice(app.indexOf("const tabs = ["),app.indexOf("const handleZablokuj"));
 assert.match(tabs,/label:"📋 Dane gangu"\},\s*\{id:ACHIEVEMENTS_TAB,label:"🏆 Osiągnięcia"\},\s*\{id:"duplikaty"/);
 assert.match(app,/zakładka===ACHIEVEMENTS_TAB&&<FamilyAchievements/);
 assert.doesNotMatch(app,/HallOfFame|<FamilyV5/);
 assert.deepEqual(commandRoute({rola:"admin"},"achievements"),[ACHIEVEMENTS_TAB]);
 assert.equal(commandRoute({rola:"czlonek"},"achievements"),null);
});
test("badge scale fits the gang: attendance tiers fit one season and all tiers rise",()=>{
 const t=id=>LEGACY_FAMILIES.find(f=>f.id===id).targets;
 // Six full seasons in the owner's summary had 26-34 battles; most wins in a season: 31.
 for(const id of ["war","streak","wins"])assert.ok(t(id)[3]<=30,id);
 for(const f of LEGACY_FAMILIES)assert.ok(f.targets.every((x,i,a)=>!i||x>a[i-1]),f.id);
 // Median player totals of 78M-390M per season must not already be a legend; the 633M record hit is one.
 assert.ok(t("damage")[3]>39e7&&t("record")[3]<633e6);
});
