import {seasonReward as prize} from './circleRewards.mjs';
import {isRewardV2,diamondMilestone} from '../public/v4/rewardProfile.mjs';
// Read-only analysis on the same validated snapshot; no changes to V1/V4 engines.
const thresholds=[20,40,60,80,100,110,120,135];
const rewards=[100,250,500,1000,2500,3500,5000,2000];
const key=(p,t,k)=>p.id+'_'+t.id+'_'+k.nazwa;
const cardKey=(t,k)=>JSON.stringify([t.nazwa,k.nazwa]);
const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
export function analyze(input,rows,{rewardModel}={}){
 const v2=isRewardV2(rewardModel);
 const {allMembers:members,allDecks:decks,params:{posiadane,duplikaty,typWymiany}}=input;
 const type=typWymiany==='złote'?'złota':'diamentowa';
 assert(['złote','diamentowe'].includes(typWymiany)&&Array.isArray(rows),'Nieprawidłowa analiza');
 const names=new Map(members.map(p=>[p.nazwa,p])),catalog=new Map(),used=new Set(),received=new Map(members.map(p=>[p.id,new Map()]));
 for(const t of decks)for(const k of t.karty)catalog.set(cardKey(t,k),{t,k});
 for(const w of rows){
  const d=names.get(w.od),p=names.get(w.do),c=catalog.get(JSON.stringify([w.talia,w.karta]));
  assert(d&&p&&c&&d!==p&&!used.has(d.id)&&c.k.typ===type&&posiadane[key(d,c.t,c.k)]===true&&duplikaty[key(d,c.t,c.k)]===true&&!posiadane[key(p,c.t,c.k)]&&!received.get(p.id).has(cardKey(c.t,c.k)),'Nieprawidłowy przydział');
  used.add(d.id);received.get(p.id).set(cardKey(c.t,c.k),w.od);
 }
 const players=members.map(p=>{
  const got=received.get(p.id),missing=[],closedDecks=[];
  for(const t of decks){const b=t.karty.filter(k=>!posiadane[key(p,t,k)]);
   for(const k of b){const d=members.filter(q=>q!==p&&k.typ===type&&posiadane[key(q,t,k)]===true&&duplikaty[key(q,t,k)]===true).map(q=>q.nazwa);missing.push({talia:t.nazwa,karta:k.nazwa,typ:k.typ,donors:d,assigned:got.get(cardKey(t,k))??null});}
   if(b.length&&b.every(k=>got.has(cardKey(t,k))))closedDecks.push({talia:t.nazwa,ammo:prize(t,p.krag??1)});
  }
  const after=missing.filter(k=>!k.assigned),beforeCount=135-missing.length,afterCount=135-after.length;
  const crossed=thresholds.flatMap((n,i)=>beforeCount<n&&n<=afterCount?[v2?{n,ammo:0,diamond:diamondMilestone(n)}:{n,ammo:rewards[i]}]:[]);
  return {id:String(p.id),name:p.nazwa,run:p.krag??1,before:missing.length,after:after.length,missing,cards:missing.filter(k=>k.assigned),closedDecks,crossed,ammo:closedDecks.reduce((s,t)=>s+t.ammo,0)+crossed.reduce((s,t)=>s+t.ammo,0),circle:missing.length>0&&after.length===0,prepared:missing.length>0&&missing.length<=4&&missing.some(k=>k.typ===type)&&after.length>0&&!after.some(k=>k.typ===type),diamonds:missing.some(k=>k.typ==='diamentowa')&&!after.some(k=>k.typ==='diamentowa')};
 });
 const sum=fn=>players.reduce((s,p)=>s+fn(p),0),ammo_decks=sum(p=>p.closedDecks.reduce((s,t)=>s+t.ammo,0)),ammo_thresholds=sum(p=>p.crossed.reduce((s,t)=>s+t.ammo,0));
 return {players,metrics:{...(v2?{diamond_rewards:sum(p=>p.crossed.filter(t=>t.diamond).length),prepared_decks:sum(p=>decks.filter(t=>{const before=p.missing.filter(k=>k.talia===t.nazwa),after=before.filter(k=>!k.assigned);return after.length&&before.some(k=>k.typ===type)&&!after.some(k=>k.typ===type);}).length)}:{}),ammo:ammo_decks+ammo_thresholds,ammo_decks,ammo_thresholds,circles:sum(p=>+p.circle),priority_circles:sum(p=>+(p.circle&&p.before<=4)),prepared:sum(p=>+p.prepared),diamonds:sum(p=>+p.diamonds),decks:sum(p=>p.closedDecks.length),threshold80:sum(p=>+p.crossed.some(t=>t.n===80)),threshold60:sum(p=>+p.crossed.some(t=>t.n===60)),sends:rows.length,receivers:sum(p=>+(p.cards.length>0)),unused_donors:new Set(players.flatMap(p=>p.missing.flatMap(k=>k.donors))).size-used.size}};
}
export function autoTargets(input){const a=analyze(input,[]),type=input.params.typWymiany==='złote'?'złota':'diamentowa';return Object.fromEntries(a.players.filter(p=>p.before>=1&&p.before<=4).map(p=>[p.id,p.missing.filter(k=>k.typ===type).length]).filter(([,n])=>n>0));}
export const metricLabels=[['priority_circles','Kręgi priorytetowe'],['circles','Kręgi'],['prepared','Przygotowane kręgi'],['diamonds','Komplety diamentowe'],['ammo','AMMO'],['threshold80','Progi 80'],['threshold60','Progi 60'],['decks','Talie'],['receivers','Odbiorcy'],['sends','Wysyłki']];
export function verdict(base,v4){
 const differences=metricLabels.map(([k,label])=>({k,label,delta:v4[k]-base[k]})).filter(x=>x.delta!==0);
 const plus=differences.filter(x=>x.delta>0),minus=differences.filter(x=>x.delta<0);
 // No arbitrary score or claim of long-term superiority: explain every trade-off.
 let title='Wyniki porównywalne',tone='neutral',explanation='Te same główne metryki. Sprawdź indywidualne przydziały.';
 if(plus.length&&!minus.length){title='V4 korzystniejszy';tone='up';explanation='V4 poprawia co najmniej jedną metrykę bez pogorszenia pozostałych.';}
 else if(minus.length&&!plus.length){title='V1 korzystniejszy';tone='down';explanation='V1 poprawia co najmniej jedną metrykę bez pogorszenia pozostałych.';}
 else if(plus.length&&minus.length){
  title='Kompromis strategiczny';tone='neutral';explanation='Oba plany mają zalety i koszty — nie ma jednoznacznego zwycięzcy.';
  if(v4.priority_circles>base.priority_circles){explanation='V4 zamyka więcej priorytetowych kręgów. To nasz nadrzędny cel; oceń pozostałe koszty przed wyborem.';if(v4.ammo>=base.ammo){title='Strategiczna przewaga V4';tone='up';}}
  else if(v4.priority_circles<base.priority_circles){explanation='V1 zamyka więcej priorytetowych kręgów. Sprawdź tę przewagę przed wyborem.';if(v4.ammo<=base.ammo){title='Strategiczna przewaga V1';tone='down';}}
 }
 return {title,tone,explanation,plus,minus};
}
