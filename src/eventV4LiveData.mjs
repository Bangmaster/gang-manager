import {prepareEventPreview} from './eventV4PreviewInput.mjs';
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const canonical=s=>s.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/ł/g,'l');
export function polishCount(n,one,few,many){
 const last=n%10,teen=n%100;
 return n+' '+(n===1?one:last>=2&&last<=4&&!(teen>=12&&teen<=14)?few:many);
}
// Pure adapter. No Firebase dependency, writes, inferred historical identity or callbacks.
export function prepareLiveEventData({gangData,eventData,gangReady,eventReady}={}){
 if(gangReady!==true||eventReady!==true)throw Error('Oczekiwanie na dane gangu i eventu potwierdzone przez serwer.');
 return prepareEventCollections({gangData,eventData});
}
// Shared collection validation; deliberately makes no claim about source freshness.
export function prepareEventCollections({gangData,eventData}={}){
 if(!Array.isArray(gangData?.czlonkowie)||!Array.isArray(eventData?.talieEvent))throw Error('Brak składu lub katalogu eventu.');
 if(!object(eventData.posiadaneEvent)||!object(eventData.duplikatyEvent))throw Error('Brak map kart eventowych.');
 const members=gangData.czlonkowie.map(p=>({id:p?.id,nazwa:p?.nazwa,kragEvent:p?.kragEvent??1}));
 if(members.some(p=>typeof p.nazwa!=='string'||!p.nazwa.trim()))throw Error('Brak nazwy członka.');
 if(new Set(members.map(p=>canonical(p.nazwa))).size!==members.length)throw Error('Niejednoznaczne nazwy członków — sprawdź skład.');
 if(eventData.talieEvent.some(t=>typeof t?.nazwa!=='string'||!t.nazwa.trim()||!Array.isArray(t.karty)))throw Error('Katalog eventu jest niekompletny.');
 const keys=new Set();
 for(const p of members)for(const t of eventData.talieEvent)for(const k of t.karty)keys.add(String(p.id)+'_'+String(t.id)+'_'+String(k?.nazwa));
 const map=source=>Object.fromEntries([...keys].filter(k=>own(source,k)).map(k=>[k,source[k]]));
 const active=gangData.aktywnaWymiana??null;
 const data={members,eventData:{eventEpoch:eventData.eventEpoch,talieEvent:eventData.talieEvent,posiadaneEvent:map(eventData.posiadaneEvent),duplikatyEvent:map(eventData.duplikatyEvent)},walki:[],ready:false,memberSince:{},
  sourceRevision:JSON.stringify(active?[active.idRozpiski??active.data??null,active.wersjaRozpiski??0,active.typWymiany,active.wymiany,active.potwierdzone]:null)};
 // Validate the entire catalogue, even before choosing filters. Unknown priorities fail closed.
 prepareEventPreview(data);
 const ignored=Object.keys(eventData.posiadaneEvent).filter(k=>!keys.has(k)).length+Object.keys(eventData.duplikatyEvent).filter(k=>!keys.has(k)).length;
 return {data:JSON.parse(JSON.stringify(data)),ignored,active:!!active};
}
