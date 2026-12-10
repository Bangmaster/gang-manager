// FAMILY BACKUP 3.0 candidate: pure data/manifest layer. No network or writes.
// A trusted adapter must supply a consistent inventory. This module cannot prove
// that the adapter enumerated every document or that the caller is authorized.
const FORMAT = 'family-backup-business';
export const FIXED = Object.freeze(['gang/main','gang/event','gang/historia','gang/kalendarz','gang_data/taktyka','gang_data/chat','gang/porownanie_sezony','gang/porownanie']);
export const EXCLUSIONS = Object.freeze(['gang/online','gang/logi','gang_data/piny','fcm_tokens/*','fcm_logi/*','powiadomienia/*']);
const INDEX = 'gang/porownanie_sezony';
const LEGACY = 'gang/porownanie';
const MAIN = 'gang/main';
const MAX_DOCS = 10000; // format bound, not a Firestore write limit
const MAX_DEPTH = 64;
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
const fail = msg => { throw new Error(msg); };
const map = v => v !== null && typeof v === 'object' && [Object.prototype,null].includes(Object.getPrototypeOf(v));
const idOk = s => typeof s === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(s);
const validTime = n => Number.isSafeInteger(n) && n > 0 && n <= 8640000000000000;
const keyOk = k => typeof k === 'string' && k.length > 0 && !['__proto__','prototype','constructor'].includes(k);
// Defence in depth, NOT a proof of secret absence in arbitrary data or free text.
const secretKey = k => /^(pin|piny|pinhash|hashpin|password|passwd|secret|token|tokens|fcmtoken|accesstoken|refreshtoken|authtoken|idtoken|authorization|apikey|privatekey|credentials|fingerprint|fingerprinty|fp|zablokowane)$/i.test(k.replace(/[_-]/g,''));
const fixedSet = new Set(FIXED);
const seasonPath = id => `gang/porownanie_sezon_${id}`;
const seasonMatch = p => /^gang\/porownanie_sezon_([A-Za-z0-9_-]{1,128})$/.test(p);
const snapshotMatch = p => /^gang_backupy\/[A-Za-z0-9_-]{1,200}$/.test(p);
const allowed = p => fixedSet.has(p) || seasonMatch(p) || snapshotMatch(p);
const sorted = a => [...a].sort((x,y)=>x<y?-1:x>y?1:0);
const exactKeys = (o, keys) => map(o) && JSON.stringify(sorted(Object.keys(o)))===JSON.stringify(sorted(keys));
const allowedKeys = (o, keys) => map(o) && Object.keys(o).every(k=>keys.includes(k));
function requireBusinessMain(d){
  if(!map(d)||!Array.isArray(d.czlonkowie)||!d.czlonkowie.length||!Array.isArray(d.talie)||!map(d.posiadane)||!map(d.duplikaty))fail('Niepełny main.');
  if(d.czlonkowie.some(c=>!map(c)||typeof c.nazwa!=='string'||!c.nazwa.trim()||!['string','number'].includes(typeof c.id))||new Set(d.czlonkowie.map(c=>String(c.id))).size!==d.czlonkowie.length)fail('Nieprawidłowi członkowie.');
  if(d.czlonkowie.filter(c=>/^Osoba \d+$/.test(c.nazwa)).length>d.czlonkowie.length/2)fail('Podejrzane dane domyślne.');
  if(own(d,'walki')&&!Array.isArray(d.walki))fail('Nieprawidłowe walki.');
  if(own(d,'archiwumWalk')&&!Array.isArray(d.archiwumWalk))fail('Nieprawidłowe archiwum walk.');
}
function validateGangi(d){
  if(!map(d)||!map(d.gangi))fail('Nieprawidłowy dokument GANGI.');
  for(const [id,g] of Object.entries(d.gangi))if(!keyOk(id)||!map(g)||g.id!==id||typeof g.nazwa!=='string'||!Array.isArray(g.snapshoty)||g.snapshoty.some(s=>!map(s)||typeof s.data!=='string'||!Array.isArray(s.gracze)))fail('Nieprawidłowy rekord GANGI.');
}
function verifyGraph(docs){
  for(const path of FIXED)if(!docs.has(path))fail('Brak informacji o sekcji: '+path);
  const main=docs.get(MAIN);requireBusinessMain(main);
  const idx=docs.get(INDEX), active=idx===null?'legacy':idx.aktywny;
  if(idx!==null&&(!map(idx)||!idOk(active)||!Array.isArray(idx.historia)||idx.historia.some(s=>!map(s)||!idOk(s.id)||s.id===active||!validTime(s.zakonczono)||!Number.isSafeInteger(s.gangow)||s.gangow<0)||new Set(idx.historia.map(s=>s.id)).size!==idx.historia.length))fail('Nieprawidłowy indeks GANGI.');
  const activePath=active==='legacy'?LEGACY:seasonPath(active);
  if(active!=='legacy'&&!docs.get(activePath))fail('Brak aktywnego sezonu GANGI.');
  for(const s of idx?.historia??[])if(!docs.get(seasonPath(s.id)))fail('Brak archiwum GANGI.');
  for(const [p,d] of docs){
    if(d===null){if(!fixedSet.has(p))fail('Dynamiczny dokument nie może być oznaczony jako brakujący.');continue;}
    if(!map(d))fail('Dokument musi być mapą.');
    if(p===LEGACY||seasonMatch(p))validateGangi(d);
    if(p==='gang/event'&&(!Array.isArray(d.talieEvent)||!map(d.posiadaneEvent)||!map(d.duplikatyEvent)))fail('Niepełny event.');
    if(p==='gang/historia'){try{if(typeof d.historia!=='string'||!Array.isArray(JSON.parse(d.historia)))fail('Historia.');}catch{fail('Nieprawidłowa historia wymian.');}}
  }
  const referenced=new Set(), roots=[];
  for(const [p,d] of docs){
    if(!snapshotMatch(p))continue;
    if(!d||!validTime(d.timestamp))fail('Nieprawidłowy snapshot historyczny.');
    if(d.kind==='event'){
      if(!allowedKeys(d,['timestamp','kind','event','section'])||Number(own(d,'event'))+Number(own(d,'section'))!==1||!map(d.event??d.section))fail('Nieznany format części snapshotu.');
      continue;
    }
    if(!allowedKeys(d,['timestamp','powod','data','main','eventBackupId','extraBackupIds']))fail('Nieznany format snapshotu.');
    requireBusinessMain(d.main); roots.push(p);
    const links=[];
    if(d.eventBackupId!=null)links.push([d.eventBackupId,'event']);
    if(d.extraBackupIds!==undefined){
      if(!allowedKeys(d.extraBackupIds,['historia','kalendarz','taktyka','chat']))fail('Nieznana sekcja snapshotu.');
      for(const id of Object.values(d.extraBackupIds))links.push([id,'section']);
    }
    for(const [id,kind] of links){
      if(typeof id!=='string'||!snapshotMatch('gang_backupy/'+id))fail('Nieprawidłowy identyfikator snapshotu.');
      const target='gang_backupy/'+id,child=docs.get(target);
      if(!child||child.kind!=='event'||!map(child[kind])||child.timestamp!==d.timestamp||referenced.has(target))fail('Brak lub niespójna część snapshotu.');
      referenced.add(target);
    }
  }
  return {activeSeason:active,archivedSeasons:idx?.historia.length??0,historySnapshots:roots.length,unlinkedSnapshotParts:[...docs].filter(([p,d])=>snapshotMatch(p)&&d?.kind==='event'&&!referenced.has(p)).length,unindexedSeasons:[...docs.keys()].filter(p=>seasonMatch(p)&&p!==activePath&&!(idx?.historia??[]).some(s=>seasonPath(s.id)===p)).length};
}
// All values are tagged to avoid collisions with ordinary user maps. Actual SDK
// constructors must be supplied by the adapter. References are deliberately
// unsupported until cross-project mapping is reviewed. Unsafe integers fail closed.
export function firestoreCodec({Timestamp,GeoPoint,Bytes}={}){
  const is=(v,C)=>typeof C==='function'&&v instanceof C;
  function encode(v, depth=0){
    if(depth>MAX_DEPTH)fail('Za głęboka struktura danych.');
    if(v===null)return ['null'];
    if(typeof v==='boolean')return ['bool',v];
    if(typeof v==='string')return ['str',v];
    if(typeof v==='number'){
      if(Number.isInteger(v)&&!Number.isSafeInteger(v))fail('Liczba całkowita poza bezpiecznym zakresem.');
      return ['num',Number.isNaN(v)?'NaN':v===Infinity?'+Inf':v===-Infinity?'-Inf':Object.is(v,-0)?'-0':v];
    }
    if(is(v,Timestamp))return ['ts',v.seconds,v.nanoseconds];
    if(is(v,GeoPoint))return ['geo',v.latitude,v.longitude];
    if(is(v,Bytes))return ['bytes',v.toBase64()];
    if(Array.isArray(v))return ['arr',Array.from(v,x=>encode(x,depth+1))];
    if(!map(v))fail('Nieobsługiwany typ danych; kopia przerwana.');
    return ['map',sorted(Object.keys(v)).map(k=>{
      if(!keyOk(k)||secretKey(k))fail('Pole wymaga klasyfikacji; kopia przerwana.');
      return [k,encode(v[k],depth+1)];
    })];
  }
  function decode(v,depth=0){
    if(depth>MAX_DEPTH||!Array.isArray(v)||typeof v[0]!=='string')fail('Nieprawidłowy typ w kopii.');
    const [tag,a,b]=v;
    if(tag==='null'&&v.length===1)return null;
    if(tag==='bool'&&v.length===2&&typeof a==='boolean')return a;
    if(tag==='str'&&v.length===2&&typeof a==='string')return a;
    if(tag==='num'&&v.length===2){
      if(typeof a==='number'&&Number.isFinite(a)&&(!Number.isInteger(a)||Number.isSafeInteger(a))&&!Object.is(a,-0))return a;
      if(a==='NaN')return NaN;if(a==='+Inf')return Infinity;if(a==='-Inf')return -Infinity;if(a==='-0')return -0;
    }
    if(tag==='ts'&&v.length===3&&typeof Timestamp==='function'&&Number.isSafeInteger(a)&&a>=-62135596800&&a<=253402300799&&Number.isInteger(b)&&b>=0&&b<1e9)return new Timestamp(a,b);
    if(tag==='geo'&&v.length===3&&typeof GeoPoint==='function'&&typeof a==='number'&&Number.isFinite(a)&&Math.abs(a)<=90&&typeof b==='number'&&Number.isFinite(b)&&Math.abs(b)<=180)return new GeoPoint(a,b);
    if(tag==='bytes'&&v.length===2&&typeof Bytes?.fromBase64String==='function'&&typeof a==='string'){
      const value=Bytes.fromBase64String(a);if(value.toBase64()===a)return value;
    }
    if(tag==='arr'&&v.length===2&&Array.isArray(a))return a.map(x=>decode(x,depth+1));
    if(tag==='map'&&v.length===2&&Array.isArray(a)){
      const out={};let prev=null;
      for(const pair of a){
        if(!Array.isArray(pair)||pair.length!==2||!keyOk(pair[0])||secretKey(pair[0])||(prev!==null&&pair[0]<=prev))fail('Nieprawidłowe lub niezaklasyfikowane pole.');
        prev=pair[0];out[prev]=decode(pair[1],depth+1);
      }return out;
    }
    fail('Nieobsługiwany lub nieprawidłowy typ w kopii.');
  }
  return {encode,decode};
}
function readRows(rows){
  if(!Array.isArray(rows)||rows.length>MAX_DOCS)fail('Nieprawidłowy inwentarz dokumentów.');
  const docs=new Map();
  for(const row of rows){
    if(!exactKeys(row,['path','data'])||typeof row.path!=='string'||!allowed(row.path)||docs.has(row.path)||!(row.data===null||map(row.data)))fail('Nieznana, powtórzona lub nieprawidłowa ścieżka.');
    docs.set(row.path,row.data);
  }return docs;
}
function metadata(docs){return {present:[...docs.values()].filter(d=>d!==null).length,missing:[...docs.values()].filter(d=>d===null).length,...verifyGraph(docs)};}
export function buildBusinessBackup(rows,codec=firestoreCodec(),createdAt=Date.now()){
  if(!validTime(createdAt))fail('Nieprawidłowa data kopii.');
  const docs=readRows(rows),manifest=metadata(docs);
  const documents=sorted(docs.keys()).map(path=>({path,value:docs.get(path)===null?null:codec.encode(docs.get(path))}));
  const payload=JSON.stringify({format:FORMAT,version:3,createdAt,exclusions:[...EXCLUSIONS],manifest,documents});
  // Revalidate encoding, including SDK constructor bounds, before claiming a file.
  parseBusinessBackup(payload,codec);
  return payload;
}
export function parseBusinessBackup(text,codec=firestoreCodec()){
  const p=JSON.parse(text);
  if(!exactKeys(p,['format','version','createdAt','exclusions','manifest','documents'])||p.format!==FORMAT||p.version!==3||!validTime(p.createdAt)||JSON.stringify(p.exclusions)!==JSON.stringify(EXCLUSIONS)||!Array.isArray(p.documents)||p.documents.length>MAX_DOCS)fail('Nieobsługiwany format danych kopii.');
  const rows=p.documents.map(r=>{
    if(!exactKeys(r,['path','value'])||typeof r.path!=='string'||!allowed(r.path))fail('Nieznana ścieżka w kopii.');
    return {path:r.path,data:r.value===null?null:codec.decode(r.value)};
  });
  const docs=readRows(rows),manifest=metadata(docs);
  if(!exactKeys(p.manifest,Object.keys(manifest))||Object.keys(manifest).some(k=>p.manifest[k]!==manifest[k]))fail('Niespójny manifest kopii.');
  return {createdAt:p.createdAt,manifest,rows};
}
// Empty-target restore plan ONLY. The adapter must independently verify a full
// server-side inventory, then atomically check it again before writes, or use a
// reviewed maintenance window + resumable protocol. Not an authorization check.
export function planEmptyRestore(verifiedPayload,targetRows,codec=firestoreCodec()){
  const source=parseBusinessBackup(verifiedPayload,codec),target=readRows(targetRows);
  if(FIXED.some(p=>!target.has(p))||[...target.values()].some(d=>d!==null))fail('Cel nie jest potwierdzoną pustą bazą biznesową.');
  return {manifest:source.manifest,writes:source.rows.filter(r=>r.data!==null),expectedMissing:source.rows.filter(r=>r.data===null).map(r=>r.path)};
}
// Legacy classification only. Existing v1/v2 and GANGI append-only importers
// retain their old semantics; a legacy file is NOT relabelled as full v3.
export function identifyLegacyBackup(text){
  const p=JSON.parse(text);
  if(!map(p))fail('Nieprawidłowa kopia.');
  if(p.typ==='family-gangi'&&p.wersja===1)return 'gangi-v1-archive-only';
  if(map(p.main)){requireBusinessMain(p.main);return 'main-v2-partial';}
  if(map(p.dane)){requireBusinessMain(p.dane);return 'main-v1-partial';}
  fail('Nieobsługiwana kopia.');
}
