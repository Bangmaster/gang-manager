// Offline, typed business-data archive. No Firebase, network, or database writes.
import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';

const MAGIC = Buffer.from('FAMILY-SAFE-BACKUP-1\n');
const MAX = 16 * 1024 * 1024, MAX_DOC = 1024 * 1024, MAX_DOCS = 10000;
const fail = () => { throw new Error('SAFE_BACKUP_INVALID'); };
const plain = v => v !== null && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype;
const exact = (v, keys) => plain(v) && Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
const json = v => Buffer.from(JSON.stringify(v), 'utf8');
const hash = v => createHash('sha256').update(json(v)).digest('hex');
const same = (a,b) => json(a).equals(json(b));
const sorted = a => [...a].sort();
const str = (v,max=1024) => typeof v === 'string' && v.length <= max && Buffer.from(v).toString('utf8') === v;
const field = v => str(v,1500) && v.length > 0 && !/^(?:__.*__|constructor|prototype)$/u.test(v) && !/(?:password|passwd|secret|token|apikey|privatekey|credential|^pin(?:y)?$)/iu.test(v.replace(/[-_ ]/g,''));
const pathOK = p => str(p,1500) && /^(?:gang\/(?:main|event|historia|kalendarz|porownanie|porownanie_sezony|porownanie_sezon_[A-Za-z0-9_-]+)|gang_data\/(?:chat|taktyka)|gang_backupy\/[A-Za-z0-9_-]+)$/u.test(p);
const int64 = v => str(v,20) && /^(?:0|-?[1-9]\d*)$/u.test(v) && BigInt(v) >= -(1n<<63n) && BigInt(v) < (1n<<63n);
const double = v => typeof v === 'string' && /^[a-f0-9]{16}$/u.test(v);
const number = v => Buffer.from(v,'hex').readDoubleBE();
const base64 = v => str(v,MAX_DOC*2) && Buffer.from(v,'base64').toString('base64') === v;

// Typed format, not a Firestore SDK adapter. Maps are sorted pairs, preserving exact keys.
function value(v,depth=0,budget={n:0}) {
  if (++budget.n > 100000 || depth > 30 || !Array.isArray(v) || typeof v[0] !== 'string') fail();
  const [t,x,y] = v;
  if (t === 'null' && v.length === 1) return [t];
  if (v.length === 2) {
    if (t === 'bool' && typeof x === 'boolean') return [t,x];
    if (t === 'string' && str(x,MAX_DOC)) return [t,x];
    if (t === 'int' && int64(x)) return [t,x];
    if (t === 'double' && double(x)) return [t,x];
    if (t === 'bytes' && base64(x)) return [t,x];
    if (t === 'ref' && str(x,1500) && /^projects\/[^/]+\/databases\/[^/]+\/documents\/(?:[^/]+\/[^/]+\/)*[^/]+\/[^/]+$/u.test(x)) return [t,x];
    if (t === 'array' && Array.isArray(x)) return [t,Array.from(x,z=>value(z,depth+1,budget))];
    if (t === 'map' && Array.isArray(x)) {
      const pairs = Array.from(x,z=>{if (!Array.isArray(z) || z.length!==2 || !field(z[0])) fail(); return [z[0],value(z[1],depth+1,budget)];});
      if (new Set(pairs.map(z=>z[0])).size!==pairs.length) fail();
      pairs.sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
      return [t,pairs];
    }
  }
  if (v.length===3 && t==='timestamp' && int64(x) && BigInt(x)>=-62135596800n && BigInt(x)<=253402300799n && Number.isInteger(y) && y>=0 && y<1e9) return [t,x,y];
  if (v.length===3 && t==='geo' && double(x) && double(y) && Math.abs(number(x))<=90 && Math.abs(number(y))<=180) return [t,x,y];
  fail();
}
function identity(v) {
  if (!exact(v,['project','database','schema','sourceSha']) || !str(v.project,128) || !/^[a-z0-9][a-z0-9-]*$/u.test(v.project) || !str(v.database,128) || !/^(?:\(default\)|[a-z][a-z0-9-]*)$/u.test(v.database) || !Number.isSafeInteger(v.schema) || v.schema<1 || typeof v.sourceSha!=='string' || !/^[0-9a-f]{40}$/u.test(v.sourceSha)) fail();
  return {project:v.project,database:v.database,schema:v.schema,sourceSha:v.sourceSha};
}
// Caller supplies an independently reviewed inventory; fields are exact, not optional.
function inventory(v) {
  if (!Array.isArray(v) || !v.length || v.length>MAX_DOCS) fail();
  const result=Array.from(v,x=>{
    if (!exact(x,['path','present','fields']) || !pathOK(x.path) || typeof x.present!=='boolean' || !Array.isArray(x.fields) || !Array.from(x.fields).every(field) || new Set(x.fields).size!==x.fields.length || (!x.present && x.fields.length)) fail();
    return {path:x.path,present:x.present,fields:sorted(x.fields)};
  });
  if (new Set(result.map(x=>x.path)).size!==result.length) fail();
  return result.sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
}
function documents(v,expected) {
  if (!Array.isArray(v) || v.length!==expected.length) fail();
  const rows=new Map();
  let total=0;
  for (const row of v) {
    if (!exact(row,['path','value']) || !pathOK(row.path) || rows.has(row.path)) fail();
    const val=row.value===null?null:value(row.value);
    if (val!==null && val[0]!=='map') fail();
    const doc={path:row.path,value:val};
    const size=json(doc).length;
    if(size>MAX_DOC || (total+=size)>MAX) fail();
    rows.set(row.path,doc);
  }
  return expected.map(e=>{
    const row=rows.get(e.path);
    if (!row || (row.value!==null)!==e.present || (e.present && !same(row.value[1].map(z=>z[0]),e.fields))) fail();
    return row;
  });
}
function capture(v) {
  if (!exact(v,['capturedAt','boundary']) || !str(v.capturedAt,24) || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/u.test(v.capturedAt) || !Number.isFinite(Date.parse(v.capturedAt)) || new Date(v.capturedAt).toISOString()!==v.capturedAt || !str(v.boundary,256) || !v.boundary.length) fail();
  return {capturedAt:v.capturedAt,boundary:v.boundary};
}
function payload(id,inv,docs,when,backupId) {
  return {format:1,identity:id,capture:when,backupId,inventory:inv,count:docs.length,presentCount:docs.filter(d=>d.value!==null).length,inventoryDigest:hash(inv),documentDigests:docs.map(d=>[d.path,hash(d)]),documentsDigest:hash(docs),documents:docs};
}
function keyOK(key) { if (!Buffer.isBuffer(key) || key.length!==32) fail(); }
export function createArchive({key,expectedIdentity,expectedInventory,records,captureInfo}) {
  keyOK(key);
  const id=identity(expectedIdentity), inv=inventory(expectedInventory), docs=documents(records,inv);
  const bytes=json(payload(id,inv,docs,capture(captureInfo),randomUUID()));
  if (bytes.length>MAX) fail();
  const nonce=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key,nonce);
  cipher.setAAD(MAGIC);
  const encrypted=Buffer.concat([cipher.update(bytes),cipher.final()]);
  return Buffer.concat([MAGIC,nonce,cipher.getAuthTag(),encrypted]);
}
// Returns validated typed records only, never applies them. No claim of live capture consistency.
export function openArchive({key,expectedIdentity,expectedInventory,archive}) {
  try {
    keyOK(key);
    const id=identity(expectedIdentity), inv=inventory(expectedInventory), start=MAGIC.length;
    if (!Buffer.isBuffer(archive) || archive.length<=start+28 || archive.length>start+28+MAX || !archive.subarray(0,start).equals(MAGIC)) fail();
    const decipher=createDecipheriv('aes-256-gcm',key,archive.subarray(start,start+12));
    decipher.setAAD(MAGIC); decipher.setAuthTag(archive.subarray(start+12,start+28));
    const raw=Buffer.concat([decipher.update(archive.subarray(start+28)),decipher.final()]);
    const p=JSON.parse(raw.toString('utf8'));
    if (!plain(p) || typeof p.backupId!=='string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/u.test(p.backupId)) fail();
    if (!same(identity(p.identity),id) || !same(inventory(p.inventory),inv)) fail();
    const rebuilt=payload(id,inv,documents(p.documents,inv),capture(p.capture),p.backupId);
    if (!raw.equals(json(rebuilt))) fail();
    return rebuilt;
  } catch { fail(); }
}
