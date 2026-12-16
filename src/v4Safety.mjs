import {STRATEGIES,exactTargets} from './tradeStrategyCore.mjs';
import {engagementIndex} from './v4Engagement.mjs';
import {validCircle,rewardFields,unknownRewards} from './circleRewards.mjs';
const fail=m=>{throw Error(m)};
const ts=v=>typeof v==='number'?v:Date.parse(v);
const own=(o,k)=>Object.hasOwn(o,k);
const k=(p,t,c)=>`${p.id}_${t.id}_${c.nazwa}`;
const text=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const id=x=>text(x)||Number.isSafeInteger(x);
// Only the inputs relevant to normal seasonal trades. No unrelated backup fields.
export function snapshot(d){
 if(!d||!Array.isArray(d.talie)||d.talie.length!==15||!Array.isArray(d.czlonkowie)||d.czlonkowie.length<1||d.czlonkowie.length>20)fail('Nieprawidłowa kolekcja sezonowa.');
 const talie=d.talie.map(t=>{if(!id(t.id)||!text(t.nazwa)||!Number.isInteger(t.numer)||t.numer<1||t.numer>15||!Array.isArray(t.karty)||t.karty.length!==9)fail('Nieprawidłowa talia.');const cards=t.karty.map(c=>{if(!text(c.nazwa)||!['złota','diamentowa'].includes(c.typ))fail('Nieprawidłowa karta.');return {nazwa:c.nazwa,typ:c.typ};});if(new Set(cards.map(c=>c.nazwa)).size!==9)fail('Powtórzona karta.');const prizes={};for(const key of rewardFields(t)){const v=t[key];if(v==null||v==='')continue;if(!Number.isSafeInteger(v)||v<0||v>1000000)fail('Nieprawidłowa nagroda.');prizes[key]=v;}return {id:t.id,nazwa:t.nazwa,numer:t.numer,karty:cards,...prizes};}).sort((a,b)=>a.numer-b.numer);
 const czlonkowie=d.czlonkowie.map(p=>{const krag=p.krag??1;if(!id(p.id)||!text(p.nazwa)||!validCircle(krag))fail('Nieprawidłowy członek.');return {id:p.id,nazwa:p.nazwa,krag};});
 for(const a of [talie.map(t=>String(t.id)),talie.map(t=>t.nazwa),talie.map(t=>t.numer),czlonkowie.map(p=>String(p.id)),czlonkowie.map(p=>p.nazwa)])if(new Set(a).size!==a.length)fail('Powtórzony identyfikator lub nazwa.');
 if(!d.posiadane||!d.duplikaty||typeof d.posiadane!=='object'||typeof d.duplikaty!=='object'||Array.isArray(d.posiadane)||Array.isArray(d.duplikaty))fail('Brak map kart.');
 const posiadane={},duplikaty={},keys=new Set();for(const p of czlonkowie)for(const t of talie)for(const c of t.karty){const key=k(p,t,c);if(keys.has(key))fail('Niejednoznaczny klucz karty.');keys.add(key);if((own(d.posiadane,key)&&typeof d.posiadane[key]!=='boolean')||(own(d.duplikaty,key)&&typeof d.duplikaty[key]!=='boolean'))fail('Nieprawidłowy status karty.');if(own(d.posiadane,key)&&d.posiadane[key]===true)posiadane[key]=true;if(own(d.duplikaty,key)&&d.duplikaty[key]===true){if(!posiadane[key])fail('Duplikat bez posiadanej karty.');duplikaty[key]=true;}}
 return {talie,czlonkowie,posiadane,duplikaty};
}
// Do not infer opportunity history from the count of past gifts. Uncertain levels excluded.
export function signals(members,walki,seasonStart,now){
 const ids=members.map(p=>String(p.id)),neutral=Object.fromEntries(ids.map(p=>[p,.5]));const start=ts(seasonStart),end=ts(now);
 const result={engagement:neutral,coverage:0,observations:0};if(!Number.isFinite(start)||!Number.isFinite(end)||start>end||!Array.isArray(walki))return result;
 const names=new Map(members.map(p=>[p.nazwa,String(p.id)])),levels=Object.fromEntries(ids.map(p=>[p,[]])),wars=Object.fromEntries(ids.map(p=>[p,[]]));const groups=new Map();
 for(const w of walki){const at=ts(w.data);if(w.id==null||!Number.isFinite(at)||at<start||at>end||!Array.isArray(w.gracze))continue;const key=String(w.id);if(!groups.has(key))groups.set(key,[]);groups.get(key).push({w,at});}
 for(const list of groups.values()){if(list.length!==1)continue;const {w,at}=list[0],counts=new Map();for(const g of w.gracze)counts.set(g.nazwa,(counts.get(g.nazwa)||0)+1);for(const g of w.gracze){const p=names.get(g.nazwa);if(p===undefined||counts.get(g.nazwa)!==1)continue;const lvl=g.poziomAkt;if(g.poziomAktNiepewny!==true&&Number.isInteger(lvl)&&lvl>0)levels[p].push({at,level:lvl});if(g.bylNaWalce===true||g.bylNaWalce===false)wars[p].push({at,present:g.bylNaWalce});}}
 // Minimum two separated observations for attendance; unknown is neutral, not absence.
 for(const p of ids){const rows=wars[p];if(rows.length<2||Math.max(...rows.map(r=>r.at))-Math.min(...rows.map(r=>r.at))<86400000)wars[p]=[];}
 const index=engagementIndex({ids,seasonStart:start,now:end,levels,wars});const coverage=ids.reduce((sum,p)=>sum+(index.periods.season.coverage[p]+index.periods.recent.coverage[p])/2,0)/ids.length;
 return {engagement:index.values,coverage,observations:groups.size};
}
export function ordinaryPolicy(settings,members,kind){
 const ids=members.map(p=>String(p.id)),known=new Set(ids);
 if(!settings||!STRATEGIES.includes(settings.strategy))fail('Nieprawidłowa strategia.');
 const list=a=>{if(!Array.isArray(a)||new Set(a).size!==a.length||a.some(id=>!known.has(id)))fail('Nieprawidłowe filtry wymiany.');return a.slice();};
 const receiverIds=list(settings.receiverIds),donorIds=list(settings.donorIds),requestedCounts=exactTargets(settings.requestedCounts??{},ids);
 if(Object.entries(requestedCounts).some(([p,n])=>n>0&&!receiverIds.includes(p)))fail('Zablokowany odbiorca nie może mieć wymaganego przydziału.');
 return {kind,strategy:settings.strategy,receiverIds,donorIds,requestedCounts:{...requestedCounts},receiveLimits:{...requestedCounts}};
}
export function comparisonInput(data,kind,signal,settings){
 if(!['złote','diamentowe'].includes(kind))fail('V4 nie obsługuje eventu.');const s=snapshot(data),policy=settings?ordinaryPolicy(settings,s.czlonkowie,kind):null;
 const members=ids=>s.czlonkowie.filter(p=>ids.includes(String(p.id)));
 return {allDecks:s.talie,allMembers:s.czlonkowie,params:{...s,czlonkowie:policy?members(policy.receiverIds):s.czlonkowie,wszyscyCzlonkowie:policy?members(policy.donorIds):s.czlonkowie,typWymiany:kind,tryb:'priorytet',sprawiedliwe:false,maxKartNaOsobe:0,limitKartOsoby:policy?.receiveLimits??{},ignorujTrudne:false},engagement:signal?.engagement??{},streak:{},...(policy?{strategy:policy.strategy,requestedCounts:policy.requestedCounts,policy}:{})};
}
export const snapshotKey=d=>JSON.stringify(snapshot(d));
// Independent publication gate. No existing active round may be overwritten.
export function publicationPayload({data,expected,kind,rows,algorithm,policy,now=new Date().toISOString()}){
 if(data.aktywnaWymiana)fail('Aktywna rozpiska — najpierw zakończ ją w dotychczasowym module.');
 if(!['v1','v4'].includes(algorithm)||!['złote','diamentowe'].includes(kind))fail('Nieprawidłowy wybór rozpiski.');
 const s=snapshot(data);if(JSON.stringify(s)!==expected)fail('Dane kolekcji zmieniły się — przelicz rozpiski.');
 if(!Array.isArray(rows)||!rows.length||rows.length>20)fail('Pusta lub błędna rozpiska.');
 if(unknownRewards(s.talie,s.czlonkowie,s.posiadane).length)fail('Brak nagród K6+ — publikacja zablokowana do uzupełnienia.');
 const rules=policy?ordinaryPolicy(policy,s.czlonkowie,kind):null,counts=new Map();
 if(policy&&policy.kind!==kind)fail('Typ polityki wymiany zmienił się.');
 const names=new Map(s.czlonkowie.map(p=>[p.nazwa,p])),decks=new Map(s.talie.map(t=>[t.nazwa,t])),donors=new Set(),received=new Set();
 const wymiany=rows.map(w=>{const d=names.get(w.od),p=names.get(w.do),t=decks.get(w.talia),c=t?.karty.find(x=>x.nazwa===w.karta);if(!d||!p||!t||!c||d===p||donors.has(d.id)||c.typ!==(kind==='złote'?'złota':'diamentowa')||!s.duplikaty[k(d,t,c)]||s.posiadane[k(p,t,c)]||received.has(k(p,t,c)))fail('Nieprawidłowy przydział karty.');const id=String(p.id),n=(counts.get(id)??0)+1;if(rules&&(!rules.donorIds.includes(String(d.id))||!rules.receiverIds.includes(id)||n>(own(rules.receiveLimits,id)?rules.receiveLimits[id]:20)))fail('Naruszenie dyspozycji wymiany.');counts.set(id,n);donors.add(d.id);received.add(k(p,t,c));return {od:d.nazwa,do:p.nazwa,talia:t.nazwa,karta:c.nazwa};});
 return {wymiany,typWymiany:kind,data:now,potwierdzone:{},algorytm:algorithm,...(rules?{replacementPolicy:rules}:{})};
}
