import {prepareEventCollections} from './eventV4LiveData.mjs';
import {minimalWalkHistory} from './eventV4Continuity.mjs';
export const EVENT_BACKUP_MAX_BYTES=20_000_000;
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
export function prepareEventBackup(backup){
 if(!object(backup)||backup.wersja!=='2.0'||!object(backup.main)||!object(backup.event))throw Error('Wymagany pełny backup FAMILY 2.0 z sekcjami main i event.');
 if(typeof backup.data!=='string'||!Number.isFinite(Date.parse(backup.data)))throw Error('Brak prawidłowej daty eksportu.');
 // Keep only minimal WALK fields separately; no imported identity approvals or other sections.
 const prepared=prepareEventCollections({gangData:backup.main,eventData:backup.event});
 return {...prepared,date:backup.data,history:minimalWalkHistory(backup.main.walki)};
}
export function parseEventBackup(text){
 if(typeof text!=='string')throw Error('Brak pliku JSON.');
 if(new TextEncoder().encode(text).length>EVENT_BACKUP_MAX_BYTES)throw Error('Plik przekracza 20 MB.');
 let b;try{b=JSON.parse(text)}catch{throw Error('Nieprawidłowy plik JSON.')}
 return prepareEventBackup(b);
}
