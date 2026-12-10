import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes, createDecipheriv, createCipheriv } from 'node:crypto';
import { createArchive, openArchive } from './safe-backup-core.mjs';
const map = (...pairs) => ['map', pairs];
const key = randomBytes(32);
const expectedIdentity={project:'demo-family',database:'(default)',schema:1,sourceSha:'a'.repeat(40)};
const captureInfo={capturedAt:'2026-12-10T09:00:00.000Z',boundary:'synthetic-frozen-1'};
const main=map(['z',['null']],['a',['array',[['int','9223372036854775807'],['int','-9223372036854775808'],['double','8000000000000000'],['double','7ff8000000000000'],['timestamp','1730000000',123456789],['bytes','AAEC/w=='],['geo','4056800000000000','c066800000000000'],['ref','projects/demo-family/databases/(default)/documents/gang/event'],['bool',true],['string','Zażółć 😀'],map(['10',['int','10']],['2',['int','2']])]]]);
const expectedInventory=[{path:'gang/main',present:true,fields:['z','a']},{path:'gang/event',present:false,fields:[]},{path:'gang/historia',present:true,fields:[]}];
const records=[{path:'gang/main',value:main},{path:'gang/event',value:null},{path:'gang/historia',value:map()}];
const options={key,expectedIdentity,expectedInventory,records,captureInfo};
const read=(archive,extra={})=>openArchive({key,expectedIdentity,expectedInventory,archive,...extra});
const reject=fn=>assert.throws(fn,/SAFE_BACKUP_INVALID/);
const fresh=()=>createArchive(options);
const change=(v)=>[{path:'gang/main',value:v},...records.slice(1)];
const single=(v)=>map(['z',['null']],['a',v]);

test('01 typed round trip, int64 edges, timestamp nanos, double bits, bytes, reference, Unicode, arrays and map keys',()=>{
 const p=read(fresh()); assert.equal(p.count,3); assert.equal(p.presentCount,2);
 const doc=p.documents.find(d=>d.path==='gang/main'); assert.deepEqual(doc.value,map(main[1][1],main[1][0]));
 assert.equal(p.documents[0].value,null); assert.deepEqual(p.documents[1].value,map());
 assert.equal(p.documentDigests.length,3); assert.match(p.documentsDigest,/^[a-f0-9]{64}$/);
});
test('02 absent document distinct from empty document and explicit null field',()=>{const p=read(fresh());assert.notDeepEqual(p.documents[0].value,p.documents[1].value);assert.deepEqual(p.documents[2].value[1][1][1],['null']);});
test('03 inventory and document order canonical, repeated archive encryption differs',()=>{const a=fresh(),b=createArchive({...options,records:[...records].reverse(),expectedInventory:[...expectedInventory].reverse()});assert.notDeepEqual(a,b);assert.equal(read(a).documentsDigest,read(b).documentsDigest);assert.notEqual(read(a).backupId,read(b).backupId);});
test('04 wrong key',()=>reject(()=>read(fresh(),{key:randomBytes(32)})));
test('05 invalid key size',()=>reject(()=>createArchive({...options,key:Buffer.alloc(31)})));
test('06 modified ciphertext',()=>{const a=fresh();a[a.length-1]^=1;reject(()=>read(a));});
test('07 modified header',()=>{const a=fresh();a[0]^=1;reject(()=>read(a));});
test('08 modified nonce',()=>{const a=fresh();a[Buffer.byteLength('FAMILY-SAFE-BACKUP-1\n')]^=1;reject(()=>read(a));});
test('09 truncated and trailing data',()=>{const a=fresh();reject(()=>read(a.subarray(0,a.length-1)));reject(()=>read(Buffer.concat([a,Buffer.from([0])])));});
test('10 wrong project, database, schema, source SHA',()=>{for(const changed of [{project:'other'},{database:'other'},{schema:2},{sourceSha:'b'.repeat(40)}])reject(()=>read(fresh(),{expectedIdentity:{...expectedIdentity,...changed}}));});
test('11 missing record and duplicate record',()=>{reject(()=>createArchive({...options,records:records.slice(1)}));reject(()=>createArchive({...options,records:[records[0],records[0],records[2]]}));});
test('12 independent inventory rejects missing/extra document and different field set',()=>{const a=fresh();reject(()=>read(a,{expectedInventory:expectedInventory.slice(1)}));reject(()=>read(a,{expectedInventory:[{...expectedInventory[0],fields:['a']},...expectedInventory.slice(1)]}));reject(()=>read(a,{expectedInventory:[...expectedInventory,{path:'gang/kalendarz',present:false,fields:[]}]}));});
test('13 absent expected document cannot become empty map',()=>reject(()=>createArchive({...options,records:[records[0],{...records[1],value:map()},records[2]]})));
test('14 unknown top-level field',()=>reject(()=>createArchive({...options,records:change(map(...main[1],['unexpected',['null']]))})));
test('15 exclude control collections, credentials, FCM and legacy pins',()=>{for(const path of ['gang_data/piny','fcm_tokens/device','labCoreCommandFence/actor','gang/online','gang/main/nested/doc','gang_data/logi'])reject(()=>createArchive({...options,expectedInventory:[{path,present:false,fields:[]}],records:[{path,value:null}]}));});
test('16 obvious nested secret keys and dangerous map keys rejected',()=>{for(const name of ['api_key','password','privateKey','PIN','refreshToken','__proto__','constructor'])reject(()=>createArchive({...options,records:change(single(map([name,['string','SYNTHETIC']])))}));});
test('17 duplicate map keys',()=>reject(()=>createArchive({...options,records:change(single(map(['x',['null']],['x',['null']])))})));
test('18 invalid typed values',()=>{for(const v of [['int','9223372036854775808'],['int','-9223372036854775809'],['int','01'],['double','NaN'],['bytes','!!'],['timestamp','0',1e9],['geo','7ff8000000000000','0000000000000000'],['ref','projects/x/databases/x/documents/odd'],['unknown'],['string','\ud800'],['array',Array(2)]])reject(()=>createArchive({...options,records:change(single(v))}));});
test('19 unknown format / duplicate inventory',()=>{reject(()=>createArchive({...options,expectedIdentity:{...expectedIdentity,other:true}}));reject(()=>createArchive({...options,expectedInventory:[expectedInventory[0],expectedInventory[0]]}));});
test('20 oversize document and archive input',()=>{reject(()=>createArchive({...options,records:change(single(['string','a'.repeat(1024*1024)]))}));reject(()=>read(Buffer.alloc(17*1024*1024)));});
test('21 excessive nested depth',()=>{let v=['null'];for(let i=0;i<32;i++)v=['array',[v]];reject(()=>createArchive({...options,records:change(single(v))}));});
test('22 invalid capture metadata',()=>{for(const c of [{...captureInfo,capturedAt:'2026-02-31T00:00:00.000Z'},{...captureInfo,boundary:''},{...captureInfo,other:true}])reject(()=>createArchive({...options,captureInfo:c}));});
test('23 forged valid authentication tag but false manifest digest, count, format, extra field or duplicate key',()=>{
 const a=fresh(),magic=Buffer.from('FAMILY-SAFE-BACKUP-1\n'),s=magic.length;
 const dec=createDecipheriv('aes-256-gcm',key,a.subarray(s,s+12));dec.setAAD(magic);dec.setAuthTag(a.subarray(s+12,s+28));const raw=Buffer.concat([dec.update(a.subarray(s+28)),dec.final()]).toString();
 for(const mod of [p=>({...p,count:999}),p=>({...p,documentsDigest:'0'.repeat(64)}),p=>({...p,format:2}),p=>({...p,extra:true})]){
  const nonce=randomBytes(12),c=createCipheriv('aes-256-gcm',key,nonce);c.setAAD(magic);const bytes=Buffer.concat([c.update(JSON.stringify(mod(JSON.parse(raw)))),c.final()]);reject(()=>read(Buffer.concat([magic,nonce,c.getAuthTag(),bytes])));
 }
 const nonce=randomBytes(12),c=createCipheriv('aes-256-gcm',key,nonce);c.setAAD(magic);const bytes=Buffer.concat([c.update(raw.replace('{"format":1,','{"format":1,"format":1,')),c.final()]);reject(()=>read(Buffer.concat([magic,nonce,c.getAuthTag(),bytes])));
});
test('24 no plaintext document paths/field names in encrypted archive',()=>{const a=fresh();assert.equal(a.includes(Buffer.from('gang/main')),false);assert.equal(a.includes(Buffer.from('Zażółć')),false);});
