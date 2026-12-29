import test from "node:test";
import assert from "node:assert/strict";
import {buildRecords,rankRows} from "../src/familyRecords.mjs";
import {buildWarStatistics} from "../src/warStatistics.mjs";
import {buildLeadership} from "../src/leadership.mjs";
import {buildBossAssistant} from "../src/bossAssistant.mjs";
import {buildCommandCenter} from "../src/commandCenter.mjs";
import {buildFamilyV5} from "../src/familyV5.mjs";
import {recordedAwards} from "../src/familyRecords.mjs";
const DAY=86400000,now=Date.UTC(2026,11,28,20);
const roster=["Al","Bo","Cy","Di"].map((nazwa,i)=>({id:i+1,nazwa,krag:i+1}));
const make=(prefix,count,end,base=100000)=>Array.from({length:count},(_,b)=>({id:prefix+b,nazwa:"Walka "+prefix+b,data:end-(count-b)*DAY,wygrana:b%3!==0,wazna:b%2===0,
 gracze:roster.map((m,i)=>({nazwa:m.nazwa,obrazenia:base*(i+1)+b*1000,tarcze:i,bylNaWalce:true}))}));
const talie=[{id:"t",nazwa:"T",karty:[{nazwa:"x"},{nazwa:"y"}]}],posiadane={"1_t_x":true,"1_t_y":true};
const build=(walki,archive=[],over={})=>buildRecords({walki,roster,archive,talie,posiadane,ready:true,now,...over});
const rec=(r,id)=>[...r.players,...r.collection,...r.gang].find(x=>x.id===id);
const names=(r,id)=>rec(r,id).rows.map(x=>x.name);
test("records: duplicate-screenshot, conflict and uncertain flags never remove a player",()=>{
 const flags=[{duplikatOdczytu:true,konfliktOdczytu:false},{duplikatOdczytu:true,konfliktOdczytu:true},{obrazeniaNiepewne:true},{sugestiaNicku:"X"}];
 const walki=make("w",12,now);walki[3].gracze=walki[3].gracze.map((g,i)=>({...g,...flags[i]}));
 // The former Hall of Fame showed only the collector for exactly this data.
 assert.deepEqual(buildLeadership({walki,roster,archive:[],talie,posiadane,ready:true,now}).awards.filter(a=>a.id!=="collector"),[]);
 const r=build(walki);
 assert.deepEqual(names(r,"don"),["Di","Cy","Bo","Al"]);assert.deepEqual(names(r,"record"),["Di","Cy","Bo","Al"]);
 assert.equal(rec(r,"streak").rows.every(x=>x.value===12&&x.rank===1),true);assert.equal(rec(r,"streak").rows.length,4);
});
test("records equal the WALKI ranking: totals, averages, attendance, shields",()=>{
 const walki=make("w",12,now);walki[2].gracze.push({...walki[2].gracze[0],obrazenia:999999});walki[5].gracze.splice(1,1);walki[6].gracze[2].bylNaWalce=false;
 const r=build(walki),s=buildWarStatistics({walki,roster,now});
 for(const g of s.wszyscy){
  const v=id=>rec(r,id).rows.find(x=>x.name===g.nazwa)?.value;
  assert.equal(v("don"),g.damageTotal);assert.equal(v("average"),g.obrazeniaLacznie/g.damageSamples);
  assert.equal(v("presence"),g.obecnosciLacznie);assert.equal(v("shields")??0,g.tarczeLacznie);
 }
 assert.equal(rec(r,"record").rows[0].value,999999);assert.equal(rec(r,"record").rows[0].name,"Al");
 assert.equal(rec(r,"attendance").rows.find(x=>x.name==="Cy").note,"11 z 12");
 assert.equal(rec(r,"streak").rows.find(x=>x.name==="Bo").value,6);
 assert.equal(rec(r,"wins").rows.find(x=>x.name==="Al").value,8);
 assert.equal(rec(r,"priority").rows.find(x=>x.name==="Di").value,6*400000+30000);
});
test("records: missing damage is not a zero and players outside the roster stay listed",()=>{
 const walki=make("w",3,now);walki[0].gracze[0].obrazenia=null;walki[1].gracze.push({nazwa:"Dawny",obrazenia:5e6,bylNaWalce:true});
 const r=build(walki);
 assert.equal(rec(r,"average").rows.find(x=>x.name==="Al").value,(101000+102000)/2);assert.equal(rec(r,"average").rows.find(x=>x.name==="Al").note,"z 2 walk");
 assert.equal(names(r,"don")[0],"Dawny");
 const none=make("n",2,now);for(const w of none)delete w.gracze[0].obrazenia;
 assert.equal(names(build(none),"don").includes("Al"),false);
});
test("records: one unreadable battle does not erase the season or the gang records",()=>{
 const walki=make("w",12,now);walki[3].data="zła";
 const r=build(walki);
 assert.equal(r.skipped,1);assert.equal(r.seasons[0].battles,11);assert.equal(names(r,"don").length,4);
 assert.equal(rec(r,"win-streak").rows.length,1);assert.equal(rec(r,"battles").rows.length,10);
});
test("records: archived seasons are included once, ranked and kept separate",()=>{
 const old=make("o",6,now-60*DAY,1000000),walki=make("w",12,now);
 const archive=[{data:now-59*DAY,sezon:"Lato",walki:old},{data:now-50*DAY,sezon:"Kopia",walki:[...old,walki[0]]}];
 const r=build(walki,archive);
 assert.equal(r.totals.battles,18);assert.equal(r.seasons.length,2);
 assert.equal(rec(r,"hits").rows[0].value,4005000);assert.equal(rec(r,"hits").rows.length,4);
 assert.equal(rec(r,"don").rows[0].value,12*400000+66000);
 assert.ok(rec(r,"weeks").rows.every((x,i,a)=>!i||a[i-1].value>=x.value));
 assert.equal(rec(r,"weeks").rows.reduce((n,x)=>n+x.value,0),r.totals.damage);
});
test("records: ties share a rank, collections and readiness",()=>{
 assert.deepEqual(rankRows([{name:"B",value:2},{name:"A",value:2},{name:"C",value:1},{name:"D",value:0},{name:"E",value:null}]).map(x=>[x.rank,x.name]),[[1,"A"],[1,"B"],[3,"C"]]);
 const r=build([]);
 assert.deepEqual(names(r,"decks"),["Al"]);assert.equal(names(r,"collector")[0],"Di");assert.equal(rec(r,"circles").rows[0].value,3);
 assert.deepEqual(rec(r,"don").rows,[]);assert.equal(r.totals.damage,null);
 assert.equal(build([],[],{ready:false}).ready,false);assert.ok(build([],[],{talie:null}).collection.every(c=>c.rows.length===0));
 const walki=make("w",4,now),before=JSON.stringify(walki);build(walki);assert.equal(JSON.stringify(walki),before);
});
test("COMMAND titles equal Records, week titles equal FAMILY TIMES, alert names the leader",()=>{
 // Sunday evening: the running week already has battles.
 const at=now-DAY+3600000,flags=[{duplikatOdczytu:true,konfliktOdczytu:false},{duplikatOdczytu:true,konfliktOdczytu:true},{obrazeniaNiepewne:true},{konfliktOdczytu:true}];
 const walki=make("w",12,now).map(w=>({...w,gracze:w.gracze.map((g,i)=>({...g,...flags[i]}))}));
 const boss=buildBossAssistant({walki,roster,ready:true,now:at}),r=build(walki,[],{now:at});
 const first=id=>rec(r,id).rows.filter(x=>x.rank===1).map(x=>[x.name,x.value]);
 for(const id of ["don","record","streak","progress"])assert.deepEqual(boss.season.awards.filter(a=>a.id===id).map(a=>[a.name,a.value]),first(id),id);
 const week=buildFamilyV5({walki,roster,archive:[],talie,posiadane,ready:true,now:at}).issues[0];
 assert.deepEqual(boss.week.awards.filter(a=>a.id==="don").map(a=>[a.name,a.value]),week.top.filter(t=>t.rank===1).map(t=>[t.name,t.value]));
 const data={walki,czlonkowie:roster,talie,posiadane,archiwumWalk:[]},alert=buildCommandCenter({data,gangReady:true,historyReady:true,now:at}).alerts.find(a=>a.id==="leadership-awards");
 // don, record, progress, four tied streaks and the collector.
 assert.equal(alert.detail,"Don Family: Di. Wyróżnienia sezonu: "+(boss.season.awards.length+1)+".");
});
test("COMMAND titles: a former player keeps the title without a dossier link, short series is no title",()=>{
 const walki=make("w",3,now);walki[0].gracze.push({nazwa:"Dawny",obrazenia:9e6,bylNaWalce:true});
 const a=recordedAwards(buildWarStatistics({walki,roster,now}),roster);
 assert.deepEqual(a.filter(x=>x.id==="don").map(x=>[x.name,x.memberId]),[["Dawny",null]]);assert.equal(a.some(x=>x.id==="streak"),false);
});
