import {planEventImport,selectEventImport,eventImportBlocked} from '../src/smartImportEvent.mjs';
const AGE=30*60*1000;
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const str=v=>typeof v==='string'&&v.trim().length>0;
const id=v=>str(v)||Number.isSafeInteger(v);
const run=v=>Number.isSafeInteger(v)&&v>=1&&v<=999;
const time=v=>typeof v==='string'&&/(?:Z|[+-]\d\d:\d\d)$/.test(v)?Date.parse(v):NaN;
const need=(v,m)=>{if(!v)throw Error(m)};
const flags=v=>obj(v)&&Object.values(v).every(x=>x===true);
const sorted=v=>[...v].sort((a,b)=>a<b?-1:a>b?1:0);
const canonical=v=>Array.isArray(v)?v.map(canonical):obj(v)?Object.fromEntries(sorted(Object.keys(v)).map(k=>[k,canonical(v[k])])):v;
const equal=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const mapDeck=t=>({id:t.id,numer:t.numer,nazwa:t.nazwa,karty:t.karty.map(c=>({nazwa:c.nazwa,typ:c.typ}))});
export function readBackup(b,now=Date.now()){
 need(obj(b)&&b.wersja==='2.0'&&obj(b.main)&&obj(b.event),'Wymagany świeży pełny backup JSON 2.0 z sekcjami main i event.');
 const stamp=time(b.data);need(Number.isFinite(stamp)&&stamp<=now&&now-stamp<=AGE,'Backup jest przeterminowany lub ma nieprawidłowy czas (maks. 30 min).');
 const m=b.main,e=b.event;
 need(Array.isArray(m.czlonkowie)&&m.czlonkowie.length>=1&&m.czlonkowie.length<=20,'Nieprawidłowy skład gangu.');
 need(!eventImportBlocked(m.aktywnaWymiana),'Aktywna wymiana EVENT — test przerwany.');
 const members=m.czlonkowie.map(p=>{
  need(obj(p)&&id(p.id)&&str(p.nazwa)&&(!own(p,'kragEvent')||run(p.kragEvent)),'Nieprawidłowy gracz/krąg eventowy.');
  return {id:p.id,nazwa:p.nazwa,krag:p.krag||1,kragEvent:p.kragEvent??1};
 });
 need(new Set(members.map(p=>String(p.id))).size===members.length&&new Set(members.map(p=>p.nazwa.toLowerCase())).size===members.length,'Powtórzony gracz/nick.');
 need(members.filter(p=>/^Osoba \d+$/.test(p.nazwa)).length<=members.length/2,'Podejrzany domyślny skład.');
 need(Array.isArray(e.talieEvent)&&e.talieEvent.length===7,'Wymagane 7 talii EVENT.');
 for(const d of e.talieEvent)need(obj(d)&&id(d.id)&&Number.isSafeInteger(d.numer)&&str(d.nazwa)&&Array.isArray(d.karty)&&d.karty.length===9&&d.karty.every(c=>obj(c)&&str(c.nazwa)&&c.typ==='diamentowa')&&new Set(d.karty.map(c=>c.nazwa)).size===9,'Niepełna lub nieprawidłowa talia EVENT.');
 need(new Set(e.talieEvent.map(d=>String(d.id))).size===7&&sorted(e.talieEvent.map(d=>d.numer)).every((n,i)=>n===i+1),'Powtórzone lub błędnie ponumerowane talie.');
 need(flags(e.posiadaneEvent)&&flags(e.duplikatyEvent),'Brak poprawnych map EVENT.');
 need(!own(e,'eventEpoch')||str(e.eventEpoch),'Nieprawidłowa jawna epoka eventu.');
 const epoch=own(e,'eventEpoch')?e.eventEpoch:'legacy';
 need(Array.isArray(m.talie)&&obj(m.posiadane)&&obj(m.duplikaty),'Niepełna sekcja główna.');
 const keys=new Set();
 for(const p of members)for(const d of e.talieEvent)for(const c of d.karty){
  const k=p.id+'_'+d.id+'_'+c.nazwa;need(!keys.has(k),'Kolizja klucza karty.');keys.add(k);
  need(e.duplikatyEvent[k]!==true||e.posiadaneEvent[k]===true,'Niespójny duplikat EVENT.');
 }
 const catalog={wersja:1,data:b.data,czlonkowie:members,talie:m.talie.map(t=>mapDeck({...t,karty:t.karty||[]})),talieEvent:e.talieEvent.map(mapDeck),posiadane:structuredClone(m.posiadane),duplikaty:structuredClone(m.duplikaty),posiadaneEvent:structuredClone(e.posiadaneEvent),duplikatyEvent:structuredClone(e.duplikatyEvent),eventEpoch:epoch,eventImportVersion:1};
 return {catalog,main:{czlonkowie:members,aktywnaWymiana:null},event:{talieEvent:catalog.talieEvent,posiadaneEvent:catalog.posiadaneEvent,duplikatyEvent:catalog.duplikatyEvent,eventEpoch:epoch},stamp};
}
// Compare only the event projection used by the real import validator; order of cards is significant.
function projection(c){
 need(obj(c)&&c.eventImportVersion===1&&str(c.eventEpoch)&&Array.isArray(c.czlonkowie)&&Array.isArray(c.talieEvent)&&flags(c.posiadaneEvent)&&flags(c.duplikatyEvent),'Niepełny katalog raportu.');
 const people=c.czlonkowie.map(p=>({id:String(p.id),nazwa:p.nazwa,kragEvent:p.kragEvent})).sort((a,b)=>a.id.localeCompare(b.id));
 const decks=c.talieEvent.map(d=>({...mapDeck(d),id:String(d.id)})).sort((a,b)=>a.numer-b.numer);
 const keys=people.flatMap(p=>decks.flatMap(d=>d.karty.map(k=>p.id+'_'+d.id+'_'+k.nazwa)));
 return {eventEpoch:c.eventEpoch,people,decks,owned:keys.filter(k=>c.posiadaneEvent[k]===true),dup:keys.filter(k=>c.duplikatyEvent[k]===true)};
}
export function validateLive(first,after,scan,now=Date.now()){
 need(first&&after&&obj(scan),'Wczytaj backup PRZED, raport v101 i backup PO.');
 need(now-first.stamp<=AGE&&first.stamp<=now&&now-after.stamp<=AGE&&after.stamp<=now,'Przekroczono 30 minut. Pobierz świeży backup i wykonaj nowy skan.');
 need(scan.pelny_gang===true,'Test wymaga pełnego skanu gangu.');
 need(time(scan.katalog_przed?.data)===first.stamp,'Raport nie pochodzi z pobranego katalogu PRZED.');
 need(equal(projection(first.catalog),projection(scan.katalog_przed)),'Bazowy katalog w raporcie różni się od backupu PRZED.');
 need(after.stamp>=time(scan.data)&&after.stamp>first.stamp,'Backup PO musi zostać wyeksportowany po zakończeniu skanu.');
 need(equal(projection(first.catalog),projection(after.catalog)),'Stan EVENT w aplikacji zmienił się pomiędzy backupami. Nie zapisuj raportu; powtórz test.');
 const plan=planEventImport(scan,after.main,after.event,now);
 const selected=selectEventImport(plan,{ids:plan.map(p=>p.id),confirmedLosses:[]});
 const full=selectEventImport(plan,{ids:plan.map(p=>p.id),confirmedLosses:plan.flatMap(p=>p.cards.filter(c=>c.requiresConfirmation).map(c=>c.key))});
 return {plan,selected,full,people:plan.length,slots:plan.length*63,manual:plan.filter(p=>p.manual).length};
}
