// MVP IDENTITY LAB: pure planners. No Firestore, network, authorization or production activation.
import {warIdentityVersion,createWarIdentityVisualResolver} from "./warIdentityVisual.mjs";
import {normNick,bylyCzlonekOk} from "./walkiQuality.js";
import {IDENTITY_FIELD} from "./familyIdentities.mjs";
import {applyAttendancePatches} from "./walkiAttendance.mjs";
export const WAR_IDENTITY_FIELD="warIdentityV1";
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const id=v=>Number.isSafeInteger(v)&&v>0?String(v):typeof v==="string"&&v.length>0&&v.length<=200&&v.trim()===v&&!Array.from(v).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127)?v:null;
const nick=v=>typeof v==="string"&&v.trim()===v&&v.length<=200&&!!normNick(v);
const amount=v=>Number.isSafeInteger(v)&&v>=0;
const unique=a=>new Set(a).size===a.length;
const same=(a,b)=>{const x=warIdentityVersion(a);return x!==null&&x===warIdentityVersion(b);};
const sameHistory=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((w,i)=>same(w,b[i]));
const epoch=d=>!own(d,"eventImportRestoreRevision")?null:typeof d.eventImportRestoreRevision==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(d.eventImportRestoreRevision)?d.eventImportRestoreRevision:undefined;
const hash=v=>typeof v==="string"&&/^[0-9a-f]{64}$/.test(v);
export async function identityDigest(value){
 const token=warIdentityVersion(value);
 if(token===null)throw Error("Nieprawidłowa wersja wyniku.");
 return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token))),n=>n.toString(16).padStart(2,"0")).join("");
}
function rosterKey(data){
 const r=data?.czlonkowie;
 if(!Array.isArray(r)||!r.length||r.length>20||!r.every(m=>plain(m)&&id(m.id)!==null&&nick(m.nazwa)&&!/^Osoba \d+$/.test(m.nazwa))||!unique(r.map(m=>id(m.id)))||!unique(r.map(m=>normNick(m.nazwa))))return null;
 return warIdentityVersion(r.map(m=>[id(m.id),m.nazwa]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0));
}
function validBattle(w){
 return plain(w)&&typeof w.id==="string"&&id(w.id)!==null&&Array.isArray(w.gracze)&&w.gracze.length>0&&w.gracze.length<=20&&w.gracze.every(g=>plain(g)&&nick(g.nazwa)&&amount(g.obrazenia)&&amount(g.tarcze))&&unique(w.gracze.map(g=>g.nazwa))&&warIdentityVersion(w)!==null;
}
// New imports capture the exact roster IDs and restore revision before OCR.
export function newBattleIdentityRosterKey(data,ready){
 if(ready!==true||!plain(data)||epoch(data)===undefined)return null;
 const roster=rosterKey(data);
 return roster===null?null:warIdentityVersion([roster,epoch(data)]);
}
function manuallyChosen(g,m){return typeof g.identityManualMemberId==="string"&&g.identityManualMemberId===id(m.id);}
function verifiedOverlap(g,m){return typeof g.identityOverlapMemberId==="string"&&g.identityOverlapMemberId===id(m.id);}
function reviewReason(g,m){
 if(!m)return "Nieznany członek";
 if((own(g,"memberId")&&id(g.memberId)!==id(m.id))||(own(g,"identityManualMemberId")&&!manuallyChosen(g,m))||(own(g,"identityOverlapMemberId")&&!verifiedOverlap(g,m)))return "Sprzeczne ID";
 if(g.konfliktOdczytu||g.sugestiaNicku||(g.duplikatOdczytu&&!manuallyChosen(g,m)&&!verifiedOverlap(g,m)))return "Niepewny odczyt";
 return null;
}
// Only exact/uniquely normalized raw OCR, an existing ID-bound alias, or an
// explicit member selection in the current draft. Never trust a fuzzy guess,
// fixed spelling alone, a bare memberId, or a historical name as new evidence.
export function newBattleIdentityRow(data,g){
 if(!plain(data)||!Array.isArray(data.czlonkowie)||!plain(g))return {memberId:null,reason:"Brak aktualnych danych"};
 const matches=data.czlonkowie.filter(m=>m.nazwa===g.nazwa),m=matches.length===1?matches[0]:null;
 const reason=reviewReason(g,m);
 if(reason||!m||id(m.id)===null)return {memberId:null,reason:reason||"Sprzeczne ID"};
 if(manuallyChosen(g,m))return {memberId:id(m.id),reason:null};
 if(g.poziomMetoda==="konflikt"||g.poziomPowod==="konflikt_dopasowania")return {memberId:null,reason:"Sprzeczne odczyty"};
 const key=typeof g.nazwaOCR==="string"?normNick(g.nazwaOCR):"";
 if(!key)return {memberId:null,reason:"Brak źródłowego nicku"};
 const normalized=data.czlonkowie.filter(c=>normNick(c.nazwa)===key);
 if(normalized.length===1&&normalized[0]===m)return {memberId:id(m.id),reason:null};
 if(normalized.length)return {memberId:null,reason:"Sprzeczne dopasowanie"};
 const aliases=data.walkiAliasy||{},a=own(aliases,key)?aliases[key]:null;
 if(a&&id(a.id)===id(m.id)&&a.nazwa===m.nazwa)return {memberId:id(m.id),reason:null};
 return {memberId:null,reason:"Niepewne dopasowanie nicku"};
}
// Compare source rows before scalGraczy drops the overlapping raw readings.
// A duplicated result is automatic only if every source identifies the same
// member and printed position, damage and shields agree exactly.
export function markVerifiedIdentityOverlaps(data,source,merged){
 if(!newBattleIdentityRosterKey(data,true)||!Array.isArray(source)||!Array.isArray(merged))return merged;
 return merged.map(g=>{
  if(!g.duplikatOdczytu||g.konfliktOdczytu||!Number.isInteger(g.miejsce)||g.miejsce<1||g.miejsce>20)return g;
  const rows=source.filter(r=>r.nazwa===g.nazwa),ids=rows.map(r=>newBattleIdentityRow(data,r).memberId);
  if(rows.length<2||!ids[0]||!ids.every(v=>v===ids[0])||!amount(g.obrazenia)||!amount(g.tarcze)||
     !rows.every(r=>r.miejsce===g.miejsce&&r.obrazenia===g.obrazenia&&r.tarcze===g.tarcze))return g;
  return {...g,identityOverlapMemberId:ids[0]};
 });
}
export function prepareAutomaticWarIdentityReview(data,w,ready,expectedRosterKey,aliases={}){
 if(!expectedRosterKey||newBattleIdentityRosterKey(data,ready)!==expectedRosterKey)return null;
 const review=prepareWarIdentityReview(data,w,ready);if(!review)return null;
 let merged;try{merged=aliasesFor(data,aliases);}catch{return null;}
 const snapshot={...data,walkiAliasy:merged};
 return {...review,rosterKey:expectedRosterKey,rows:review.rows.map((r,i)=>({...r,...newBattleIdentityRow(snapshot,w.gracze[i])}))};
}
export function automaticWarIdentityConfirmation(review){
 const c=confirmWarIdentityReview(review,review?.rows.filter(r=>r.memberId!==null).map(r=>r.memberId),true);
 return c&&review.rosterKey?{...c,mode:"auto-v1",rosterKey:review.rosterKey}:null;
}
export function prepareWarIdentityReview(data,w,ready){
 if(ready!==true||!plain(data)||epoch(data)===undefined||!rosterKey(data)||!validBattle(w)||!unique(w.gracze.map(g=>normNick(g.nazwa))))return null;
 const rows=w.gracze.map(g=>{
  const m=data.czlonkowie.find(x=>x.nazwa===g.nazwa);
  const reason=reviewReason(g,m);
  return {nickname:g.nazwa,ocr:typeof g.nazwaOCR==="string"?g.nazwaOCR:g.nazwa,damage:g.obrazenia,memberId:reason?null:id(m.id),reason};
 });
 const key=warIdentityVersion([rosterKey(data),epoch(data),w]);
 return key===null?null:{key,rows};
}
export function confirmWarIdentityReview(review,selected,checked){
 if(checked!==true||!review||!Array.isArray(selected)||!selected.length||!unique(selected)||selected.some(v=>typeof v!=="string"||!review.rows.some(r=>r.memberId===v&&!r.reason)))return null;
 return {key:review.key,memberIds:[...selected].sort()};
}
const empty=d=>({version:1,restoreRevision:epoch(d),entries:[]});
function validEntry(e){
 return plain(e)&&Object.keys(e).length===3&&typeof e.battleId==="string"&&id(e.battleId)!==null&&hash(e.battleHash)&&Array.isArray(e.rows)&&e.rows.length>0&&e.rows.length<=20&&e.rows.every(r=>plain(r)&&Object.keys(r).length===2&&typeof r.memberId==="string"&&id(r.memberId)!==null&&hash(r.rowHash))&&unique(e.rows.map(r=>r.memberId))&&unique(e.rows.map(r=>r.rowHash));
}
function registry(d){
 const x=d[WAR_IDENTITY_FIELD];
 if(!plain(x)||Object.keys(x).length!==3||x.version!==1||x.restoreRevision!==epoch(d)||epoch(d)===undefined||!Array.isArray(x.entries)||x.entries.length>1000||!x.entries.every(validEntry)||!unique(x.entries.map(e=>e.battleId)))return empty(d);
 return x;
}
async function entryFor(data,w,confirmation){
 const review=prepareWarIdentityReview(data,w,true);
 if(!review||confirmation?.key!==review.key||!confirmWarIdentityReview(review,confirmation.memberIds,true))throw Error("Przypisania zmieniły się. Sprawdź je ponownie.");
 const selected=new Set(confirmation.memberIds);
 const rows=await Promise.all(review.rows.filter(r=>selected.has(r.memberId)).map(async r=>({memberId:r.memberId,rowHash:await identityDigest(w.gracze.find(g=>g.nazwa===r.nickname))})));
 return {battleId:w.id,battleHash:await identityDigest(w),rows};
}
async function validProofsFor(d,w,e){
 if(!validEntry(e)||!validBattle(w)||w.id!==e.battleId||await identityDigest(w)!==e.battleHash)return [];
 const review=prepareWarIdentityReview(d,w,true);if(!review)return [];
 const matches=await Promise.all(e.rows.map(async p=>{
  const r=review.rows.find(r=>r.memberId===p.memberId&&!r.reason);
  const g=r&&w.gracze.find(g=>g.nazwa===r.nickname);
  return g&&await identityDigest(g)===p.rowHash?{version:1,approved:true,battleId:w.id,memberId:p.memberId,restoreRevision:epoch(d),battleVersion:warIdentityVersion(w),rowVersion:warIdentityVersion(g)}:null;
 }));
 return matches.filter(Boolean);
}
// Trust is supplied only by isolated LAB caller, not by stored fields.
export async function readLabIdentityVisual(data,ready,labTrusted){
 const proofs=[];
 if(labTrusted===true&&ready===true&&plain(data)&&Array.isArray(data.walki)&&rosterKey(data)&&epoch(data)!==undefined){
  for(const e of registry(data).entries){const wars=data.walki.filter(w=>w?.id===e.battleId);if(wars.length===1)proofs.push(...await validProofsFor(data,wars[0],e));}
 }
 return createWarIdentityVisualResolver({data,ready,proofs});
}
function aliasesFor(d,aliases){
 if(!plain(aliases))throw Error("Nieprawidłowe aliasy.");
 const merged={...(d.walkiAliasy||{})};
 for(const [key,value] of Object.entries(aliases)){
  if(!/^[a-z0-9]{1,128}$/.test(key)||["constructor","prototype","__proto__"].includes(key)||!d.czlonkowie.some(c=>String(c.id)===String(value?.id)&&c.nazwa===value?.nazwa))throw Error("Konflikt aliasu.");
  const old=own(merged,key)?merged[key]:null;
  if(old&&(old.id!==value.id||old.nazwa!==value.nazwa)&&d.czlonkowie.some(c=>String(c.id)===String(old.id)&&c.nazwa===old.nazwa))throw Error("Konflikt aliasu.");
  merged[key]=value;
 }
 return merged;
}
export function labDocumentBytes(d){return new TextEncoder().encode(JSON.stringify(d)).length;}
// JSON is not the encoded Firestore document size. The database enforces its own
// hard document limit atomically; the application only limits its new metadata.
// Do not count unrelated cards, battle results, archive or membership data.
export function identityMetadataBytes(d){
 const bindings=(Array.isArray(d?.czlonkowie)?d.czlonkowie:[]).filter(m=>m&&own(m,IDENTITY_FIELD)).map(m=>m[IDENTITY_FIELD]);
 return labDocumentBytes({bindings,evidence:d?.[WAR_IDENTITY_FIELD]??null});
}
export function assertIdentityBudget(before,next){
 const size=identityMetadataBytes(next);
 if(size>700*1024&&size>identityMetadataBytes(before))throw Error("Przekroczony budżet metadanych IDENTITIES.");
 const entries=d=>Array.isArray(d?.[WAR_IDENTITY_FIELD]?.entries)?d[WAR_IDENTITY_FIELD].entries.length:0;
 if(entries(next)>1000&&entries(next)>entries(before))throw Error("Przekroczony limit potwierdzonych walk IDENTITIES.");
}
function requireData(d){if(!plain(d)||!Array.isArray(d.walki)||!Array.isArray(d.czlonkowie)||epoch(d)===undefined)throw Error("Nieprawidłowy snapshot.");}
export async function planLabAppend(d,w,aliases={},confirmation=null){
 requireData(d);
 if(!validBattle(w)||!w.gracze.every(g=>d.czlonkowie.some(m=>m.nazwa===g.nazwa)||bylyCzlonekOk(g,d.czlonkowie)))throw Error("Nieprawidłowy ranking lub zmieniony skład.");
 if(confirmation?.mode==="auto-v1"){
  const expected=automaticWarIdentityConfirmation(prepareAutomaticWarIdentityReview(d,w,true,confirmation.rosterKey,aliases));
  if(!expected||!same(expected,confirmation))throw Error("Dopasowania lub skład zmieniły się. Sprawdź ponownie odczyt.");
 }
 const existing=d.walki.filter(x=>x?.id===w.id);
 if(existing.length){
  if(existing.length!==1||!same(existing[0],w))throw Error("Konflikt ID walki.");
  if(confirmation){const proposed=await entryFor(d,w,confirmation);const old=registry(d).entries.find(e=>e.battleId===w.id);if(!old||!same(old,proposed))throw Error("Walka już zapisana bez tego potwierdzenia.");}
  return {status:"bez_zmian",fields:null};
 }
 const fields={walki:[...d.walki,w],walkiAliasy:aliasesFor(d,aliases)};
 const reg=registry(d);
 if(confirmation){const e=await entryFor(d,w,confirmation);fields[WAR_IDENTITY_FIELD]={...reg,entries:[...reg.entries.filter(x=>x.battleId!==w.id),e]};assertIdentityBudget(d,{...d,...fields});}
 else if(own(d,WAR_IDENTITY_FIELD))fields[WAR_IDENTITY_FIELD]={...reg,entries:reg.entries.filter(x=>x.battleId!==w.id)};
 return {status:"ok",fields};
}
// Historical approval binds the reviewed battle, roster, epoch AND the previous
// registry entry. Concurrent edits of other battles are allowed, same battle conflicts.
export function prepareLabHistoricalReview(d,w,ready){
 if(ready!==true||!plain(d)||!Array.isArray(d.walki))return null;
 const matches=d.walki.filter(x=>x?.id===w?.id);
 if(matches.length!==1||!same(matches[0],w))return null;
 const review=prepareWarIdentityReview(d,w,ready);if(!review)return null;
 const reg=registry(d);
 if(own(d,WAR_IDENTITY_FIELD)&&reg!==d[WAR_IDENTITY_FIELD])return null;
 const previous=reg.entries.find(x=>x.battleId===w.id)||null;
 const key=warIdentityVersion([review.key,previous]);
 return key===null?null:{...review,key,replaces:previous!==null,baseKey:review.key};
}
export async function planLabHistoricalReview(d,w,confirmation){
 requireData(d);
 const review=prepareLabHistoricalReview(d,w,true);
 if(!review||confirmation?.key!==review.key||!confirmWarIdentityReview(review,confirmation.memberIds,true))throw Error("Walka lub potwierdzenia zmieniły się. Sprawdź ponownie.");
 const e=await entryFor(d,w,{key:review.baseKey,memberIds:confirmation.memberIds}),reg=registry(d);
 const fields={[WAR_IDENTITY_FIELD]:{...reg,entries:[...reg.entries.filter(x=>x.battleId!==w.id),e]}};
 assertIdentityBudget(d,{...d,...fields});return {status:"ok",fields};
}
const withoutAttendance=g=>Object.fromEntries(Object.entries(g).filter(([k])=>k!=="bylNaWalce"));
const withoutAllowed=w=>({...Object.fromEntries(Object.entries(w).filter(([k])=>k!=="wazna"&&k!=="gracze")),gracze:w.gracze.map(withoutAttendance)});
const status=v=>v===undefined||v===null||v===true||v===false||v==="U";
function onlyAllowed(before,after){
 return validBattle(before)&&validBattle(after)&&same(withoutAllowed(before),withoutAllowed(after))&&after.gracze.every(g=>status(g.bylNaWalce))&&(!own(after,"wazna")||typeof after.wazna==="boolean");
}
async function reconcile(d,next,allowRefresh){
 const entries=[];
 for(const e of registry(d).entries){
  const before=d.walki.filter(w=>w?.id===e.battleId),after=next.filter(w=>w?.id===e.battleId);
  if(before.length!==1||after.length!==1)continue;
  const verified=await validProofsFor(d,before[0],e);
  if(verified.length!==e.rows.length||!verified.length)continue;
  if(same(before[0],after[0])){entries.push(e);continue;}
  if(!allowRefresh||!onlyAllowed(before[0],after[0]))continue;
  const rows=await Promise.all(verified.map(p=>{const old=before[0].gracze.find(g=>warIdentityVersion(g)===p.rowVersion),g=after[0].gracze.find(g=>g.nazwa===old.nazwa);return identityDigest(g).then(rowHash=>({memberId:p.memberId,rowHash}));}));
  entries.push({battleId:e.battleId,battleHash:await identityDigest(after[0]),rows});
 }
 return {...empty(d),entries};
}
export async function planLabEdit(d,expected,next){
 requireData(d);
 if(!sameHistory(d.walki,expected)||!Array.isArray(next))throw Error("Historia zmieniła się.");
 return {status:"ok",fields:{walki:next,[WAR_IDENTITY_FIELD]:await reconcile(d,next,true)}};
}
export async function planLabAttendance(d,patches){
 requireData(d);const p=applyAttendancePatches(d.walki,patches);
 if(p.status!=="ok")throw Error("Konflikt obecności.");
 return {status:"ok",fields:p.changed?{walki:p.walki,[WAR_IDENTITY_FIELD]:await reconcile(d,p.walki,true)}:null};
}
export function planLabRoster(d,members){
 requireData(d);const next={...d,czlonkowie:members};
 const fields={czlonkowie:members};
 if(!rosterKey(next)||rosterKey(d)!==rosterKey(next))fields[WAR_IDENTITY_FIELD]=empty(d);
 return {status:"ok",fields};
}
export function planLabRestore(d,backup,revision){
 requireData(d);
 if(typeof revision!=="string"||!/^[A-Za-z0-9_-]{1,128}$/.test(revision)||revision===epoch(d))throw Error("Nowa epoka wymagana.");
 const next={...backup,eventImportRestoreRevision:revision};
 requireData(next);return {...next,[WAR_IDENTITY_FIELD]:empty(next)};
}
export function planLabReset(d){
 requireData(d);return {status:"ok",fields:{walki:[],[WAR_IDENTITY_FIELD]:empty(d)}};
}
