import {snapshot,comparisonInput} from './v4Safety.mjs';
import {unknownRewards} from './circleRewards.mjs';
export const MAX_REWARD_FILE=20_000_000;
export function rewardDemo(){
 const talie=Array.from({length:15},(_,i)=>({id:'t'+i,numer:i+1,nazwa:'Talia demo '+(i+1),nagroda_amunicja:i===1?5000:500,karty:Array.from({length:9},(_,j)=>({nazwa:'Karta '+(j+1),typ:j===8?'diamentowa':'złota'}))}));
 const czlonkowie=['Dawca A','Dawca B','Krąg 134','Krąg 132','Próg 79','Talie'].map((nazwa,i)=>({id:'p'+i,nazwa,krag:1}));
 const posiadane={},duplikaty={};
 const cards=talie.flatMap(t=>t.karty.map(c=>({t,c,key:t.id+'_'+c.nazwa})));
 const missing=[[],[],['t0_Karta 1'],['t0_Karta 2','t0_Karta 3','t0_Karta 4'],cards.slice(79).map(x=>x.key),['t1_Karta 1','t2_Karta 9']];
 czlonkowie.forEach((p,i)=>cards.forEach(x=>{if(!missing[i].includes(x.key))posiadane[p.id+'_'+x.key]=true;}));
 for(const k of ['p0_t0_Karta 1','p0_t1_Karta 1','p0_t0_Karta 2','p1_t0_Karta 3','p1_t2_Karta 9'])duplikaty[k]=true;
 return {label:'Dane fikcyjne – scenariusz konfliktu dawców',collection:snapshot({talie,czlonkowie,posiadane,duplikaty})};
}
export function parseRewardFile(raw){
 if(typeof raw!=='string'||raw.length>MAX_REWARD_FILE)throw Error('Plik za duży lub nieprawidłowy.');
 const d=JSON.parse(raw);
 if(d?.typ==='family-time-machine'&&d.wersja===1){
  if(!Array.isArray(d.snapshots)||d.snapshots.length<1||d.snapshots.length>50)throw Error('Nieprawidłowa liczba kopii.');
  return d.snapshots.map((s,i)=>({label:'Kopia '+(i+1)+' · '+(typeof s.source?.capturedAt==='string'?s.source.capturedAt.slice(0,40):'bez daty'),collection:snapshot(s.collection)}));
 }
 if(d?.wersja==='2.0'&&d.main)return [{label:'Backup FAMILY 2.0',collection:snapshot(d.main)}];
 throw Error('Wybierz eksport TIME MACHINE 1.0 lub pełny backup FAMILY 2.0.');
}
export function rewardInput(collection,kind){
 const input=comparisonInput(collection,kind);
 if(unknownRewards(input.allDecks,input.allMembers,input.params.posiadane).length)throw Error('Brak nagród K6+ – uzupełnij dane w źródłowym backupie. Porównanie zablokowane.');
 return input;
}
