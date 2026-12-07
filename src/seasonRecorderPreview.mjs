// Synthetic offline data. Never load a real gang or initialize an SDK.
import {buildRoundRecord,buildScanRecord,buildCloseRecord,recordBytes} from './seasonRecorder.mjs';
import {WARN_BYTES,STOP_BYTES} from './seasonRecorderSafety.mjs';
const DAY=86400000,START=Date.UTC(2026,0,1);
const makeData=()=>{
 const talie=Array.from({length:15},(_,i)=>({id:'t'+i,numer:i+1,nazwa:'Talia demo '+(i+1),nagroda_amunicja:500,karty:Array.from({length:9},(_,j)=>({nazwa:'Karta '+(j+1),typ:j===8?'diamentowa':'złota'}))}));
 const czlonkowie=Array.from({length:20},(_,i)=>({id:'p'+i,nazwa:'Gracz demo '+(i+1),krag:1}));
 return {talie,czlonkowie,posiadane:{'p0_t0_Karta 1':true},duplikaty:{'p0_t0_Karta 1':true}};
};
export function demoDay(day=0){
 if(!Number.isInteger(day)||day<0||day>30)throw Error('Nieprawidłowy dzień demo');
 const data=makeData(),seasonId='demo-2026-01',roundId='r'+day,at=START+day*DAY;
 const row={od:'Gracz demo 1',do:'Gracz demo 2',talia:'Talia demo 1',karta:'Karta 1'};
 const scope={donorIds:data.czlonkowie.map(x=>x.id),receiverIds:data.czlonkowie.map(x=>x.id),deckIds:data.talie.map(x=>x.id),maxReceive:0,limits:{}};
 return [buildScanRecord({seasonId,scanId:'s'+day,at:at+3600000,data}),buildRoundRecord({seasonId,roundId,at:at+7200000,data,kind:'złote',plans:{v1:[row],v4:[row]},selected:'v4',algorithmVersion:'demo-only',scope}),buildCloseRecord({seasonId,roundId,at:at+75600000,kind:'złote',finalRows:[row],confirmedSenders:['Gracz demo 1']})];
}
export const payloadBytes=records=>records.reduce((n,r)=>n+recordBytes(r),0);
export function demoInventory(){
 const records=Array.from({length:31},(_,i)=>demoDay(i)).flat();
 return {archiveSeasonId:'demo-2026-01',activeSeasonId:'demo-2026-02',usedBytes:payloadBytes(records),records,exportedAt:Date.UTC(2026,1,1)};
}
export const scenarios={
 normal:['Rejestrowanie aktywne','Przykładowy przebieg. Wymiany działają normalnie.'],
 warning:['Ostrzeżenie – 8 MiB','Zbliżasz się do limitu. To symulowany stan licznika.'],
 limit:['Limit – 10 MiB','Nowe zapisy recordera wstrzymane. Wymiany pozostają niezależne.'],
 archive:['Wymagana archiwizacja','Poprzedni sezon zamrożony. Nowe zapisy recordera wstrzymane.'],
 error:['Błąd lub luka historii','Niekompletna historia nie może wpływać na priorytety graczy.'],
 disabled:['Recorder wyłączony','Rejestrowanie nieaktywne. Wymiany pozostają niezależne.']
};
export function demoUsage(mode,dayBytes,inventory){
 if(mode==='warning')return WARN_BYTES;
 if(mode==='limit')return STOP_BYTES;
 if(mode==='archive')return inventory.usedBytes;
 return dayBytes*15;
}
export const MAX_PREVIEW_FILE_BYTES=STOP_BYTES*2+4096;
