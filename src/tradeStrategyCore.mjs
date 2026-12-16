// FAMILY V4.2 — deterministic, bounded by one send per donor.
// A receiver/card pair is a single slot. Residual paths can reroute donors;
// no irreversible "first player gets first donor" reservation.
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
export const STRATEGIES=['max-profit','balanced','fair-play'];
export const slotKey=(p,k)=>JSON.stringify([p,k]);
export const countRows=rows=>{const counts=Object.create(null);for(const [,p] of rows)counts[p]=(counts[p]??0)+1;return counts;};
export const compareVector=(a,b)=>{for(let i=0;i<Math.max(a.length,b.length);i++){const delta=(a[i]??0)-(b[i]??0);if(delta)return Math.sign(delta);}return 0;};
export function exactTargets(raw,ids,limit=20){
 if(raw==null||typeof raw!=='object'||Array.isArray(raw))throw Error('Nieprawidłowa wymagana liczba kart.');
 const targets=Object.create(null),known=new Set(ids);
 for(const [id,n] of Object.entries(raw)){if(!known.has(id)||!Number.isSafeInteger(n)||n<0||n>limit)throw Error('Nieprawidłowa wymagana liczba kart.');targets[id]=n;}
 return targets;
}
export function targetReport(targets,rows){
 const counts=countRows(rows);
 return Object.entries(targets).map(([id,requested])=>({id,requested,assigned:counts[id]??0,missing:Math.max(0,requested-(counts[id]??0))}));
}
export const fulfilled=(targets,rows)=>targetReport(targets,rows).reduce((n,r)=>n+Math.min(r.requested,r.assigned),0);
const breadth=rows=>new Set(rows.map(r=>r[1])).size;
const slotsOf=rows=>new Set(rows.map(([,p,k])=>slotKey(p,k)));
const includes=(set,items)=>[...items].every(k=>set.has(k));

// Exact integral min-cost matching for the supplied graph and upper capacities.
// Objective hierarchy: locks, requested cards, required recipients, breadth,
// number of sends, and small deterministic slot preference. Integer scales
// dominate every lower objective for <=20 sends.
export function matchStrategy({edges,caps,targets={},locks=new Set(),required=new Set(),prefer=new Set(),priorities=new Map(),spread=true}){
 const g=[],node=()=>{g.push([]);return g.length-1;},source=node(),sink=node(),ds=new Map(),ps=new Map(),slots=new Map(),arcs=[];
 function arc(u,v,cap,cost){const a={v,cap,cost,rev:g[v].length},b={v:u,cap:0,cost:-cost,rev:g[u].length};g[u].push(a);g[v].push(b);return a;}
 for(const [d,p,k] of edges){
  const cap=caps[p]??0;if(!cap)continue;
  if(!ds.has(d)){ds.set(d,node());arc(source,ds.get(d),1,0);}
  if(!ps.has(p)){ps.set(p,node());for(let n=0;n<cap;n++){
   const benefit=1000+(own(targets,p)?1000000000:0)+(n===0&&required.has(p)?10000000:0)+(n===0&&spread?100000:0);
   arc(ps.get(p),sink,1,-benefit);
  }}
  const key=slotKey(p,k);
  if(!slots.has(key)){slots.set(key,node());const benefit=(locks.has(key)?1000000000000:0)+(prefer.has(key)?100:0)+Math.max(0,Math.min(99,Math.round(priorities.get(key)??0)));
   arc(slots.get(key),ps.get(p),1,-benefit);}
  arcs.push([[d,p,k],arc(ds.get(d),slots.get(key),1,0)]);
 }
 // Successive shortest augmenting paths. No negative cycles arise from
 // augmenting along a shortest path from an optimal integral flow.
 for(let flow=0;flow<20;flow++){
  const dist=new Float64Array(g.length).fill(Infinity),prev=new Int32Array(g.length).fill(-1),ei=new Int32Array(g.length),queued=new Uint8Array(g.length);
  const q=[source];dist[source]=0;queued[source]=1;
  for(let i=0;i<q.length;i++){const u=q[i];queued[u]=0;for(let j=0;j<g[u].length;j++){const e=g[u][j];if(e.cap&&dist[u]+e.cost<dist[e.v]){dist[e.v]=dist[u]+e.cost;prev[e.v]=u;ei[e.v]=j;if(!queued[e.v]){queued[e.v]=1;q.push(e.v);}}}}
  if(!Number.isFinite(dist[sink])||dist[sink]>=0)break;
  for(let v=sink;v!==source;v=prev[v]){const e=g[prev[v]][ei[v]];e.cap--;g[v][e.rev].cap++;}
 }
 return arcs.filter(([,a])=>a.cap===0).map(([r])=>r);
}

// Score callbacks are the real collection-specific economic/ordinal metrics.
// A feasible manual quota is never traded off against economy or fairness.
export function chooseStrategy({strategy,edges,caps,targets={},priority=new Map(),bundles=[],economic=[],baseEconomic=[],rank,valid=()=>true}){
 if(!STRATEGIES.includes(strategy))throw Error('Nieprawidłowa strategia.');
 const legal=rows=>valid(rows)&&Object.entries(countRows(rows)).every(([p,n])=>n<=(caps[p]??0));
 const flow=(extra={})=>matchStrategy({edges,caps,targets,priorities:priority,...extra});
 const targetSeed=flow(),goal=fulfilled(targets,targetSeed);
 if(!legal(targetSeed))throw Error('Nieprawidłowy przydział dopasowania.');
 const eligible=r=>legal(r)&&fulfilled(targets,r)===goal;
 const compare=(a,b,spread)=>compareVector([...(spread?[breadth(a)]:[]),...rank(a),a.length,breadth(a)],[...(spread?[breadth(b)]:[]),...rank(b),b.length,breadth(b)]);
 const bestOf=(list,spread,predicate=()=>true)=>list.filter(r=>eligible(r)&&predicate(r)).reduce((best,r)=>!best||compare(r,best,spread)>0?r:best,null);
 const uniqueBundles=bundles.filter(b=>b.keys.length>0&&b.keys.length<=20);
 // Try high-priority bundles as a bounded secondary optimization, including
 // when the unconstrained economic plan did not fulfill the manual quota.
 const propose=(base,capMap,protectedSlots=new Set(),required=new Set(),filter=()=>true)=>{
  const candidates=[base];const preferred=slotsOf(base);
  for(const b of uniqueBundles.filter(filter).slice(0,12)){
   const locks=new Set([...protectedSlots,...b.keys]);
   const next=flow({caps:capMap,locks,required,prefer:preferred});
   if(includes(slotsOf(next),locks)&&includes(new Set(next.map(r=>r[1])),required))candidates.push(next);
  }
  return candidates;
 };
 if(strategy!=='balanced'){
  const spread=strategy==='fair-play';
  const seed=bestOf([targetSeed,...economic],spread)??targetSeed;
  const more=propose(seed,caps);
  return bestOf([...more,...economic,targetSeed],spread)??targetSeed;
 }
 const baseCaps=Object.fromEntries(Object.entries(caps).map(([p,n])=>[p,own(targets,p)?n:Math.min(2,n)]));
 // Reserve verified complete-circle bundles (not merely third-card deck closures).
 // Never sacrifice attainable explicit targets; a manually limited player cannot
 // use this exception. Existing economic candidates guide circle ordering.
 const circleLocks=new Set();
 const circleCandidates=uniqueBundles.filter(b=>b.circle&&!own(targets,b.p)&&b.keys.length>2&&b.keys.length<=(caps[b.p]??0));
 for(const b of circleCandidates.slice(0,20)){
  const trialCaps={...baseCaps,[b.p]:b.keys.length},locks=new Set([...circleLocks,...b.keys]);
  const trial=flow({caps:trialCaps,locks});
  if(eligible(trial)&&includes(slotsOf(trial),locks)){baseCaps[b.p]=trialCaps[b.p];for(const k of b.keys)circleLocks.add(k);}
 }
 const fitsBase=r=>Object.entries(countRows(r)).every(([p,n])=>n<=(baseCaps[p]??0))&&includes(slotsOf(r),circleLocks);
 const baseFlow=flow({caps:baseCaps,locks:circleLocks});
 const initial=bestOf([baseFlow,...baseEconomic,...economic],false,fitsBase);
 if(!initial)throw Error('Nie udało się zachować ręcznych przydziałów.');
 const base=bestOf(propose(initial,baseCaps,circleLocks,new Set(),b=>b.keys.length<=2||b.circle),false,fitsBase)??initial;
 const required=new Set(base.map(r=>r[1])),baseSlots=slotsOf(base),locks=new Set(circleLocks);
 // Protect efficient closures and whole circles, not the original donor identity.
 for(const b of uniqueBundles)if((b.circle||b.keys.length<=2)&&includes(baseSlots,b.keys))for(const k of b.keys)locks.add(k);
 const preserves=r=>includes(slotsOf(r),locks)&&includes(new Set(r.map(x=>x[1])),required);
 const extension=flow({locks,required,prefer:baseSlots});
 const candidates=[base,extension,...economic,...propose(extension,caps,locks,required)];
 // Breadth before an automatic third or further card, conditional on protected
 // manual targets, whole circles and efficient closures. No loss of an existing recipient.
 return bestOf(candidates,true,preserves)??base;
}
