import {STRATEGIES,exactTargets,slotKey,chooseStrategy,matchStrategy,countRows,compareVector} from './tradeStrategyCore.mjs';
// FAMILY EVENT V4 — isolated priority-engine core; no production wiring.
function engineFactory(){
 const fail=m=>{throw Error(m)};
 const NORMAL_LIMIT=3,CIRCLE_LIMIT=4;
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 const id=v=>{if((typeof v!=="string"||!v.trim()||v.length>200)&&!Number.isSafeInteger(v))fail("Invalid ID");return String(v)};
 const cmp=(a,b)=>a<b?-1:a>b?1:0;
 const priority=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000;
 const key=(p,t,c)=>`${p}_${t}_${c}`;
 const object=o=>o&&typeof o==="object"&&!Array.isArray(o);
 function reward(t,run){
  if(run>3){const v=t["nagroda_amunicja_k"+run];if(!priority(v))fail("Missing or invalid EVENT K4+ priority");return v;}
  for(let i=run;i>=2;i--){const v=t["nagroda_amunicja_k"+i];if(v!==undefined&&v!==null&&v!==""){if(!priority(v))fail("Invalid EVENT priority");return v;}}
  if(!priority(t.nagroda_amunicja))fail("Missing or invalid base EVENT priority");return t.nagroda_amunicja;
 }
 function model(input){
  if(!object(input)||!Array.isArray(input.talieEvent)||input.talieEvent.length!==7||!Array.isArray(input.czlonkowie)||input.czlonkowie.length<1||input.czlonkowie.length>20)fail("Expected full EVENT catalogue: 7 x 9 and 1–20 members");
  id(input.eventEpoch);
  if(!object(input.posiadaneEvent)||!object(input.duplikatyEvent))fail("Missing card maps");
  if(input.lastRound!==undefined&&typeof input.lastRound!=="boolean")fail("Invalid lastRound");
  const decks=input.talieEvent.map(t=>{
   if(!object(t)||!Number.isInteger(t.numer)||t.numer<1||t.numer>7||!Array.isArray(t.karty)||t.karty.length!==9)fail("Invalid EVENT deck");
   const cards=t.karty.map(c=>{if(!object(c)||c.typ!=="diamentowa"||typeof c.nazwa!=="string")fail("Invalid EVENT card");return id(c.nazwa)}).sort(cmp);
   if(new Set(cards).size!==9)fail("Duplicate card");
   return {id:id(t.id),number:t.numer,cards,raw:t};
  }).sort((a,b)=>a.number-b.number);
  if(new Set(decks.map(t=>t.id)).size!==7||new Set(decks.map(t=>t.number)).size!==7)fail("Duplicate deck");
  const people=input.czlonkowie.map(p=>{if(!object(p))fail("Invalid member");const run=p.kragEvent??1;if(!Number.isSafeInteger(run)||run<1||run>1000)fail("Invalid event circle");return {id:id(p.id),run}}).sort((a,b)=>cmp(a.id,b.id));
  if(new Set(people.map(p=>p.id)).size!==people.length)fail("Duplicate member");
  const restrict=(items,all)=>{if(items===undefined)return new Set(all);if(!Array.isArray(items))fail("Invalid restriction");const a=items.map(id);if(new Set(a).size!==a.length||a.some(x=>!all.includes(x)))fail("Unknown or duplicate restriction ID");return new Set(a)};
  const receivers=restrict(input.receiverIds,people.map(p=>p.id)),donors=restrict(input.donorIds,people.map(p=>p.id)),active=restrict(input.activeDeckIds,decks.map(t=>t.id));
  if(input.receiveLimits!==undefined&&!object(input.receiveLimits))fail("Invalid limits or engagement");
  const requested=exactTargets(input.requestedCounts??{},people.map(p=>p.id),4);
  if(input.strategy!==undefined&&!STRATEGIES.includes(input.strategy))fail("Invalid strategy");
  if(Object.entries(requested).some(([p,n])=>n>0&&!receivers.has(p)))fail("Blocked receiver with requested cards");
  const explicit=Object.assign(Object.create(null),input.receiveLimits??{}),engagement=input.engagement??{};
  for(const [p,n] of Object.entries(requested))explicit[p]=Math.min(explicit[p]??n,n);
  if(!object(explicit)||!object(engagement))fail("Invalid limits or engagement");
  for(const k of Object.keys(explicit))if(!people.some(p=>p.id===k)||!Number.isSafeInteger(explicit[k])||explicit[k]<0||explicit[k]>20)fail("Invalid individual limit");
  for(const k of Object.keys(engagement))if(!people.some(p=>p.id===k)||!Number.isFinite(engagement[k])||engagement[k]<0||engagement[k]>1)fail("Invalid engagement");
  const cells=new Map(),groups=[],slots=new Map(),weights=new Set();
  for(const p of people){
   // Legacy explicit limits up to 20 remain parseable, but can never raise the hard cap.
   const g={id:p.id,score:own(engagement,p.id)?Math.round(engagement[p.id]*1000):500,limit:own(explicit,p.id)?Math.min(NORMAL_LIMIT,explicit[p.id]):NORMAL_LIMIT,exception:!own(explicit,p.id)||explicit[p.id]>=CIRCLE_LIMIT,explicit:own(explicit,p.id)?Math.min(CIRCLE_LIMIT,explicit[p.id]):CIRCLE_LIMIT,decks:[],missing:[]};
   for(const t of decks){
    const d={id:t.id,missing:[],weight:null};
    for(const c of t.cards){
     const k=key(p.id,t.id,c);if(cells.has(k))fail("Ambiguous card key");
     const has=own(input.posiadaneEvent,k)?input.posiadaneEvent[k]:false,dup=own(input.duplikatyEvent,k)?input.duplikatyEvent[k]:false;
     if(typeof has!=="boolean"||typeof dup!=="boolean"||(dup&&!has))fail("Invalid card status");
     cells.set(k,{has,dup});
     if(!has){d.missing.push(k);g.missing.push(k);slots.set(k,{key:k,receiver:p.id,deck:t.id,card:c,donors:[]});}
    }
    if(d.missing.length&&receivers.has(p.id)&&active.has(t.id)){d.weight=reward(t.raw,p.run);weights.add(d.weight);}
    g.decks.push(d);
   }
   groups.push(g);
  }
  const groupMap=new Map(groups.map(g=>[g.id,g]));
  for(const s of slots.values())if(receivers.has(s.receiver)&&active.has(s.deck))s.donors=people.filter(p=>p.id!==s.receiver&&donors.has(p.id)&&cells.get(key(p.id,s.deck,s.card)).dup).map(p=>p.id);
  return {groups,groupMap,slots,weights:[...weights].sort((a,b)=>b-a),donorCount:donors.size,lastRound:input.lastRound===true};
 }
 // Evaluate changes only: priorities are ordinal, never summed as AMMO.
 function score(m,selected){
  const counts=new Map(m.weights.map(w=>[w,0])),prep=new Map(m.weights.map(w=>[w,0]));
  let circles=0,cost=0,eng=0,receivers=0,concentration=0,receiptEng=0;
  const circleRecipients=[],closures=[],received=[];
  for(const g of m.groups){
   const n=g.missing.filter(k=>selected.has(k)).length;if(!n)continue;
   receivers++;concentration+=n*n;receiptEng+=n*g.score;
   const circle=n===g.missing.length;if(circle){circles++;circleRecipients.push(g.id);eng+=g.score;}
   received.push({memberId:g.id,count:n,circleException:n===CIRCLE_LIMIT&&circle});
   for(const d of g.decks){
    if(!d.missing.length||d.weight===null)continue;const got=d.missing.filter(k=>selected.has(k)).length;
    if(got===d.missing.length){counts.set(d.weight,counts.get(d.weight)+1);cost+=got;eng+=g.score;closures.push({memberId:g.id,deckId:d.id,priority:d.weight,cards:got});}
    else if(got&&!m.lastRound)prep.set(d.weight,prep.get(d.weight)+got);
   }
  }
  return {vector:[circles,...counts.values(),-cost,eng,...prep.values(),selected.size,receivers,-concentration,receiptEng],circles,circleRecipients,closedByPriority:m.weights.map(w=>({priority:w,count:counts.get(w)})),closures,closureCards:cost,closureEngagement:eng,preparation:m.weights.map(w=>({priority:w,count:prep.get(w)})),sends:selected.size,receivers,received};
 }
 function compare(a,b){if(a.length!==b.length)fail("Incompatible score vectors");for(let i=0;i<a.length;i++){if(a[i]!==b[i])return cmp(a[i],b[i])}return 0}
 // Independent row validator; does not use matching or search.
 function validateModel(m,rows){
  if(!Array.isArray(rows)||rows.length>m.donorCount)fail("Invalid schedule length");
  const used=new Set(),selected=new Set();
  for(const r of rows){
   if(!object(r))fail("Invalid row");
   const d=id(r.donorId),p=id(r.receiverId),t=id(r.deckId),c=id(r.card),k=key(p,t,c),s=m.slots.get(k);
   if(!s||s.receiver!==p||s.deck!==t||s.card!==c||!s.donors.includes(d)||used.has(d)||selected.has(k))fail("Illegal donor/card/receiver assignment");
   used.add(d);selected.add(k);
  }
  for(const g of m.groups){const n=g.missing.filter(k=>selected.has(k)).length;if(n>g.explicit||(n>g.limit&&!(g.exception&&n===CIRCLE_LIMIT&&g.missing.length===CIRCLE_LIMIT)))fail("Receiver limit or false circle exception");}
  return score(m,selected);
 }
 function prepareValidator(input){const m=model(input);return rows=>validateModel(m,rows);}
 function validate(input,rows){return validateModel(model(input),rows);}
 // Maximum bipartite matching for a fixed set of recipient-card slots.
 function matching(m,selected){
  if(selected.size>m.donorCount)return null;
  const byDonor=new Map(),bySlot=new Map();
  const ordered=[...selected].map(k=>m.slots.get(k)).sort((a,b)=>a.donors.length-b.donors.length||cmp(a.key,b.key));
  function augment(s,seen){for(const d of s.donors){if(seen.has(d))continue;seen.add(d);const old=byDonor.get(d);if(!old||augment(old,seen)){byDonor.set(d,s);bySlot.set(s.key,d);return true;}}return false}
  for(const s of ordered)if(!augment(s,new Set()))return null;
  return [...bySlot].sort((a,b)=>cmp(a[0],b[0])).map(([k,d])=>{const s=m.slots.get(k);return {donorId:d,receiverId:s.receiver,deckId:s.deck,card:s.card}});
 }
 function legal(m,set){
  if(set.size>m.donorCount)return false;
  for(const g of m.groups){const n=g.missing.filter(k=>set.has(k)).length;if(n>g.explicit||(n>g.limit&&!(g.exception&&n===CIRCLE_LIMIT&&g.missing.length===CIRCLE_LIMIT)))return false;}return true;
 }
 function solveSingle(input,{maxStates=2500}={}){
  if(!Number.isSafeInteger(maxStates)||maxStates<1||maxStates>20000)fail("Invalid search budget");
  const m=model(input);
  // Enumerate every donor choice on small graphs when the entire tree fits the
  // state budget. Unlike bundle search, this also proves the best residual allocation.
  const donorOptions=new Map();
  for(const s of m.slots.values())for(const d of s.donors){
   if(!donorOptions.has(d))donorOptions.set(d,[]);
   donorOptions.get(d).push(s);
  }
  const exactOptions=[...donorOptions].sort((a,b)=>cmp(a[0],b[0])).map(([d,ss])=>[d,ss.sort((a,b)=>cmp(a.key,b.key))]);
  let upper=1,prefix=1;
  for(const [,ss] of exactOptions){prefix*=ss.length+1;upper+=prefix;if(upper>maxStates)break;}
  if(upper<=maxStates){
   let bestRows=[],bestScore=score(m,new Set()),states=0;
   const selected=new Set(),rows=[];
   function visit(i){
    states++;
    if(i===exactOptions.length){
     if(!legal(m,selected))return;
     const s=score(m,selected);
     if(compare(s.vector,bestScore.vector)>0){bestScore=s;bestRows=rows.slice();}
     return;
    }
    visit(i+1);
    const [d,ss]=exactOptions[i];
    for(const s of ss){
     if(selected.has(s.key))continue;
     selected.add(s.key);rows.push({donorId:d,receiverId:s.receiver,deckId:s.deck,card:s.card});
     visit(i+1);
     rows.pop();selected.delete(s.key);
    }
   }
   visit(0);
   const verified=validate(input,bestRows);
   if(compare(verified.vector,bestScore.vector)!==0)fail("Independent exact score mismatch");
   return {rows:bestRows,score:verified,search:{states,maxStates,truncated:false,globalOptimalityProven:true,method:"exhaustive-donor-choice"}};
  }
  const goals=[];
  for(const g of m.groups){
   const all=g.missing;
   if(all.length&&all.length<=m.donorCount&&all.every(k=>m.slots.get(k).donors.length)){const set=new Set(all);if(legal(m,set)&&matching(m,set))goals.push({keys:all,circle:1,weight:0,eng:g.score,id:g.id});}
   for(const d of g.decks)if(d.weight!==null&&d.missing.length&&d.missing.length<=g.limit&&d.missing.every(k=>m.slots.get(k).donors.length)){const set=new Set(d.missing);if(matching(m,set))goals.push({keys:d.missing,circle:0,weight:d.weight,eng:g.score,id:g.id+"/"+d.id});}
  }
  goals.sort((a,b)=>b.circle-a.circle||b.weight-a.weight||a.keys.length-b.keys.length||b.eng-a.eng||cmp(a.id,b.id));
  let best={set:new Set(),rows:[],score:score(m,new Set())},states=0,truncated=false;
  const finalists=[],seen=new Set();
  function candidate(set,rows){
   const s=score(m,set),signature=JSON.stringify([...set].sort(cmp));
   if(compare(s.vector,best.score.vector)>0)best={set,rows,score:s};
   if(seen.has(signature))return;seen.add(signature);finalists.push({set,rows,score:s,signature});finalists.sort((a,b)=>compare(b.score.vector,a.score.vector)||cmp(a.signature,b.signature));if(finalists.length>8)finalists.pop();
  }
  function add(set,keys){const next=new Set([...set,...keys]);if(next.size===set.size||!legal(m,next))return null;const rows=matching(m,next);return rows?{set:next,rows}:null}
  // Greedy seed plus capped include/exclude search over closure bundles.
  let seed={set:new Set(),rows:[]};candidate(seed.set,seed.rows);
  for(const g of goals){const n=add(seed.set,g.keys);if(n)seed=n;}candidate(seed.set,seed.rows);
  function dfs(i,set,rows){if(states>=maxStates){truncated=true;return;}states++;candidate(set,rows);if(i>=goals.length||set.size===m.donorCount)return;const n=add(set,goals[i].keys);if(n)dfs(i+1,n.set,n.rows);dfs(i+1,set,rows)}
  dfs(0,new Set(),[]);
  // Residual single-slot fill is heuristic. Final round has no prep premium.
  const options=[...m.slots.values()].filter(s=>s.donors.length).map(s=>{const g=m.groupMap.get(s.receiver),d=g.decks.find(d=>d.id===s.deck);return {...s,weight:d.weight,missing:d.missing.length,eng:g.score}}).sort((a,b)=>(m.lastRound?0:b.weight-a.weight||a.missing-b.missing)||a.donors.length-b.donors.length||b.eng-a.eng||cmp(a.key,b.key));
  function retain(current){const result=score(m,current.set);if(compare(result.vector,best.score.vector)>0)best={...current,score:result};}
  // Keep the original fill as a candidate. Also try distributing remaining
  // capacity across distinct recipients within each priority tier.
  const tiers=new Map();
  for(const s of options){const k=m.lastRound?0:s.weight;if(!tiers.has(k))tiers.set(k,[]);tiers.get(k).push(s);}
  for(const f of finalists){
   let current={set:f.set,rows:f.rows};
   for(const s of options){if(current.set.size===m.donorCount)break;const n=add(current.set,[s.key]);if(n)current=n;}retain(current);
   current={set:f.set,rows:f.rows};
   const received=new Map(m.groups.map(g=>[g.id,g.missing.filter(k=>current.set.has(k)).length]));
   for(const tier of tiers.values()){
    for(let level=0;level<3&&current.set.size<m.donorCount;level++){
     for(const s of tier){
      if(current.set.size===m.donorCount)break;
      if(received.get(s.receiver)!==level)continue;
      const n=add(current.set,[s.key]);if(n){current=n;received.set(s.receiver,level+1);}
     }
    }
   }
   retain(current);
  }
  const verified=validate(input,best.rows);if(compare(verified.vector,best.score.vector)!==0)fail("Independent score mismatch");
  return {rows:best.rows,score:verified,search:{states,maxStates,truncated,globalOptimalityProven:false,method:"bounded-bundle-search+matching+residual-fill"}};
 }
 // A bounded engagement-dependent traversal must not lose to its neutral baseline.
 // Both passes use the same search budget and legal input; re-score baseline rows
 // under the actual engagement, never compare vectors evaluated under different weights.
 function solveLegacy(input,{maxStates=2500}={}){
  const engaged=solveSingle(input,{maxStates});
  if(engaged.search.globalOptimalityProven||Object.values(input.engagement??{}).every(v=>Math.round(v*1000)===500))return engaged;
  const neutral=solveSingle({...input,engagement:{}},{maxStates});
  const baselineScore=validate(input,neutral.rows);
  const useBaseline=compare(baselineScore.vector,engaged.score.vector)>0;
  const winner=useBaseline?{rows:neutral.rows,score:baselineScore}:engaged;
  return {rows:winner.rows,score:winner.score,search:{
   ...engaged.search,globalOptimalityProven:false,truncated:engaged.search.truncated||neutral.search.truncated,
   strategyGuard:{selected:useBaseline?"neutral-baseline":"engaged",baselineStates:neutral.search.states,engagedStates:engaged.search.states,totalStates:neutral.search.states+engaged.search.states,baselineVector:baselineScore.vector}
  }};
 }
 // BALANCED only. Start from the unchanged, validated BALANCED plan. Existing
 // complete circles, manual quotas and each reward tier above 4k are protected.
 // Only additional 5/6→4 preparations may spend low-tier closures (one per
 // additional prepared circle). History is evaluated after strategy, never
 // used to order the strategic search.
 function fairBalanced(m,baseline,{edges,caps,targets,priority,waitStreak={}}){
  if(!object(waitStreak)||Object.entries(waitStreak).some(([p,n])=>!m.groupMap.has(p)||!Number.isSafeInteger(n)||n<0||n>50))fail("Invalid EVENT waiting history");
  const baselineCounts=countRows(baseline),slotsOf=r=>new Set(r.map(x=>x[2])),locksOf=r=>new Set(r.map(([,p,k])=>slotKey(p,k)));
  const baselineSlots=slotsOf(baseline),baseScore=score(m,baselineSlots),baseTiers=baseScore.closedByPriority.map(t=>t.count);
  const protectedTierCount=m.weights.filter(w=>w>4000).length;
  const baseCircleIds=new Set(baseScore.circleRecipients),circleLocks=new Set(baseline.filter(([,p])=>baseCircleIds.has(p)).map(([,p,k])=>slotKey(p,k)));
  // Preserve the existing cap-two behaviour; a previously legal third/fourth
  // card or an explicit manual limit may be retained, not newly granted here.
  const cap=Object.fromEntries(m.groups.map(g=>[g.id,own(targets,g.id)?caps[g.id]:Math.min(caps[g.id],Math.max(2,baselineCounts[g.id]??0))]));
  const prepared=(r)=>{const count=countRows(r);return m.lastRound?[]:m.groups.filter(g=>[5,6].includes(g.missing.length)&&(count[g.id]??0)>=g.missing.length-4).map(g=>g.id);};
  const basePrepared=prepared(baseline).length;
  const metrics=r=>{
   const s=score(m,slotsOf(r)),p=prepared(r),pSet=new Set(p),counts=countRows(r);
   const ownTiers=m.weights.map(w=>s.closures.filter(c=>c.priority===w&&pSet.has(c.memberId)).length);
   const fairness=Object.entries(counts).reduce((sum,[id,n])=>sum+(n?Math.min(waitStreak[id]??0,10):0),0);
   return {s,p,tiers:s.closedByPriority.map(t=>t.count),ownTiers,fairness};
  };
  const legalPlan=r=>{try{validateModel(m,r.map(([donorId,receiverId,k])=>({donorId,receiverId,deckId:m.slots.get(k).deck,card:m.slots.get(k).card})));return true;}catch{return false;}};
  const valid=r=>{const locked=locksOf(r),counts=countRows(r);return r.length>=baseline.length&&legalPlan(r)&&[...circleLocks].every(k=>locked.has(k))&&Object.keys(targets).every(p=>Math.min(targets[p],counts[p]??0)>=Math.min(targets[p],baselineCounts[p]??0));};
  let best=baseline,bestM=metrics(baseline);
  const strategyVector=x=>[x.s.circles,...x.tiers.slice(0,protectedTierCount),x.p.length,...x.tiers,...x.ownTiers,x.s.receivers,x.s.sends];
  const withinBudget=x=>{
   if(x.tiers.some((n,i)=>i<protectedTierCount&&n<baseTiers[i]))return false;
   // Count lost closures per tier, not net totals: a cheap gain must not hide
   // a more valuable loss. No additional preparation means no spending.
   const lost=x.tiers.reduce((sum,n,i)=>sum+Math.max(0,baseTiers[i]-n),0);
   return lost<=Math.max(0,x.p.length-basePrepared);
  };
  function consider(r,required,fairOnly=false){
   const selected=locksOf(r);if(![...required].every(k=>selected.has(k))||!valid(r))return;
   const x=metrics(r);
   if(!withinBudget(x))return;
   const difference=compareVector(strategyVector(x),strategyVector(bestM));
   // History may only break a strategic tie: same circles, reward tiers,
   // preparations, prepared players' closure tiers, breadth and sends.
   const better=fairOnly?difference===0&&x.fairness>bestM.fairness:
    difference>0||(difference===0&&compareVector(x.s.vector,bestM.s.vector)>0);
   if(better){best=r;bestM=x;}
  }
  const strategicLocks=()=>{
   const s=slotsOf(best),p=new Set(bestM.p),locks=new Set(circleLocks);
   for(const g of m.groups){
    if(p.has(g.id))for(const k of g.missing.filter(k=>s.has(k)).slice(0,g.missing.length-4))locks.add(slotKey(g.id,k));
    for(const d of g.decks)if(d.missing.length&&d.missing.every(k=>s.has(k)))for(const k of d.missing)locks.add(slotKey(g.id,k));
   }
   return locks;
  };
  const requestedFlow=(locks)=>matchStrategy({edges,caps:cap,targets,priorities:priority,locks,prefer:locksOf(best)});
  const combinations=g=>{
   const available=g.missing.filter(k=>m.slots.get(k).donors.length),need=g.missing.length-4,out=[];
   if(need===1)for(const k of available)out.push([k]);
   else for(let i=0;i<available.length;i++)for(let j=i+1;j<available.length;j++)out.push([available[i],available[j]]);
   const rank=ks=>m.weights.map(w=>g.decks.filter(d=>d.weight===w&&d.missing.every(k=>ks.includes(k))).length);
   return out.sort((a,b)=>compareVector(rank(b),rank(a))||cmp(a.join('|'),b.join('|')));
  };
  if(!m.lastRound){
   const candidates=m.groups.filter(g=>[5,6].includes(g.missing.length)&&g.missing.length-4<=cap[g.id])
    .sort((a,b)=>a.missing.length-b.missing.length||cmp(a.id,b.id));
   // Per-recipient bounded alternatives; two passes allow compatible circle
   // preparations to accumulate. Search is heuristic, not a global optimum.
   for(const keep of [true,false])for(const g of candidates){
    if(bestM.p.includes(g.id)&&keep)continue;
    for(const combo of combinations(g).slice(0,5)){
     const locks=keep?strategicLocks():new Set(circleLocks);
     // During the relaxed pass still protect other completed preparations.
     if(!keep){const s=slotsOf(best);for(const q of m.groups)if(q.id!==g.id&&bestM.p.includes(q.id))for(const k of q.missing.filter(x=>s.has(x)).slice(0,q.missing.length-4))locks.add(slotKey(q.id,k));}
     for(const k of combo)locks.add(slotKey(g.id,k));
     if(locks.size<=20)consider(requestedFlow(locks),locks);
    }
   }
  }
  for(const g of m.groups.filter(g=>(waitStreak[g.id]??0)>0&&cap[g.id]>0).sort((a,b)=>waitStreak[b.id]-waitStreak[a.id]||cmp(a.id,b.id))){
   if(countRows(best)[g.id])continue;
   const available=g.missing.filter(k=>m.slots.get(k).donors.length).sort((a,b)=>(priority.get(slotKey(g.id,b))??0)-(priority.get(slotKey(g.id,a))??0)||cmp(a,b));
   // Try preserving the exact strategic slots first. If that cannot help
   // this recipient, a relaxed reroute may exchange equivalent closures or
   // preparations, but consider() still demands an identical strategic vector.
   for(const keep of [true,false]){
    if(countRows(best)[g.id])break;
    for(const k of available.slice(0,4)){
     const locks=keep?strategicLocks():new Set(circleLocks);locks.add(slotKey(g.id,k));
     if(locks.size<=20)consider(requestedFlow(locks),locks,true);
    }
   }
  }
  return best;
 }
 function solve(input,{maxStates=2500,waitStreak={}}={}){
  if(input.strategy===undefined||(input.strategy==="max-profit"&&!Object.keys(input.requestedCounts??{}).length))return solveLegacy(input,{maxStates});
  const m=model(input),targets=exactTargets(input.requestedCounts??{},m.groups.map(g=>g.id),4);
  const old=solveLegacy(input,{maxStates}),edges=[],priority=new Map(),bundles=[],caps=Object.create(null);
  const triples=r=>r.map(x=>[x.donorId,x.receiverId,key(x.receiverId,x.deckId,x.card)]);
  const rows=r=>r.map(([donorId,,k])=>{const s=m.slots.get(k);return {donorId,receiverId:s.receiver,deckId:s.deck,card:s.card};});
  const add=(g,keys,value,circle=false)=>{if(keys.length&&keys.every(k=>m.slots.get(k).donors.length))bundles.push({p:g.id,keys:keys.map(k=>slotKey(g.id,k)),value,circle});};
  for(const g of m.groups){
   caps[g.id]=g.exception&&g.missing.length===4?g.explicit:g.limit;
   if(g.missing.length<=4)add(g,g.missing,0,true);
   for(const d of g.decks){if(d.weight===null)continue;add(g,d.missing,d.weight);
    const tier=Math.max(0,m.weights.indexOf(d.weight));for(const k of d.missing)priority.set(slotKey(g.id,k),Math.max(1,Math.min(99,80-tier*5+Math.round(15/Math.max(1,d.missing.length)))));
   }
  }
  bundles.sort((a,b)=>Number(b.circle)-Number(a.circle)||b.value-a.value||a.keys.length-b.keys.length||cmp(a.p,b.p));
  for(const s of m.slots.values())for(const d of s.donors)edges.push([d,s.receiver,s.key]);
  let baseEconomic=[];
  if(input.strategy==="balanced"){
   const receiveLimits=Object.fromEntries(m.groups.map(g=>[g.id,own(targets,g.id)?caps[g.id]:Math.min(2,caps[g.id])]));
   baseEconomic=[triples(solveLegacy({...input,receiveLimits},{maxStates}).rows)];
  }
  const plan=chooseStrategy({strategy:input.strategy,edges,caps,targets,priority,bundles,economic:[triples(old.rows)],baseEconomic,balancedOrdinal:true,rank:r=>score(m,new Set(r.map(x=>x[2]))).vector,valid:r=>{try{validateModel(m,rows(r));return true;}catch{return false;}}});
  const chosen=input.strategy==="balanced"?fairBalanced(m,plan,{edges,caps,targets,priority,waitStreak}):plan;
  const selected=rows(chosen),verified=validateModel(m,selected);
  return {rows:selected,score:verified,search:{states:old.search.states,maxStates,truncated:true,globalOptimalityProven:false,method:"strategy-matching",strategyApplied:input.strategy}};
 }
 return {solveEventV4:solve,validateEventV4:validate,compareEventScores:compare,prepareEventV4Validator:prepareValidator};
}
export const {solveEventV4,validateEventV4,compareEventScores,prepareEventV4Validator}=engineFactory();
