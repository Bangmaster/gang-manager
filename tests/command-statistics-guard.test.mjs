import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {buildBossAssistant} from "../src/bossAssistant.mjs";
import {profileWar} from "../src/playerProfile.mjs";
import {przyrostyZWalk} from "../src/raportLogika.js";
import {buildStrategyContext} from "../src/strategyContext.mjs";
import {buildWarStatistics,resolveWarStatistics} from "../src/warStatistics.mjs";
import {buildLevelSeason,levelStatsFor,readLevel,levelStatsNote,levelOmissionNote} from "../src/levelProgress.mjs";
import {uporzadkujWalki,smartWarRanking,premiumWarAwards} from "../src/walkiSeason.js";
import {frekwencjaDane} from "../src/walkiQuality.js";
const source=await readFile(new URL("../src/WalkiView.js",import.meta.url),"utf8");
const start=source.indexOf("function obliczPodsumowanieSezonu("),end=source.indexOf("function GraczRaport(",start);
assert.ok(start>=0&&end>start);
const summary=new Function("uporzadkujWalki","frekwencjaDane","resolveWarStatistics",source.slice(start,end)+";return obliczPodsumowanieSezonu;")(uporzadkujWalki,frekwencjaDane,resolveWarStatistics);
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
test("saved activity preferred even with OCR warning; ranking is fallback",()=>{
 assert.deepEqual(readLevel(row(100,{poziomAkt:120,poziomAktNiepewny:false})),{value:120,verified:true,source:"activity"});
 assert.equal(readLevel(row(100,{poziomAkt:120})).value,120);
 assert.equal(readLevel(row(100,{poziomNiepewny:true,poziomAkt:120,poziomAktRecznie:true})).verified,true);
 assert.equal(readLevel(row(100,{poziomNiepewny:true,poziomRecznie:true,poziomAkt:120,poziomAktNiepewny:true})).value,120);
 assert.equal(readLevel(row(100,{poziomNiepewny:null})).uncertain,true);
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
 assert.equal(mixed.profile.progress,30);assert.equal(mixed.player.omitted,0);assert.equal(mixed.player.uncertain,1);assert.equal(mixed.player.to,Date.parse("2026-12-25"));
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


test("one current WALKI snapshot feeds the actual summary, profile, COMMAND and report",()=>{
 const w=[battle("a","2026-12-19",row(100)),battle("b","2026-12-21",row(120)),battle("c","2026-12-27",row(140))];
 const before=JSON.stringify(w),statistics=buildWarStatistics({walki:w,roster,ready:true,now});
 const season=summary(w,roster,{statistics,now});
 const p=profileWar(w,"ALFA",{roster,statistics,now});
 const c=buildBossAssistant({walki:w,roster,ready:true,now,statistics});
 const r=przyrostyZWalk(w,roster,null,{statistics,now});
 assert.equal(season.wszyscy,statistics.wszyscy);
 assert.equal(p.levelStats,statistics.levelReport.players.get("ALFA"));
 assert.equal(p.levelStats,season.wszyscy[0].levelStats);
 assert.equal(c.season.players[0].points,p.levelStats.points);
 assert.equal(c.season.players[0].delta,40);
 assert.equal(c.week.players[0].delta,20);
 assert.equal(r.delty.ALFA,40);
 assert.equal(p.total,season.wszyscy[0].obrazeniaLacznie);
 assert.equal(p.entries,season.wszyscy[0].uczestnictwa);
 assert.equal(JSON.stringify(w),before);
});

test("data update, readiness and roster changes cannot reuse a stale shared snapshot",()=>{
 const w=[battle("a","2026-12-21",row(100)),battle("b","2026-12-22",row(110))];
 const statistics=buildWarStatistics({walki:w,roster,ready:true,now});
 const saved=[...w,battle("c","2026-12-27",row(170))];
 assert.equal(buildBossAssistant({walki:saved,roster,ready:true,now,statistics}).season.players[0].delta,70);
 assert.equal(profileWar(saved,"ALFA",{roster,now,statistics}).progress,70);
 assert.equal(profileWar(w,"ALFA",{roster,ready:false,now,statistics}).progress,null);
 const replacement=[{id:"replacement",nazwa:"ALFA"}];
 assert.equal(profileWar(w,"ALFA",{roster:replacement,now,statistics}).progress,null);
});

test("same selected range has same endpoints; one in-window point does not borrow an older level",()=>{
 const w=[battle("a","2026-12-19",row(100)),battle("b","2026-12-21",row(120)),battle("c","2026-12-27",row(140))];
 const from=Date.parse("2026-12-21");
 const statistics=buildWarStatistics({walki:w,roster,now,period:"range",from});
 const r=przyrostyZWalk(w,roster,from,{now,statistics});
 assert.equal(r.delty.ALFA,20);assert.equal(r.szczegoly.ALFA.tOd,from);
 assert.equal(statistics.levelReport.players.get("ALFA").delta,20);
 const noPair=przyrostyZWalk(w,roster,Date.parse("2026-12-26"),{now,statistics});
 assert.equal(noPair.delty.ALFA,undefined);
 assert.equal(noPair.observedDelty.ALFA,undefined);
});

test("OCR, merged duplicate and damage conflict retain saved LVL; missing and unresolved identity stay diagnosable",()=>{
 const w=[battle("a","2026-12-19",row(100)),battle("b","2026-12-20",row(110)),
  battle("c","2026-12-21",row(120,{poziomNiepewny:true})),
  battle("d","2026-12-22",row(null)),battle("e","2026-12-23",row(140,{poziomNiepewny:null})),
  battle("f","2026-12-24",row(150,{duplikatOdczytu:true})),
  battle("g","2026-12-25",row(160,{konfliktOdczytu:true})),battle("h","2026-12-26",row(170,{sugestiaNicku:"other"}))];
 const {profile,player}=read(w);
 assert.equal(profile.progress,60);assert.equal(player.omitted,2);assert.equal(player.uncertain,2);
 assert.deepEqual(player.omittedDetails.map(x=>[x.battleId,x.reason]),[["d","no-valid-level"],["h","identity-suggestion"]]);
 assert.match(levelOmissionNote(player),/brak prawidłowego LVL/);
 assert.equal(player.to,Date.parse("2026-12-25"));
});

test("saved observations match WALKI and report with explicit quality",()=>{
 const w=[battle("a","2026-12-21",row(100)),battle("b","2026-12-27",row(140,{poziomNiepewny:undefined}))];
 const statistics=buildWarStatistics({walki:w,roster,now});
 const r=przyrostyZWalk(w,roster,null,{now,statistics});
 assert.equal(r.observedDelty.ALFA,40);assert.equal(r.delty.ALFA,40);assert.equal(r.szczegoly.ALFA.verified,false);
 assert.equal(statistics.levelReport.players.get("ALFA").verified,false);
});

test("raw recorded DMG and guarded DMG evidence are explicitly distinct, zero and absence retained",()=>{
 const w=[battle("a","2026-12-21",[row(100,{obrazenia:0}),row(50,{nazwa:"BRAVO",memberId:"b",obrazenia:12,obrazeniaNiepewne:true})]),
  battle("b","2026-12-27",row(110,{obrazenia:100}))];
 const stats=buildWarStatistics({walki:w,roster,now});
 assert.equal(stats.byName.get("BRAVO").obrazeniaLacznie,12);
 assert.equal(stats.guarded.members.find(m=>m.name==="BRAVO").total,null);
 assert.deepEqual(stats.guarded.members.find(m=>m.name==="ALFA").points.map(p=>p.damage),[0,100]);
 assert.equal(stats.levelReport.players.get("BRAVO").delta,null);
 assert.equal(resolveWarStatistics(stats,{walki:w,roster,ready:true,now}),stats);
});

test("production integration passes the same memoized snapshot to the intended views",async()=>{
 const app=await readFile(new URL("../src/App.js",import.meta.url),"utf8");
 for(const tag of ["CommandCenter","WalkiView","RaportView","PlayerProfile"]){
  const found=app.match(new RegExp("<"+tag+String.raw`(?=\s)[^>]*warStatistics=\{warStatistics\}`));
  assert.ok(found,tag+" consumes current statistics");
 }
 assert.match(app,/needsWarStatistics\?buildWarStatistics\(/);
});

test("27 saved battles, five OCR flags: +481 LVL and 2700 DMG throughout; no disappearance from TOP",()=>{
 const w=Array.from({length:27},(_,i)=>battle(String(i),new Date(Date.UTC(2026,11,i<22?4+i:26+Math.floor((i-22)/3),i<22?12:8+(i-22)%3)).toISOString(),row(1000+Math.round(i<=21?406*i/21:406+75*(i-21)/5),{poziomNiepewny:i>=22,obrazeniaNiepewne:i>=22,duplikatOdczytu:i===26,bylNaWalce:true})));
 const before=JSON.stringify(w),{profile,player,season}=read(w);
 assert.equal(player.delta,481);assert.equal(player.samples,27);assert.equal(player.uncertain,5);assert.equal(player.omitted,0);
 const statistics=buildWarStatistics({walki:w,roster,now});
 const r=przyrostyZWalk(w,roster,null,{statistics,now});assert.equal(r.delty.ALFA,481);
 assert.equal(profile.total,2700);assert.equal(season.wszyscy[0].damageTotal,2700);assert.equal(statistics.recorded.members[0].total,2700);
 assert.equal(profile.attendance.byl,27);
 for(const [mode,expected] of [["DMG",2700],["LVL",481]]){
  const ctx=buildStrategyContext({strategyState:{version:1,epoch:"demo",region:"asia",changes:[{mode,at:Date.parse("2026-12-04")}]},walki:w,roster,now});
  assert.equal(ctx.ranking[0].value,expected);assert.equal(ctx.ranking[0].samples,27);assert.equal(ctx.ranking[0].verified,false);assert.equal(ctx.leaders.length,0);
  assert.equal(ctx.brief.get("a").qualityWarning,true);
 }
 assert.equal(JSON.stringify(w),before);
});
test("valid zero distinct from missing and activity-only, duplicate battle does not inflate DMG or attendance",()=>{
 const a=battle("a","2026-12-21",row(100,{obrazenia:0,bylNaWalce:true}));
 const b=battle("b","2026-12-22",row(101,{obrazenia:0,tylkoAktywnosc:true,bylNaWalce:true}));
 const c=battle("c","2026-12-23",row(102,{obrazenia:null,bylNaWalce:true}));
 const d=battle("d","2026-12-24",row(103,{obrazenia:25,obrazeniaNiepewne:true,bylNaWalce:true}));
 const s=buildWarStatistics({walki:[a,b,c,d,d],roster,now});
 assert.equal(s.byName.get("ALFA").damageSamples,2);assert.equal(s.byName.get("ALFA").damageTotal,25);assert.equal(s.byName.get("ALFA").obecnosciLacznie,4);
 assert.equal(profileWar([b,c],"ALFA",{roster,now}).total,null);assert.equal(profileWar([a],"ALFA",{roster,now}).total,0);
 assert.equal(s.recorded.members[0].total,25);assert.equal(s.recorded.members[0].points.length,2);
});

test("single merged OCR damage conflict stays visible, actual conflicting duplicate is not silently selected by COMMAND",()=>{
 const w=[battle("a","2026-12-21",row(100)),battle("b","2026-12-22",row(110,{konfliktOdczytu:true,duplikatOdczytu:true,obrazenia:150}))];
 const inputs={strategyState:{version:1,epoch:"demo",changes:[{mode:"DMG",at:Date.parse("2026-12-21")}]},walki:w,roster,now};
 const c=buildStrategyContext(inputs);assert.equal(c.ranking[0].value,250);assert.equal(c.ranking[0].verified,false);assert.equal(c.brief.get("a").damage.length,0);
 const broken=[w[0],{...w[1],gracze:[row(110),row(120)]}];
 assert.ok(!buildStrategyContext({...inputs,walki:broken}).ranking.some(r=>r.name==="ALFA"));
});

test("numeric activity observation is not replaced by an older confirmed ranking level",()=>{
 const w=[battle("a","2026-12-21",row(100)),battle("b","2026-12-22",row(105,{poziomAkt:120,poziomAktNiepewny:true}))];
 const {player,profile}=read(w);assert.equal(player.delta,20);assert.equal(profile.level,120);assert.equal(player.uncertain,1);assert.equal(player.points[1].source,"activity");
});
