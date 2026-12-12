import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as engine from '../src/eventV4Priority.mjs';
const legacy=new Function(readFileSync(new URL('../public/algorytmy.js',import.meta.url),'utf8')+';return {generujAlgorytm,generujAlgorytmV3};')();
function qualitySuite(test,assert,engine,legacy){
 const {solveEventV4:solve,validateEventV4:validate,compareEventScores:compare}=engine;
 function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
 function fixture(rand,n,rec,don,mode){
  const ids=Array.from({length:n},(_,i)=>"P"+String(i).padStart(2,"0"));
  const talieEvent=Array.from({length:7},(_,i)=>({id:"T"+i,numer:i+1,nazwa:"T"+i,nagroda_amunicja:[12000,5000,5000,1000,1000,0,0][i],karty:Array.from({length:9},(_,j)=>({nazwa:"C"+j,typ:"diamentowa"}))}));
  const x={eventEpoch:"synthetic",talieEvent,czlonkowie:ids.map(id=>({id,nazwa:id,krag:1,kragEvent:1})),receiverIds:ids.slice(0,rec),donorIds:ids.slice(n-don),posiadaneEvent:{},duplikatyEvent:{},engagement:Object.fromEntries(ids.map(id=>[id,Math.floor(rand()*5)/4])),lastRound:false};
  for(const p of ids)for(const t of talieEvent)for(const c of t.karty){const k=p+"_"+t.id+"_"+c.nazwa;if(rand()<(mode==="dense"?.82:mode==="circle"?.96:.63)){x.posiadaneEvent[k]=true;if(x.donorIds.includes(p)&&rand()<(mode==="dense"?.7:.32))x.duplikatyEvent[k]=true}}
  return x;
 }
 function small(rand,i){
  const pick=n=>Math.floor(rand()*n);
  const x=fixture(rand,7,3,4,"sparse");x.activeDeckIds=["T0","T1"];x.lastRound=i%2===0;x.posiadaneEvent={};x.duplikatyEvent={};
  for(const p of x.receiverIds)for(const t of x.talieEvent.slice(0,2)){const miss=new Set();while(miss.size<1+i%3)miss.add(pick(4));for(const c of t.karty)if(!miss.has(Number(c.nazwa.slice(1))))x.posiadaneEvent[p+"_"+t.id+"_"+c.nazwa]=true;}
  if(i%5===0)for(const p of x.receiverIds)for(const t of x.talieEvent.slice(2))for(const c of t.karty)x.posiadaneEvent[p+"_"+t.id+"_"+c.nazwa]=true;
  for(const d of x.donorIds)for(let k=0;k<2;k++){const t="T"+pick(2),c="C"+pick(4),key=d+"_"+t+"_"+c;x.posiadaneEvent[key]=true;x.duplikatyEvent[key]=true;}
  return x;
 }
 // Deliberately separate enumerator: generate actual donor assignments, then
 // use the public validator to reject invalid leaves and score legal schedules.
 function oracle(x){
  const slots=x.donorIds.map(d=>{const out=[];for(const p of x.receiverIds)for(const t of x.talieEvent.filter(t=>x.activeDeckIds.includes(t.id)))for(const c of t.karty){if(x.duplikatyEvent[d+"_"+t.id+"_"+c.nazwa]&&!x.posiadaneEvent[p+"_"+t.id+"_"+c.nazwa])out.push({donorId:d,receiverId:p,deckId:t.id,card:c.nazwa})}return out});
  let best=validate(x,[]),checked=0;const used=new Set();
  function visit(i,cur){if(i===slots.length){let s;try{s=validate(x,cur)}catch{return}checked++;if(compare(s.vector,best.vector)>0)best=s;return}visit(i+1,cur);for(const z of slots[i]){const k=z.receiverId+"_"+z.deckId+"_"+z.card;if(used.has(k))continue;used.add(k);cur.push(z);visit(i+1,cur);cur.pop();used.delete(k)}}
  visit(0,[]);return {best,checked};
 }
 test("36 seeded small graphs match exhaustive legal schedule oracle",()=>{
  const rand=rng(1234567);let checked=0;
  for(let i=0;i<36;i++){const x=small(rand,i),a=solve(x),b=oracle(x);checked+=b.checked;assert.equal(compare(a.score.vector,b.best.vector),0,"oracle mismatch case "+i);assert.equal(a.search.globalOptimalityProven,true);assert.ok(a.search.states<=a.search.maxStates)}
  assert.equal(checked,8172);
 });
 test("nine 20-member stress fixtures produce legal deterministic full utilization",()=>{
  const rand=rng(1234567);for(let i=0;i<36;i++)small(rand,i);
  for(let i=0;i<9;i++){const x=fixture(rand,20,20,["sparse","dense","circle"][i%3]);x.lastRound=i%2===1;const a=solve(x),v=validate(x,a.rows);assert.equal(compare(v.vector,a.score.vector),0);assert.equal(a.score.sends,20);assert.ok(a.search.states<=a.search.maxStates);assert.equal(a.search.globalOptimalityProven,false);assert.equal(a.search.truncated,true);}
 });
 test("12 seeded 20-member fixtures compare legal V1/V3/V4 under the same hard cap",()=>{
  const rand=rng(90210),ids=Array.from({length:20},(_,i)=>"P"+String(i).padStart(2,"0"));
  for(let i=0;i<12;i++){
   const mode=["sparse","dense","circle"][i%3],talieEvent=Array.from({length:7},(_,j)=>({id:"T"+j,numer:j+1,nazwa:"T"+j,nagroda_amunicja:[12000,5000,5000,1000,1000,0,0][j],karty:Array.from({length:9},(_,k)=>({nazwa:"C"+k,typ:"diamentowa"}))})),czlonkowie=ids.map(id=>({id,nazwa:id,krag:1,kragEvent:1}));
   const x={eventEpoch:"synthetic",talieEvent,czlonkowie,posiadaneEvent:{},duplikatyEvent:{},receiveLimits:Object.fromEntries(ids.map(id=>[id,3]))};
   for(const p of ids)for(const t of talieEvent)for(const c of t.karty){const k=p+"_"+t.id+"_"+c.nazwa;if(rand()<(mode==="dense"?.82:mode==="circle"?.96:.63)){x.posiadaneEvent[k]=true;if(rand()<(mode==="dense"?.7:.32))x.duplikatyEvent[k]=true}}
   const v4=solve(x);assert.equal(v4.score.sends,20);
   for(const fn of Object.values(legacy)){const old=fn({talie:talieEvent,czlonkowie,wszyscyCzlonkowie:czlonkowie,posiadane:x.posiadaneEvent,duplikaty:x.duplikatyEvent,typWymiany:"event",tryb:"priorytet",maxKartNaOsobe:3,sprawiedliwe:false});const rows=old.planoweWymiany.map(w=>({donorId:w.od,receiverId:w.do,deckId:w.talia,card:w.karta}));const s=validate(x,rows);const n=1+s.closedByPriority.length;assert.ok(compare(v4.score.vector.slice(0,n),s.vector.slice(0,n))>=0,"strategic regression "+i);}
  }
 });
 test("STRATEGY GUARD A/B invariant on seeded 20-member dense, sparse and near-circle fixtures",()=>{
  const rand=rng(326307);
  for(let i=0;i<6;i++){
   const x=fixture(rand,20,20,20,["dense","sparse","circle"][i%3]);x.engagement=Object.fromEntries(x.czlonkowie.map(p=>[p.id,rand()]));
   if(i%2===0){x.activeDeckIds=["T0","T1","T2","T3"];x.receiveLimits={P00:1,P01:4,P02:0};}
   for(const lastRound of [false,true]){
    const input={...x,lastRound},budget=i%2===0?50:2500,neutral=solve({...input,engagement:{}},{maxStates:budget}),actual=solve(input,{maxStates:budget});
    const baseline=validate(input,neutral.rows),verified=validate(input,actual.rows);
    assert.deepEqual(actual.score,verified);assert.ok(compare(verified.vector,baseline.vector)>=0,"A/B regression "+i+" "+lastRound);
    assert.equal(actual.search.globalOptimalityProven,false);assert.ok(actual.search.strategyGuard.totalStates<=2*budget);
    assert.deepEqual(actual.search.strategyGuard.baselineVector,baseline.vector);
   }
  }
 });
}
qualitySuite(test,assert,engine,legacy);
