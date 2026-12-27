import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {buildBossAssistant} from "../src/bossAssistant.mjs";
import {profileWar} from "../src/playerProfile.mjs";
import {buildLevelSeason,levelStatsFor,readLevel,levelStatsNote} from "../src/levelProgress.mjs";
import {uporzadkujWalki,smartWarRanking,premiumWarAwards} from "../src/walkiSeason.js";
import {frekwencjaDane} from "../src/walkiQuality.js";
const source=await readFile(new URL("../src/WalkiView.js",import.meta.url),"utf8");
const start=source.indexOf("function obliczPodsumowanieSezonu("),end=source.indexOf("function GraczRaport(",start);
assert.ok(start>=0&&end>start);
const summary=new Function("uporzadkujWalki","frekwencjaDane","buildLevelSeason","levelStatsFor",source.slice(start,end)+";return obliczPodsumowanieSezonu;")(uporzadkujWalki,frekwencjaDane,buildLevelSeason,levelStatsFor);
const now=Date.parse("2026-12-27T20:59Z");
const roster=[{id:"a",nazwa:"ALFA"},{id:"b",nazwa:"BRAVO"}];
const row=(value,extra={})=>({nazwa:"ALFA",memberId:"a",poziom:value,obrazenia:100,tarcze:0,poziomNiepewny:false,...extra});
const battle=(id,data,g)=>({id,data,gracze:Array.isArray(g)?g:[g],nazwa:id});
const read=(walki,options={})=>{
 const r=options.roster??roster,input={walki,roster:r,now,ready:true,...options};
 const command=buildBossAssistant(input).season;
 const profile=profileWar(walki,"ALFA",{roster:r,ready:input.ready,now});
 const season=summary(walki,r,{now,ready:input.ready});
 const g=season?.wszyscy.find(g=>g.nazwa==="ALFA");
 const player=command.players.find(p=>p.name==="ALFA");
 assert.equal(profile.progress,g?.levelStats.delta??null);
 assert.equal(profile.progress,player?.delta??null);
 if(player){assert.deepEqual(profile.levelStats,levelStatsFor(buildLevelSeason(input),"ALFA"));assert.deepEqual(g.levelStats,profile.levelStats);assert.equal(smartWarRanking(season.wszyscy,"level").find(x=>x.g.nazwa==="ALFA").value,profile.progress);}
 return {command,profile,season,g,player};
};
test("synthetic 27/22 mismatch now identical in COMMAND/profile/WALKI and provisional",()=>{
 const w=Array.from({length:27},(_,i)=>battle(String(i),new Date(Date.UTC(2026,11,i<22?4+i:26+Math.floor((i-22)/3),i<22?12:8+(i-22)%3)).toISOString(),row(1000+Math.round(i<=21?406*i/21:406+75*(i-21)/5),i<22?{}:{poziomNiepewny:undefined})));
 const before=JSON.stringify(w);const {command,profile,season,player}=read(w);
 assert.equal(player.delta,481);assert.equal(player.samples,27);assert.equal(player.legacy,5);
 assert.equal(profile.level,1481);assert.equal(command.provisional,1);assert.equal(command.total,481);assert.equal(command.winners.length,0);
 assert.match(levelStatsNote(player),/5 bez flagi/);
 assert.equal(premiumWarAwards(season.wszyscy,{walki:27,wazne:[],priorytet:[]}).some(a=>a.tytul==="Największy progres"),false);
 assert.equal(JSON.stringify(w),before);
});
test("confirmed activity preferred, confirmed ranking over legacy activity, explicit uncertainty excluded",()=>{
 assert.deepEqual(readLevel(row(100,{poziomAkt:120,poziomAktNiepewny:false})),{value:120,verified:true,source:"activity"});
 assert.equal(readLevel(row(100,{poziomAkt:120})).value,100);
 assert.equal(readLevel(row(100,{poziomNiepewny:true,poziomAkt:120,poziomAktRecznie:true})).verified,true);
 assert.equal(readLevel(row(100,{poziomNiepewny:true,poziomRecznie:true,poziomAkt:120,poziomAktNiepewny:true})),null);
 assert.equal(readLevel(row(100,{poziomNiepewny:null})),null);
 assert.equal(readLevel(row(0)),null);
});
test("zero vs missing, exact duplicate at distinct time does not manufacture growth",()=>{
 const a=battle("a","2026-12-23",row(100)),b=battle("b","2026-12-24",row(100));
 assert.equal(read([a,a]).profile.progress,null);
 assert.equal(read([b,a,a]).profile.progress,0);
 assert.equal(read([a,b]).player.samples,2);
});
test("different levels in same instant, declining levels, duplicate ID and future row fail closed",()=>{
 const a=battle("a","2026-12-23",row(100));
 for(const b of [battle("b","2026-12-23",row(110)),battle("b","2026-12-24",row(90)),battle("a","2026-12-24",row(110)),battle("b","2026-12-28",row(110)),null,{id:"bad",data:"2026-12-25",gracze:{}}]){
  assert.equal(read([a,b]).profile.progress,null);
 }
});
test("conflicting identities and duplicate player rows cannot create a growth result",()=>{
 const a=battle("a","2026-12-22",row(100));
 for(const b of [battle("b","2026-12-24",row(120,{memberId:"other"})),battle("b","2026-12-24",[row(120),row(121)]),battle("b","2026-12-24",[row(120),row(130,{nazwa:"BRAVO"})])]){
  assert.equal(read([a,b]).profile.progress,null);
 }
});
test("readiness, missing and malformed levels, uncertainty and provisional first/last",()=>{
 const a=battle("a","2026-12-22",row(100)),b=battle("b","2026-12-24",row(120));
 assert.equal(read([a,b],{ready:false}).profile.progress,null);
 const mixed=read([a,b,battle("c","2026-12-25",row(130,{poziomNiepewny:true}))]);
 assert.equal(mixed.profile.progress,20);assert.equal(mixed.player.omitted,1);assert.equal(mixed.player.to,Date.parse("2026-12-24"));
});
test("verified leaders get award, provisional leader or tie does not; week and season separate",()=>{
 const w=[battle("a","2026-12-19", [row(100),row(100,{nazwa:"BRAVO",memberId:"b"})]),battle("b","2026-12-22",[row(120),row(130,{nazwa:"BRAVO",memberId:"b"})]),battle("c","2026-12-27",[row(150),row(150,{nazwa:"BRAVO",memberId:"b",poziomNiepewny:undefined})])];
 const {command}=read(w);assert.equal(command.winners.length,0);
 const report=buildBossAssistant({walki:w,roster,ready:true,now});
 assert.equal(report.week.players.find(p=>p.name==="ALFA").delta,30);assert.equal(report.week.winners[0].name,"ALFA");
 const strict=w.map(v=>({...v,gracze:v.gracze.map(g=>({...g,poziomNiepewny:false}))}));
 assert.equal(read(strict).command.winners.length,2);
});
test("archive uses recorded identities, former player not merged to reused current ID",()=>{
 const old=[battle("a","2026-12-22",row(100,{nazwa:"OLD"})),battle("b","2026-12-24",row(110,{nazwa:"OLD"}))];
 const archive=summary(old,null,{now});assert.equal(archive.wszyscy[0].levelStats.delta,10);
 const mixed=summary([...old,battle("c","2026-12-25",row(140))],roster,{now});
 assert.equal(mixed.wszyscy.find(g=>g.nazwa==="ALFA").levelStats.delta,null);
 assert.equal(mixed.wszyscy.find(g=>g.nazwa==="OLD").levelStats.delta,null);
});
