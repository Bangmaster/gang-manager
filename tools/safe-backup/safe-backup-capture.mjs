// Synthetic REST-response adapter and local verified archive publication. No network or DB writes.
import { createHash, randomUUID } from 'node:crypto';
import { open, link, unlink, lstat } from 'node:fs/promises';
import { constants } from 'node:fs';
import { join, isAbsolute } from 'node:path';
import { createArchive, openArchive } from './safe-backup-core.mjs';
const fail=()=>{throw Error('CAPTURE_INVALID');};
const plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const exact=(v,ks)=>plain(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const only=(v,ks)=>plain(v)&&Object.keys(v).every(k=>ks.includes(k));
const MAX=16*1024*1024+100;
function time(v){
 const m=typeof v==='string'&&/^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(v);
 if(!m)fail(); const ms=Date.parse(m[1]+'Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,19)!==m[1])fail();
 return [String(ms/1000),Number((m[2]||'').padEnd(9,'0'))];
}
const timeKey=v=>JSON.stringify(time(v));
function hex(v){
 if(typeof v!=='number'){if(v==='NaN')v=NaN;else if(v==='Infinity')v=Infinity;else if(v==='-Infinity')v=-Infinity;else fail();}
 const b=Buffer.alloc(8);b.writeDoubleBE(v);return b.toString('hex');
}
function fields(v,depth,budget){if(!plain(v))fail();return ['map',Object.entries(v).map(([k,x])=>[k,typed(x,depth+1,budget)])];}
function typed(v,depth,budget){
 if(depth>30||++budget.n>100000||!plain(v)||Object.keys(v).length!==1)fail();
 const [k,x]=Object.entries(v)[0];
 switch(k){
 case 'nullValue':if(x!==null)fail();return ['null'];
 case 'booleanValue':return ['bool',x];
 case 'stringValue':return ['string',x];
 case 'integerValue':return ['int',x];
 case 'doubleValue':return ['double',hex(x)];
 case 'timestampValue':return ['timestamp',...time(x)];
 case 'bytesValue':return ['bytes',x];
 case 'referenceValue':return ['ref',x];
 case 'geoPointValue':{if(!only(x,['latitude','longitude']))fail();const a=Object.hasOwn(x,'latitude')?x.latitude:0,b=Object.hasOwn(x,'longitude')?x.longitude:0;if(!Number.isFinite(a)||!Number.isFinite(b))fail();return ['geo',hex(a),hex(b)];}
 case 'arrayValue':if(!only(x,['values'])||(Object.hasOwn(x,'values')&&!Array.isArray(x.values)))fail();return ['array',Array.from(x.values??[],z=>typed(z,depth+1,budget))];
 case 'mapValue':if(!only(x,['fields']))fail();return fields(Object.hasOwn(x,'fields')?x.fields:{},depth,budget);
 default:fail();
 }
}
// Caller supplies an independently reviewed inventory and explicit common snapshot time.
// This validates response shape, not database completeness, trusted time or write freeze.
export function captureSynthetic({key,expectedIdentity,expectedInventory,readTime,responses}){
 if(!/^demo-[a-z0-9-]+$/.test(expectedIdentity?.project)||expectedIdentity.database!=='(default)'||!Array.isArray(expectedInventory)||expectedInventory.length>10000||!Array.isArray(responses)||responses.length!==expectedInventory.length)fail();
 const boundary=timeKey(readTime);if(time(readTime)[1]%1000!==0)fail();const prefix='projects/'+expectedIdentity.project+'/databases/(default)/documents/';
 const records=responses.map(r=>{
  if(!plain(r)||timeKey(r.readTime)!==boundary)fail();
  if(exact(r,['missing','readTime'])&&typeof r.missing==='string'&&r.missing.startsWith(prefix))return {path:r.missing.slice(prefix.length),value:null};
  if(!exact(r,['found','readTime'])||!only(r.found,['name','fields','createTime','updateTime'])||typeof r.found.name!=='string'||!r.found.name.startsWith(prefix))fail();
  const d=r.found;for(const k of ['createTime','updateTime'])if(Object.hasOwn(d,k)){const [sec,nano]=time(d[k]),[rs,rn]=time(readTime);if(Number(sec)>Number(rs)||(sec===rs&&nano>rn))fail();}
  return {path:d.name.slice(prefix.length),value:fields(Object.hasOwn(d,'fields')?d.fields:{},0,{n:0})};
 });
 return createArchive({key,expectedIdentity,expectedInventory,records,captureInfo:{capturedAt:new Date(readTime).toISOString(),boundary:readTime}});
}
async function readVerified(path,options,expected){
 const f=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{const s=await f.stat();if(!s.isFile()||s.size!==expected.length||s.size>MAX)fail();const b=await f.readFile();if(!b.equals(expected))fail();return openArchive({...options,archive:b});}finally{await f.close();}
}
// Linux/POSIX lab only, caller-controlled private existing directory. Never overwrite.
export async function publishVerified({directory,name,archive,key,expectedIdentity,expectedInventory}){
 if(process.platform!=='linux'||typeof directory!=='string'||!isAbsolute(directory)||typeof name!=='string'||!/^family-[a-zA-Z0-9-]{1,100}\.safe$/.test(name)||!Buffer.isBuffer(archive)||archive.length>MAX||!Buffer.isBuffer(key)||key.length!==32)fail();
 const s=await lstat(directory);if(!s.isDirectory()||s.uid!==process.getuid()||(s.mode&0o077)!==0)fail();
 const options={key:Buffer.from(key),expectedIdentity,expectedInventory};const bytes=Buffer.from(archive);
 const verified=openArchive({...options,archive:bytes});
 const tmp=join(directory,'.partial-'+randomUUID()),dest=join(directory,name);
 const dir=await open(directory,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
 let made=false,linked=false;
 try{
  const f=await open(tmp,'wx',0o600);made=true;
  try{await f.writeFile(bytes);await f.sync();}finally{await f.close();}
  await readVerified(tmp,options,bytes);
  await link(tmp,dest);linked=true;
  await readVerified(dest,options,bytes);
  await unlink(tmp);made=false;await dir.sync();
  return {status:'VERIFIED_LOCAL',backupId:verified.backupId,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length};
 }catch(e){if(made)await unlink(tmp).catch(()=>{});if(linked)throw Error('PUBLICATION_UNCERTAIN');throw e;}
 finally{await dir.close();options.key.fill(0);}
}
