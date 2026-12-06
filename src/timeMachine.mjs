// TIME MACHINE v1: read-only projection of already loaded auto-backups.
// Distinct schema, never an input for the restore/SMART IMPORT paths.
import {snapshot} from './v4Safety.mjs';
export const TIME_MACHINE_TYPE='family-time-machine';
export const MAX_EXPORT=50;
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const safeText=x=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const reasons=new Set(['przed_importem_skanu','przed_przywracaniem','publikacja_wymiany','potwierdzenie','zapis_walki','auto']);
const kinds=new Set(['złote','diamentowe','event']);
const iso=x=>{if(typeof x!=='number'&&!safeText(x))return null;const t=typeof x==='number'?x:Date.parse(x);return Number.isSafeInteger(t)&&t>0&&t<=8640000000000000?new Date(t).toISOString():null;};
function activePlan(main){
 if(!Object.hasOwn(main,'aktywnaWymiana'))return {status:'not-recorded'};
 const a=main.aktywnaWymiana;if(a===null)return {status:'none'};
 if(!record(a)||!kinds.has(a.typWymiany)||!Array.isArray(a.wymiany)||a.wymiany.length>100||a.wymiany.some(w=>!record(w)||!['od','do','talia','karta'].every(k=>safeText(w[k]))))return {status:'invalid'};
 // No logs, metadata from users, device identifiers, or confirmation timestamps.
 return {status:'active',kind:a.typWymiany,algorithm:['v1','v3','v4'].includes(a.algorytm)?a.algorytm:null,date:iso(a.data),rows:a.wymiany.map(w=>({od:w.od,do:w.do,talia:w.talia,karta:w.karta,confirmed:record(a.potwierdzone)&&Object.hasOwn(a.potwierdzone,w.od)&&a.potwierdzone[w.od]===true}))};
}
export function projectBackup(b){
 if(!record(b)||!safeText(b.id)||!iso(b.timestamp)||!record(b.main))throw Error('Nieprawidłowa kopia lub brak głównych danych.');
 const m=b.main,s=snapshot(m);
 // Keep the original deck order separately. V1 tie breaks can depend on input order.
 const known=new Set(s.czlonkowie.flatMap(p=>s.talie.flatMap(t=>t.karty.map(c=>p.id+'_'+t.id+'_'+c.nazwa))));
 const quality={ignoredOwnedKeys:Object.keys(m.posiadane).filter(k=>!known.has(k)).length,ignoredDuplicateKeys:Object.keys(m.duplikaty).filter(k=>!known.has(k)).length,defaultedCircles:m.czlonkowie.filter(p=>p.krag==null).length,deckOrder:m.talie.map(t=>t.id),timing:'backup-state-not-proven-pre-trade',duplicateCounts:'presence-only'};
 return {source:{id:b.id,capturedAt:iso(b.timestamp),reason:reasons.has(b.powod)?b.powod:'unknown'},collection:s,activeExchange:activePlan(m),quality};
}
export function exportHistory(backups,selected,now=Date.now()){
 if(!Array.isArray(backups)||!Array.isArray(selected)||selected.length<1||selected.length>MAX_EXPORT||new Set(selected).size!==selected.length||!iso(now))throw Error('Wybierz od 1 do '+MAX_EXPORT+' różnych kopii.');
 const snaps=selected.map(id=>{const matches=backups.filter(b=>b.id===id);if(matches.length!==1)throw Error('Kopia niedostępna lub powtórzona. Odśwież listę.');try{return projectBackup(matches[0]);}catch(e){throw Error('Kopia '+(iso(matches[0].timestamp)||'bez daty')+': '+e.message);}});
 snaps.sort((a,b)=>a.source.capturedAt.localeCompare(b.source.capturedAt)||a.source.id.localeCompare(b.source.id));
 return {typ:TIME_MACHINE_TYPE,wersja:1,exportedAt:iso(now),snapshots:snaps};
}
export function exportFilename(doc){return 'family-time-machine-'+doc.snapshots[0].source.capturedAt.slice(0,10)+'-'+doc.snapshots.length+'-kopii.json';}
