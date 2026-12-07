// Offline LAB 0.4: independent evaluator for synthetic LAB 0.3 schema only.
import {isRewardV2,MILESTONE_AMMO_V2,crosses} from './rewardProfile.mjs';
export const THRESHOLDS = Object.freeze({20:100,40:250,60:500,80:1000,100:2500,110:3500,120:5000,135:2000});
const cards=Array.from({length:135},(_,i)=>`${Math.floor(i/9)+1}:${i%9+1}`);
const cardSet=new Set(cards), deck=c=>Number(c.split(':')[0]);
export const cardType=(c,k)=>c.cardTypes?.[k]??(Number(k.split(':')[1])<=2?'D':'G');
export const reward=(c,p,t)=>c.rewardsByPlayer?.[p]?.[t]??c.rewards?.[t]??1000;
export const thresholds=c=>isRewardV2(c.rewardModel)?MILESTONE_AMMO_V2:c.thresholds??THRESHOLDS;

export function prepare(c){
 const players=Object.keys(c.missing).sort(), missing=new Map(), dup=new Map();
 for(const p of players){missing.set(p,new Set(c.missing[p]));dup.set(p,new Set(c.dup[p]??[]));}
 const xd=new Set(c.exclude_donors??[]),xr=new Set(c.exclude_receivers??[]),xt=new Set(c.exclude_decks??[]);
 const limit=p=>c.limits?.[p]??(c.max_receive||20);
 const edges=[], eligible=new Set(), donors=new Set(), legal=new Set();
 for(const d of players){if(xd.has(d))continue;for(const k of [...dup.get(d)].sort()){
  if(!cardSet.has(k)||missing.get(d).has(k)||cardType(c,k)!==c.kind||xt.has(deck(k)))continue;
  for(const p of players)if(p!==d&&!xr.has(p)&&limit(p)>0&&missing.get(p).has(k)){
   const e=[d,p,k];edges.push(e);legal.add(JSON.stringify(e));eligible.add(p);donors.add(d);
  }
 }}
 return {c,players,missing,limit,edges,eligible,donors,legal};
}
export function evaluate(s,plan){
 const {c,players,missing,limit,legal,donors}=s,v2=isRewardV2(c.rewardModel);
 const used=new Set(), received=new Map(), errors=new Set();
 for(const e of plan){
  if(!Array.isArray(e)||e.length!==3||!legal.has(JSON.stringify(e))){errors.add('illegal_edge');continue;}
  const [d,p,k]=e;if(used.has(d))errors.add('donor_capacity');used.add(d);
  if(!received.has(p))received.set(p,new Set());const r=received.get(p);if(r.has(k))errors.add('duplicate_receive');r.add(k);
 }
 for(const [p,r] of received)if(r.size>limit(p))errors.add('receiver_limit');
 if(errors.size)return {valid:false,errors:[...errors]};
 const m={valid:true,circles:0,priority_circles:0,prepared:0,diamonds:0,decks:0,ammo_decks:0,ammo_thresholds:0,threshold80:0,threshold60:0,receivers:received.size,sends:plan.length,long_wait:0,concentration:0,unused_donors:[...donors].filter(d=>!used.has(d)).length,received:{}};
 if(v2)Object.assign(m,{diamond_rewards:0,prepared_decks:0,engagement_credit:0});
 for(const p of players){
  const b=missing.get(p),r=received.get(p)??new Set(),a=[...b].filter(k=>!r.has(k));m.received[p]=r.size;
  if(b.size&&!a.length){m.circles++;if(b.size<=4)m.priority_circles++;}
  if(b.size>0&&b.size<=4&&[...b].some(k=>cardType(c,k)===c.kind)&&a.length&&!a.some(k=>cardType(c,k)===c.kind))m.prepared++;
  if([...b].some(k=>cardType(c,k)==='D')&&!a.some(k=>cardType(c,k)==='D'))m.diamonds++;
  const bd=new Set([...b].map(deck)),ad=new Set(a.map(deck));
  for(const t of bd)if(!ad.has(t)){m.decks++;m.ammo_decks+=reward(c,p,t);}
  for(const [k,v] of Object.entries(thresholds(c)))if(135-b.size<Number(k)&&Number(k)<=135-a.length){m.ammo_thresholds+=v;if(k==='60'||k==='80')m[`threshold${k}`]++;}
  if(v2){
   m.diamond_rewards+=Number(crosses(135-b.size,135-a.length,80))+Number(crosses(135-b.size,135-a.length,135));
   for(const t of bd){const old=[...b].filter(k=>deck(k)===t),left=a.filter(k=>deck(k)===t);if(left.length&&old.some(k=>cardType(c,k)===c.kind)&&!left.some(k=>cardType(c,k)===c.kind))m.prepared_decks++;}
   if(r.size)m.engagement_credit+=Math.round(10000*(c.engagement?.[p]??.5));
  }
  if(r.size&&(c.streak?.[p]??0)>=3)m.long_wait++;
  m.concentration+=r.size*(r.size-1)/2;
 }
 m.ammo=m.ammo_decks+m.ammo_thresholds;m.ammo_per_send=plan.length?Math.round(m.ammo/plan.length*100)/100:0;
 return m;
}
