import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as engine from '../src/eventV4Priority.mjs';
function registerTests(test,assert,engine){
 const {solveEventV4:solve,validateEventV4:validate,compareEventScores:compare}=engine;
 function fixture(){const ids=["A","B","C","D","E","F","G","H"];const t=Array.from({length:7},(_,i)=>({id:"T"+i,numer:i+1,nagroda_amunicja:i===0?12000:i===1?5000:1000,karty:Array.from({length:9},(_,j)=>({nazwa:"C"+j,typ:"diamentowa"}))}));return {eventEpoch:"demo",talieEvent:t,czlonkowie:ids.map(id=>({id,kragEvent:1})),posiadaneEvent:{},duplikatyEvent:{},receiverIds:["A","B","C","D"],donorIds:["E","F","G","H"]}}
 function deck(x,p,t,missing){for(let j=0;j<9;j++){const k=p+"_T"+t+"_C"+j;if(!missing.includes(j))x.posiadaneEvent[k]=true;else delete x.posiadaneEvent[k]}}
 function gift(x,p,t,c){const k=p+"_T"+t+"_C"+c;x.posiadaneEvent[k]=true;x.duplikatyEvent[k]=true}
 const row=(d,p,t,c)=>({donorId:d,receiverId:p,deckId:"T"+t,card:"C"+c});
 const closed=(r,p,t)=>r.score.closures.some(c=>c.memberId===p&&c.deckId==="T"+t);
 test("one high-priority deck beats three lower, with three coordinated donors",()=>{const x=fixture();deck(x,"A",0,[0,1,2]);for(const p of ["B","C","D"])deck(x,p,1,[0]);for(const [d,c] of [["E",0],["F",1],["G",2]]){gift(x,d,0,c);gift(x,d,1,0)}x.donorIds=["E","F","G"];const r=solve(x);assert.ok(closed(r,"A",0));assert.equal(r.score.closures.length,1);assert.equal(r.rows.length,3)});
 test("unavailable third card loses to immediately closable lower deck",()=>{const x=fixture();deck(x,"A",0,[0,1,2]);deck(x,"B",1,[0]);gift(x,"E",0,0);gift(x,"E",1,0);gift(x,"F",0,1);const r=solve(x);assert.ok(closed(r,"B",1));assert.ok(!closed(r,"A",0))});
 test("ordinary four-card closure cannot bypass receiver cap; residual donor can help another member",()=>{const x=fixture();deck(x,"A",0,[0,1,2,3]);for(let i=0;i<4;i++)gift(x,["E","F","G","H"][i],0,i);const r=solve(x);assert.ok(r.rows.filter(z=>z.receiverId==="A").length<=3);assert.equal(r.rows.length,4);assert.ok(!closed(r,"A",0));assert.throws(()=>validate(x,["E","F","G","H"].map((d,i)=>row(d,"A",0,i))))});
 test("four-card true circle exception over cosmetic alternatives",()=>{const x=fixture();for(let t=0;t<7;t++)deck(x,"A",t,t===0?[0,1,2,3]:[]);for(let i=0;i<4;i++)gift(x,["E","F","G","H"][i],0,i);deck(x,"B",1,[0]);gift(x,"E",1,0);const r=solve(x);assert.equal(r.score.circles,1);assert.equal(r.rows.length,4);assert.equal(r.score.received[0].circleException,true)});
 test("filtered deck cannot create false circle",()=>{const x=fixture();for(let t=0;t<7;t++)deck(x,"A",t,t===0?[0,1,2,3]:t===6?[0]:[]);x.activeDeckIds=["T0"];for(let i=0;i<4;i++)gift(x,["E","F","G","H"][i],0,i);assert.equal(solve(x).score.circles,0);assert.throws(()=>validate(x,["E","F","G","H"].map((d,i)=>row(d,"A",0,i))))});
 test("explicit individual limit prevents even circle exception",()=>{const x=fixture();for(let t=0;t<7;t++)deck(x,"A",t,t===0?[0,1,2,3]:[]);for(let i=0;i<4;i++)gift(x,["E","F","G","H"][i],0,i);x.receiveLimits={A:3};assert.equal(solve(x).score.circles,0)});
 test("augmenting matching avoids using only donor for another slot",()=>{const x=fixture();deck(x,"A",0,[0,1]);gift(x,"E",0,0);gift(x,"E",0,1);gift(x,"F",0,0);const r=solve(x);assert.ok(closed(r,"A",0));assert.equal(r.rows.find(z=>z.card==="C1").donorId,"E");assert.equal(r.rows.find(z=>z.card==="C0").donorId,"F")});
 test("two equal-priority closures outrank one more engaged player",()=>{const x=fixture();deck(x,"A",0,[0,1]);deck(x,"B",0,[0]);deck(x,"C",0,[1]);gift(x,"E",0,0);gift(x,"F",0,1);x.engagement={A:1,B:0,C:0};const r=solve(x);assert.ok(closed(r,"B",0)&&closed(r,"C",0));assert.ok(!closed(r,"A",0))});
 test("same priority and count prefers lower closure cost even if engagement differs",()=>{const x=fixture();deck(x,"A",0,[0,1]);deck(x,"B",0,[0]);gift(x,"E",0,0);gift(x,"F",0,1);x.engagement={A:1,B:0};const r=solve(x);assert.ok(closed(r,"B",0));assert.ok(!closed(r,"A",0))});
 test("engagement breaks equal closure cost tie; unknown is neutral",()=>{const x=fixture();deck(x,"A",0,[0]);deck(x,"B",0,[0]);gift(x,"E",0,0);x.engagement={A:0};assert.ok(closed(solve(x),"B",0));x.engagement={A:1};assert.ok(closed(solve(x),"A",0))});
 test("final round removes preparation premium, not legitimate closures",()=>{const x=fixture();deck(x,"A",0,[0,1]);gift(x,"E",0,0);let r=solve(x);assert.equal(r.score.preparation.find(p=>p.priority===12000).count,1);x.lastRound=true;r=solve(x);assert.ok(r.score.preparation.every(p=>p.count===0));assert.equal(r.score.sends,1)});
 test("reject repeated donor, same card twice, unknown donor, recipient and deck",()=>{const x=fixture();gift(x,"E",0,0);gift(x,"F",0,0);assert.throws(()=>validate(x,[row("E","A",0,0),row("E","B",0,0)]));assert.throws(()=>validate(x,[row("E","A",0,0),row("F","A",0,0)]));assert.throws(()=>validate(x,[row("A","B",0,0)]));assert.throws(()=>validate(x,[row("E","F",0,0)]));x.activeDeckIds=["T1"];assert.throws(()=>validate(x,[row("E","A",0,0)]))});
 test("K4+ missing is blocked, explicit zero valid, uses EVENT not seasonal circle",()=>{const x=fixture();x.czlonkowie[0].krag=99;x.czlonkowie[0].kragEvent=4;assert.throws(()=>solve(x));for(const t of x.talieEvent)t.nagroda_amunicja_k4=0;deck(x,"A",0,[0]);gift(x,"E",0,0);x.receiverIds=["A"];const r=solve(x);assert.equal(r.score.closures[0].priority,0)});
 test("already complete circle/decks not counted; invalid catalogue fails",()=>{const x=fixture();for(let t=0;t<7;t++)deck(x,"A",t,[]);assert.equal(solve(x).score.circles,0);x.talieEvent.pop();assert.throws(()=>solve(x))});
 test("deterministic order, bounded search, independently validated schedule",()=>{const x=fixture();for(const p of ["A","B","C","D"])deck(x,p,0,[0]);for(const p of ["E","F","G","H"])gift(x,p,0,0);const r=solve(x,{maxStates:1});assert.equal(r.search.truncated,true);assert.equal(r.search.globalOptimalityProven,false);assert.equal(compare(r.score.vector,validate(x,r.rows).vector),0);x.czlonkowie.reverse();x.talieEvent.reverse();x.receiverIds.reverse();x.donorIds.reverse();assert.deepEqual(solve(x,{maxStates:1}),r)});
 test("reject duplicate card status without ownership and invalid limits",()=>{const x=fixture();x.duplikatyEvent.E_T0_C0=true;assert.throws(()=>solve(x));delete x.duplikatyEvent.E_T0_C0;x.receiveLimits={A:-1};assert.throws(()=>solve(x))});
 test("cap is per person across multiple decks, not per deck",()=>{const x=fixture();deck(x,"A",0,[0,1]);deck(x,"A",1,[0,1]);for(const [d,t,c] of [["E",0,0],["F",0,1],["G",1,0],["H",1,1]])gift(x,d,t,c);const r=solve(x);assert.ok(closed(r,"A",0));assert.ok(!closed(r,"A",1));assert.ok(r.rows.filter(z=>z.receiverId==="A").length<=3)});
 test("same tier one-card closure before three-card closure if equal other outcomes",()=>{const x=fixture();deck(x,"A",0,[0,1,2]);deck(x,"B",0,[0]);for(const [d,c] of [["E",0],["F",1],["G",2]])gift(x,d,0,c);x.engagement={A:1,B:0};assert.ok(closed(solve(x),"B",0))});
 // Boundary fixtures have one intended receiver and distinct donors, with missing cards split across decks.
 function circleBoundary(n){
  const x=fixture();x.receiverIds=["A"];x.donorIds=["B","C","D","E","F","G","H"].slice(0,n);
  const missing=Array.from({length:n},(_,i)=>({t:i%2,c:Math.floor(i/2)}));
  for(let t=0;t<7;t++)deck(x,"A",t,missing.filter(k=>k.t===t).map(k=>k.c));
  const rows=missing.map(({t,c},i)=>{const d=x.donorIds[i];gift(x,d,t,c);return row(d,"A",t,c)});
  return {x,rows};
 }
 const both=(x,fn)=>{for(const lastRound of [false,true])for(const maxStates of [1,2500])fn({...x,lastRound},maxStates)};
 test("circle cap boundaries 1–3 close normally in exact and bounded search, standard and final",()=>{
  for(const n of [1,2,3]){const {x,rows}=circleBoundary(n);both(x,(input,maxStates)=>{const r=solve(input,{maxStates});assert.equal(r.score.circles,1);assert.equal(r.rows.length,n);assert.equal(r.score.received[0].circleException,false);assert.equal(validate(input,rows).circles,1);assert.equal(r.search.globalOptimalityProven,maxStates===2500);});}
 });
 test("exactly four missing across decks may close a true circle with four distinct donors",()=>{
  const {x,rows}=circleBoundary(4);both(x,(input,maxStates)=>{const r=solve(input,{maxStates});assert.equal(r.score.circles,1);assert.equal(r.rows.length,4);assert.equal(r.score.received[0].circleException,true);assert.equal(validate(input,rows).circles,1);assert.equal(r.search.globalOptimalityProven,maxStates===2500);});
 });
 test("four missing but unavailable fourth card leaves at most three sends and no circle",()=>{
  const {x,rows}=circleBoundary(4);const z=rows[3];delete x.duplikatyEvent[z.donorId+"_"+z.deckId+"_"+z.card];
  both(x,(input,maxStates)=>{const r=solve(input,{maxStates});assert.equal(r.score.circles,0);assert.equal(r.rows.length,3);assert.equal(r.score.received[0].circleException,false);assert.equal(validate(input,rows.slice(0,3)).circles,0);assert.throws(()=>validate(input,rows),/Illegal donor/);});
 });
 test("five and seven missing cannot use true-circle exception even with all cards and distinct donors",()=>{
  for(const n of [5,7]){const {x,rows}=circleBoundary(n);both(x,(input,maxStates)=>{const r=solve(input,{maxStates});assert.equal(r.score.circles,0);assert.equal(r.rows.length,3);assert.equal(r.score.received[0].circleException,false);assert.throws(()=>validate(input,rows.slice(0,4)),/Receiver limit/);assert.throws(()=>validate(input,rows),/Receiver limit/);assert.equal(r.search.globalOptimalityProven,maxStates===2500);});}
 });
 test("manual limit 0–3 stays binding, limit 4 or legacy 5–20 cannot override hard cap",()=>{
  for(const n of [4,5,7])for(const cap of [0,1,2,3,4,5,20]){const {x,rows}=circleBoundary(n);x.receiveLimits={A:cap};both(x,(input,maxStates)=>{const r=solve(input,{maxStates});const expected=n===4&&cap>=4?4:Math.min(3,cap);assert.equal(r.rows.length,expected);assert.equal(r.score.circles,expected===4?1:0);assert.equal(validate(input,rows.slice(0,expected)).circles,expected===4?1:0);if(expected<n)assert.throws(()=>validate(input,rows.slice(0,expected+1)),/Receiver limit/);});}
 });
 test("four missing with a filtered-out deck cannot qualify; remaining transfers stay legal",()=>{
  const {x,rows}=circleBoundary(4);x.activeDeckIds=["T0"];both(x,(input,maxStates)=>{const r=solve(input,{maxStates});assert.equal(r.score.circles,0);assert.equal(r.rows.length,2);assert.ok(r.rows.every(z=>z.deckId==="T0"));assert.throws(()=>validate(input,rows),/Illegal donor/);});
 });
 test("STRATEGY GUARD reproduces bounded engagement loss and preserves neutral strategic baseline",()=>{
  const x=fixture();x.receiverIds=["A","B"];x.donorIds=["E","F"];x.activeDeckIds=["T0","T1"];x.receiveLimits={B:1};
  x.talieEvent[1].nagroda_amunicja=10000;
  deck(x,"A",0,[0]);deck(x,"B",0,[1]);deck(x,"B",1,[0]);
  gift(x,"E",0,0);gift(x,"E",0,1);gift(x,"F",1,0);x.engagement={A:0,B:1};
  for(const lastRound of [false,true]){
   const input={...x,lastRound},neutral=solve({...input,engagement:{}},{maxStates:1}),r=solve(input,{maxStates:1});
   assert.deepEqual(r.score.closedByPriority,[{priority:12000,count:1},{priority:10000,count:1}]);
   assert.deepEqual(r.rows,neutral.rows);
   assert.deepEqual(r.score,validate(input,r.rows));
   assert.equal(r.search.strategyGuard.selected,"neutral-baseline");
   assert.deepEqual(r.search.strategyGuard.baselineVector,validate(input,neutral.rows).vector);
   assert.equal(r.search.strategyGuard.totalStates,2);assert.equal(r.search.globalOptimalityProven,false);
  }
 });
 test("STRATEGY GUARD still rewards engagement for equal strategic outcomes, including bounded search",()=>{
  const x=fixture();x.receiverIds=["A","B"];x.donorIds=["E"];x.activeDeckIds=["T0"];deck(x,"A",0,[0]);deck(x,"B",0,[0]);gift(x,"E",0,0);x.engagement={A:0,B:1};
  for(const lastRound of [false,true]){const r=solve({...x,lastRound},{maxStates:1});assert.ok(closed(r,"B",0));assert.equal(r.search.strategyGuard.selected,"engaged");assert.ok(compare(r.score.vector,r.search.strategyGuard.baselineVector)>0);}
 });
 test("STRATEGY GUARD avoids duplicate search for neutral and exhaustive inputs",()=>{
  const x=fixture();x.receiverIds=["A","B"];x.donorIds=["E"];x.activeDeckIds=["T0"];deck(x,"A",0,[0]);deck(x,"B",0,[0]);gift(x,"E",0,0);
  const a=solve({...x,engagement:{A:.5001,B:.4999}},{maxStates:1});assert.equal(a.search.strategyGuard,undefined);assert.deepEqual(a,solve(x,{maxStates:1}));
  const r=solve({...x,engagement:{A:0,B:1}});assert.equal(r.search.globalOptimalityProven,true);assert.equal(r.search.strategyGuard,undefined);assert.ok(closed(r,"B",0));
 });
}
registerTests(test,assert,engine);
