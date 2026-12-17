import test from "node:test";
import assert from "node:assert/strict";
import {DAY,progressHistory,rollingProgressWalks,progressSeries,biggestProgress} from "../src/reportProgress.js";
import {drawReportGraphic,GRAPHIC_W,GRAPHIC_H} from "../src/reportGraphic.js";
const members=[{nazwa:"ALFA"},{nazwa:"BRAVO"}];
const start=Date.UTC(2026,10,5,12);
const battle=(d,gracze,id="w"+d)=>({id,data:new Date(start+d*DAY).toISOString(),gracze});
const rows=(d)=>[{nazwa:"ALFA",poziom:1000+5*d,obrazenia:1000},{nazwa:"BRAVO",poziom:1000+3*d+Math.max(0,d-28)*9,obrazenia:d>=28?2000:1000}];
const wars=Array.from({length:43},(_,d)=>battle(d,rows(d)));
const hist=()=>progressHistory(wars,members);

test("REPORT progress compares equal 14-day windows and returns actual level growth",()=>{
 const r=biggestProgress(hist(),"azja",14).winner;
 assert.equal(r.name,"BRAVO");assert.equal(r.before,42);assert.equal(r.after,168);
 assert.equal(r.mid-r.start,14*DAY);assert.equal(r.end-r.mid,14*DAY);
});
test("REPORT European improvement uses distinct battle samples and previous boundary is exclusive",()=>{
 const r=biggestProgress(hist(),"europa",14).winner;
 assert.equal(r.name,"BRAVO");assert.equal(r.before,1000);assert.equal(r.after,2000);assert.equal(r.change,100);
});
test("REPORT season and insufficient 30+30 history have honest no-comparison status",()=>{
 assert.equal(biggestProgress(hist(),"azja",0).reason,"season");
 assert.equal(biggestProgress(hist(),"europa",30).reason,"history");
 assert.equal(biggestProgress(progressHistory([],members),"azja",14).reason,"history");
});
test("REPORT excludes uncertain levels and retains trustworthy fallback, no synthetic zero damage",()=>{
 const h=progressHistory([
  battle(0,[{nazwa:"ALFA",poziomAkt:9999,poziomAktNiepewny:true,poziom:123,obrazenia:null}]),
  battle(1,[{nazwa:"ALFA",poziom:555,poziomNiepewny:true,obrazenia:0}]),
  battle(2,[{nazwa:"ALFA",poziomAkt:125,obrazenia:"300"}]),
  battle(3,[{nazwa:"ALFA",poziom:126,obrazenia:-100}]),
 ],members);
 assert.deepEqual(progressSeries(h,"ALFA","azja",0).map(p=>p.v),[123,125,126]);
 assert.deepEqual(progressSeries(h,"ALFA","europa",0).map(p=>p.v),[0]);
 assert.deepEqual(progressSeries(h,"BRAVO","europa",0),[]);
});
test("REPORT skips corrupted timestamps, deduplicates battle IDs and rows, retains chronological order",()=>{
 const a=battle(0,[{nazwa:"ALFA",poziom:100,obrazenia:30},{nazwa:"ALFA",poziom:101,obrazenia:45}]);
 const input=[battle(2,[{nazwa:"ALFA",poziom:105,obrazenia:50}]),a,a,{id:"bad",data:null,gracze:[]},{id:"bad2",data:"invalid",gracze:[]}];
 const before=JSON.stringify(input);const h=progressHistory(input,members);
 assert.equal(JSON.stringify(input),before);assert.equal(h.battles.length,2);
 assert.deepEqual(progressSeries(h,"ALFA","azja",0).map(p=>p.v),[101,105]);
 assert.deepEqual(progressSeries(h,"ALFA","europa",0).map(p=>p.v),[45,50]);
});
test("REPORT excludes ambiguous nick and supports existing tagged level nickname",()=>{
 const h=progressHistory([battle(1,[{nazwa:"FAM ALFA",poziom:10,obrazenia:400},{nazwa:"FAM ZOLC",poziom:99}])],[...members,{nazwa:"Żółć"},{nazwa:"Zolc"}]);
 assert.equal(progressSeries(h,"ALFA","azja",0)[0].v,10);
 assert.equal(progressSeries(h,"ALFA","europa",0).length,0);
 assert.equal(progressSeries(h,"Żółć","azja",0).length,0);
});
test("REPORT ignores sparse player, stale boundary, resets and very low previous level gain",()=>{
 const cases=[
  d=>d===14||d===28||d===42?{nazwa:"ALFA",poziom:d*20}:null,
  d=>d<19?null:{nazwa:"ALFA",poziom:d*20},
  d=>({nazwa:"ALFA",poziom:100+d*10-(d===30?100:0)}),
  d=>({nazwa:"ALFA",poziom:100+Math.floor(d/10)+Math.max(0,d-28)*100})
 ];
 for(const get of cases){
  const h=progressHistory(Array.from({length:43},(_,d)=>battle(d,[get(d)].filter(Boolean))),members);
  assert.equal(!!biggestProgress(h,"azja",14).winner,false);
 }
});
test("REPORT irregular LVL observation dates do not reward constant daily growth",()=>{
 const h=progressHistory(Array.from({length:43},(_,d)=>battle(d,d===28?[]:[{nazwa:"ALFA",poziom:1000+5*d}])),members);
 assert.equal(biggestProgress(h,"azja",14).reason,"no-improvement");
});
test("REPORT Europa excludes zero baseline, sparse coverage and no improvement",()=>{
 for(const get of [
  d=>({nazwa:"ALFA",obrazenia:d<28?0:1000}),
  d=>d%5===0?{nazwa:"ALFA",obrazenia:d<28?1:1000}:null,
  d=>({nazwa:"ALFA",obrazenia:1000}),
 ]){
  const h=progressHistory(Array.from({length:43},(_,d)=>battle(d,[get(d)].filter(Boolean))),members);
  assert.equal(!!biggestProgress(h,"europa",14).winner,false);
 }
});
test("REPORT graph selected period has only real points within boundaries",()=>{
 const h=hist();const p=progressSeries(h,"BRAVO","azja",7);
 assert.equal(p.length,8);assert.equal(p[0].t,h.end-7*DAY);assert.equal(p.at(-1).t,h.end);
 assert.equal(progressSeries(h,"BRAVO","europa",7).length,8);
});
test("REPORT graphic contains exactly existing positive medalists and no fake progress",()=>{
 const texts=[];const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),measureText:t=>({width:String(t).length*20}),fillText:t=>texts.push(String(t))},{get(o,k){return o[k]||(()=>{});}});
 for(const count of [0,1,2,3]){
  texts.length=0;drawReportGraphic(ctx,{mode:"azja",period:"test",medalists:members.slice(0,count).map(m=>({...m,glowna:100})).concat(count===3?[{nazwa:"CHARLIE",glowna:80}]:[]),median:50,winner:null});
  assert.equal(texts.includes("ALFA"),count>0);assert.equal(texts.includes("BRAVO"),count>1);assert.equal(texts.includes("CHARLIE"),count===3);
  assert.ok(texts.includes("Brak wyróżnienia"));assert.equal(texts.includes("Brak wyróżnionych w tym okresie"),count===0);
 }
 assert.equal(GRAPHIC_W,1080);assert.equal(GRAPHIC_H,1350);
});

const longer = Array.from({length:64},(_,d)=>battle(d,[{nazwa:"ALFA",poziom:1000+3*d,obrazenia:1000},{nazwa:"BRAVO",poziom:1000+3*d+Math.max(0,d-33)*6+Math.max(0,d-56)*9,obrazenia:1000+d*100}]));
test("REPORT history fix restores both modes for 7/14/30 days across archived seasons",()=>{
 const current=longer.slice(-14), archive=[{walki:longer.slice(0,20)},{walki:longer.slice(20,-14)}];
 const snapshot=JSON.stringify({current,archive});
 const live=progressHistory(current,members), merged=progressHistory(rollingProgressWalks(current,archive),members);
 for (const mode of ["azja","europa"]) for (const days of [7,14,30]) {
  assert.equal(biggestProgress(live,mode,days).reason,"history");
  assert.equal(biggestProgress(merged,mode,days).winner.name,"BRAVO");
 }
 assert.equal(merged.end,live.end);
 assert.equal(merged.battles.length,64);
 assert.equal(progressSeries(merged,"BRAVO","azja",30).length,31);
 assert.equal(progressSeries(merged,"BRAVO","europa",30).length,31);
 assert.equal(JSON.stringify({current,archive}),snapshot);
});
test("REPORT archive cannot duplicate current battles, overlap current season or move its end",()=>{
 const current=longer.slice(-14);
 const archive=[{walki:[longer[0],{...longer[1],id:current[0].id},longer[2],{...longer[51],id:"overlap"},battle(70,rows(70)),{...longer[3],data:"invalid"},{...longer[4],id:null}]},{walki:[longer[0],longer[5]]}];
 const merged=rollingProgressWalks(current,archive);
 assert.deepEqual(merged.map(w=>w.id),[...current.map(w=>w.id),longer[0].id,longer[5].id,longer[2].id]);
 assert.equal(progressHistory(merged,members).end,progressHistory(current,members).end);
});
test("REPORT archive cannot create a report when current season is empty or dates are invalid",()=>{
 const archive=[{walki:longer}];
 for(const current of [[],[{id:"bad",data:"invalid",gracze:[]}],null]){
  const h=progressHistory(rollingProgressWalks(current,archive),members);
  assert.equal(h.end,null);
  assert.equal(biggestProgress(h,"azja",7).reason,"history");
  assert.equal(progressSeries(h,"BRAVO","europa",7).length,0);
 }
});
test("REPORT old walk formats and incomplete archive remain safe and cannot invent progress",()=>{
 const current=longer.slice(-14);
 const archive=[null,{walki:"broken"},{walki:[null,{id:"old",data:longer[30].data,gracze:{bad:true}}]}];
 const h=progressHistory(rollingProgressWalks(current,archive),members);
 assert.equal(biggestProgress(h,"azja",14).reason,"history");
 assert.deepEqual(rollingProgressWalks(current,null),current);
 assert.equal(biggestProgress(h,"europa",30).reason,"history");
});
