// Offline adapter for ordinary collection. No Firebase access or writes.
import {prepare,evaluate,THRESHOLDS} from './evaluator.mjs';
import {normalizeRewardModel,REWARD_V2,MILESTONE_AMMO_V2} from './rewardProfile.mjs';
const check=(v,m)=>{if(!v)throw Error(m);};
const id=x=>String(x.id), key=(p,t,k)=>`${p}_${t.id}_${k.nazwa}`;
const amount=x=>{const n=Number(x);check(Number.isFinite(n)&&n>=0,'invalid reward');return n;};
const count=x=>{const n=Number(x);check(Number.isInteger(n)&&n>=0,'invalid limit');return n;};
export function adapt({allDecks,allMembers,params,engagement={},streak={},thresholds=THRESHOLDS,rewardModel}){
 const profile=normalizeRewardModel(rewardModel);
 if(profile===REWARD_V2)thresholds=MILESTONE_AMMO_V2;
 const {talie,czlonkowie,wszyscyCzlonkowie=czlonkowie,posiadane={},duplikaty={},typWymiany,tryb,maxKartNaOsobe=0,limitKartOsoby={}}=params;
 check(['priorytet','wylacz110'].includes(tryb),'unsupported mode');check(['diamentowe','złote'].includes(typWymiany),'unsupported trade type');
 check(allDecks?.length===15&&allDecks.every(t=>t.karty?.length===9),'incomplete collection schema');
 check(new Set(allDecks.map(id)).size===15,'duplicate deck ID');check(allMembers?.length>0&&allMembers.length<=20,'invalid roster');
 const roster=new Map(allMembers.map(p=>[id(p),p]));check(roster.size===allMembers.length,'duplicate member ID');
 const names=new Map(allMembers.map(p=>[p.nazwa,id(p)]));check(names.size===roster.size&&allMembers.every(p=>typeof p.nazwa==='string'&&p.nazwa.trim()),'ambiguous member names');
 const active=new Set(talie.map(id)),receivers=new Set(czlonkowie.map(id)),donors=new Set(wszyscyCzlonkowie.map(id));check([...receivers,...donors].every(p=>roster.has(p)),'unknown member');check([...active].every(t=>allDecks.some(d=>id(d)===t)),'unknown deck');
 const cards=new Map(),lookup=new Map(),storageKeys=new Set(),cardTypes={},exclude_decks=[],missing=Object.create(null),dup=Object.create(null),limits=Object.create(null),rewardsByPlayer=Object.create(null);
 const sorted=[...allDecks].sort((a,b)=>Number(a.numer)-Number(b.numer)||id(a).localeCompare(id(b)));
 sorted.forEach((t,i)=>{check(new Set(t.karty.map(k=>k.nazwa)).size===9,'duplicate card name');if(!active.has(id(t)))exclude_decks.push(i+1);[...t.karty].sort((a,b)=>a.nazwa.localeCompare(b.nazwa,'pl')).forEach((k,j)=>{check(['diamentowa','złota'].includes(k.typ),'unknown card type');const code=`${i+1}:${j+1}`;cards.set(code,{t,k});cardTypes[code]=k.typ==='diamentowa'?'D':'G';const nameKey=JSON.stringify([t.nazwa,k.nazwa]);check(!lookup.has(nameKey),'ambiguous legacy card name');lookup.set(nameKey,code);});});
 for(const [p,o] of roster){missing[p]=[];dup[p]=[];limits[p]=Object.hasOwn(limitKartOsoby,p)?count(limitKartOsoby[p]):count(maxKartNaOsobe)||20;rewardsByPlayer[p]={};const run=Number(o.krag??1);check(Number.isSafeInteger(run)&&run>=1&&run<=1000,'invalid circle');sorted.forEach((t,i)=>{let r=t.nagroda_amunicja??0;if(run>5){const v=t[`nagroda_amunicja_k${run}`];r=Number.isSafeInteger(v)&&v>=0&&v<=1000000?v:0;}else for(let n=2;n<=run;n++){const v=t[`nagroda_amunicja_k${n}`];if(v!==undefined&&v!==null&&v!=='')r=v;}rewardsByPlayer[p][i+1]=amount(r);});for(const [code,{t,k}] of cards){const x=key(p,t,k);check(!storageKeys.has(x),'ambiguous storage key');storageKeys.add(x);if(!posiadane[x])missing[p].push(code);if(duplikaty[x]&&posiadane[x])dup[p].push(code);}}
 for(const [p,v] of Object.entries(engagement))check(roster.has(p)&&Number.isFinite(v)&&v>=0&&v<=1,'invalid engagement');for(const [p,v] of Object.entries(streak))check(roster.has(p)&&Number.isInteger(v)&&v>=0,'invalid streak');
 check(Object.keys(thresholds).every(k=>Number.isInteger(Number(k))&&Number(k)>0&&Number(k)<=135),'invalid threshold');
 const c={...(rewardModel===undefined?{}:{rewardModel:profile}),kind:typWymiany==='diamentowe'?'D':'G',missing,dup,cardTypes,rewardsByPlayer,thresholds:Object.fromEntries(Object.entries(thresholds).map(([k,v])=>[k,amount(v)])),limits,exclude_decks,exclude_donors:[...roster.keys()].filter(p=>!donors.has(p)),exclude_receivers:[...roster.keys()].filter(p=>!receivers.has(p)),engagement,streak};
 const s=prepare(c);
 function fromLegacy(rows){const plan=rows.map(w=>[names.get(w.od),names.get(w.do),lookup.get(JSON.stringify([w.talia,w.karta]))]);const m=evaluate(s,plan);check(m.valid,'invalid legacy plan: '+m.errors?.join(','));return plan;}
 function toPreview(plan){check(evaluate(s,plan).valid,'invalid preview plan');return plan.map(([d,p,code])=>({od:roster.get(d).nazwa,do:roster.get(p).nazwa,talia:cards.get(code).t.nazwa,karta:cards.get(code).k.nazwa,odId:d,doId:p,taliaId:id(cards.get(code).t)}));}
 return {c,s,fromLegacy,toPreview};
}
