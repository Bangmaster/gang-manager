// Exact maximum number of feasible sends, NOT an optimizer for strategic rewards.
// Network: source -> donor -> recipient/card -> recipient -> sink.
export function maxSends(s){
 const g=[];const node=()=>{g.push([]);return g.length-1};const source=node(),sink=node();
 const ds=new Map(), slots=new Map(), ps=new Map(), choices=[];
 function arc(u,v,cap){const f={v,cap,rev:g[v].length},r={v:u,cap:0,rev:g[u].length};g[u].push(f);g[v].push(r);return f;}
 for(const [d,p,c] of s.edges){
  if(!ds.has(d)){ds.set(d,node());arc(source,ds.get(d),1);}
  if(!ps.has(p)){ps.set(p,node());arc(ps.get(p),sink,Math.min(s.limit(p),s.players.length));}
  const key=JSON.stringify([p,c]);if(!slots.has(key)){slots.set(key,node());arc(slots.get(key),ps.get(p),1);}
  choices.push([[d,p,c],arc(ds.get(d),slots.get(key),1)]);
 }
 let flow=0;
 for(;;){
  const lvl=new Int32Array(g.length).fill(-1),q=[source];lvl[source]=0;
  for(let i=0;i<q.length;i++){const u=q[i];for(const e of g[u])if(e.cap>0&&lvl[e.v]<0){lvl[e.v]=lvl[u]+1;q.push(e.v);}}
  if(lvl[sink]<0)break;
  const next=new Int32Array(g.length);
  function dfs(u,f){if(u===sink)return f;for(;next[u]<g[u].length;next[u]++){const e=g[u][next[u]];if(e.cap<=0||lvl[e.v]!==lvl[u]+1)continue;const z=dfs(e.v,Math.min(f,e.cap));if(z){e.cap-=z;g[e.v][e.rev].cap+=z;return z;}}return 0;}
  for(let z;(z=dfs(source,Infinity));)flow+=z;
 }
 const plan=choices.filter(([,a])=>a.cap===0).map(([e])=>e);
 if(plan.length!==flow)throw Error('flow extraction mismatch');return {flow,plan};
}
