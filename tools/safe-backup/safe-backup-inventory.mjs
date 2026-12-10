// INVENTORY & COVERAGE: synthetic loopback emulator only. No live project support.
import {captureSynthetic} from './safe-backup-capture.mjs';
const PROJECT='demo-family-safe-backup';
const ROOT='projects/'+PROJECT+'/databases/(default)/documents';
const fail=()=>{throw Error('INVENTORY_INVALID');};
const plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const exact=(v,ks)=>plain(v)&&Object.keys(v).length===ks.length&&ks.every(k=>Object.hasOwn(v,k));
const only=(v,ks)=>plain(v)&&Object.keys(v).every(k=>ks.includes(k));
const part=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(v)&&!/^__.*__$/.test(v);
const pathOK=p=>typeof p==='string'&&p.length<=1500&&p.split('/').length%2===0&&p.split('/').every(part);
const sortRows=rows=>[...rows].sort((a,b)=>a.path<b.path?-1:a.path>b.path?1:0);
const snap=t=>typeof t==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/.test(t)&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString().slice(0,19)===t.slice(0,19);
const idOK=v=>exact(v,['project','database','schema','sourceSha'])&&v.project===PROJECT&&v.database==='(default)'&&v.schema===1&&typeof v.sourceSha==='string'&&/^[a-f0-9]{40}$/.test(v.sourceSha);
function disposition(path){
 if(/^(?:gang\/(?:main|event|historia|kalendarz|porownanie|porownanie_sezony|porownanie_sezon_[A-Za-z0-9_-]+)|gang_data\/(?:chat|taktyka)|gang_backupy\/[A-Za-z0-9_-]+)$/.test(path))return 'business';
 if(/^(?:gang_data\/piny|gang\/online|fcm_tokens\/[A-Za-z0-9_-]+)$/.test(path))return 'excluded';
 // Audit, notifications, unknown and nested paths require an explicit future policy.
 return 'quarantine';
}
// Metadata-only traversal of all roots and descendants, including missing parents.
// Injected read transport is a test seam, not an authority or production adapter.
export async function discoverSynthetic({readTime,read,pageSize=2}){
 if(!snap(readTime)||typeof read!=='function'||!Number.isInteger(pageSize)||pageSize<1||pageSize>100)fail();
 let calls=0;const rows=new Map();
 async function pages(kind,path,field){
  let token;const seen=new Set(),out=[];
  do{
   if(++calls>1500)fail();
   const r=await read({kind,path,readTime,pageSize,pageToken:token});
   if(!only(r,[field,'nextPageToken'])||(Object.hasOwn(r,field)&&!Array.isArray(r[field])))fail();
   out.push(...(r[field]||[]));if(out.length>500)fail();
   token=r.nextPageToken;
   if(token!==undefined&&token!==''&&(typeof token!=='string'||token.length>8192||seen.has(token)))fail();
   if(token)seen.add(token);
  }while(token);
  return out;
 }
 async function visit(parent,depth){
  if(depth>10)fail();
  const ids=await pages('collections',parent,'collectionIds');
  if(!ids.every(part)||new Set(ids).size!==ids.length)fail();
  for(const id of ids){
   const collection=parent?parent+'/'+id:id;
   const docs=await pages('documents',collection,'documents');
   for(const d of docs){
    if(!only(d,['name','createTime','updateTime','fields'])||typeof d.name!=='string'||!d.name.startsWith(ROOT+'/'+collection+'/'))fail();
    const path=d.name.slice(ROOT.length+1),tail=path.slice(collection.length+1);
    if(!pathOK(path)||!part(tail)||rows.has(path)||rows.size>=500)fail();
    // List requests use a field mask. Never accept or log field contents here.
    if(Object.hasOwn(d,'fields')&&(!plain(d.fields)||Object.keys(d.fields).length))fail();
    const present=Object.hasOwn(d,'createTime')||Object.hasOwn(d,'updateTime');
    if(present&&(!snap(d.createTime)||!snap(d.updateTime)))fail();
    rows.set(path,{path,present});
    await visit(path,depth+1);
   }
  }
 }
 await visit('',0);
 return sortRows([...rows.values()]);
}
// Synthetic reviewed schemas use exact maps and homogeneous arrays.
// No generic pass-through of nested arbitrary fields or JSON-in-string decoding.
function checkFields(fields,schema,depth=0){
 if(depth>20||!plain(fields)||!plain(schema)||!exact(fields,Object.keys(schema)))fail();
 for(const [k,s] of Object.entries(schema)){
  if(!part(k)||/(password|secret|token|apikey|privatekey|credential|^pin(?:y)?$)/i.test(k.replace(/_/g,'')))fail();
  checkValue(fields[k],s,depth+1);
 }
}
function checkValue(v,s,depth){
 if(depth>20||!plain(v)||Object.keys(v).length!==1)fail();
 if(s==='string'){if(typeof v.stringValue!=='string'||v.stringValue.length>10000)fail();return;}
 if(s==='int'){if(typeof v.integerValue!=='string')fail();return;}
 if(s==='bool'){if(typeof v.booleanValue!=='boolean')fail();return;}
 if(s==='null'){if(!exact(v,['nullValue'])||v.nullValue!==null)fail();return;}
 if(exact(s,['map'])&&exact(v,['mapValue'])&&only(v.mapValue,['fields'])){checkFields(v.mapValue.fields??{},s.map,depth);return;}
 if(exact(s,['array'])&&exact(v,['arrayValue'])&&only(v.arrayValue,['values'])&&(!Object.hasOwn(v.arrayValue,'values')||Array.isArray(v.arrayValue.values))){const a=v.arrayValue.values||[];if(a.length>10000)fail();for(const x of a)checkValue(x,s.array,depth+1);return;}
 fail();
}
// Plan must be independently specified; do not generate it from discovered documents.
export function compareCoverage(discovered,plan){
 if(!Array.isArray(discovered)||!Array.isArray(plan)||!plan.length||plan.length>500||discovered.length>500)fail();
 const expected=new Map(),actual=new Map(),business=[];
 for(const p of plan){
  if(!exact(p,['path','present','disposition','schema'])||!pathOK(p.path)||typeof p.present!=='boolean'||expected.has(p.path)||p.disposition!==disposition(p.path)||p.disposition==='quarantine')fail();
  if(p.disposition==='excluded'&&p.schema!==null)fail();
  if(p.disposition==='business'&&((p.present&&!plain(p.schema))||(!p.present&&p.schema!==null)))fail();
  expected.set(p.path,p);
  if(p.disposition==='business')business.push({path:p.path,present:p.present,fields:p.present?Object.keys(p.schema).sort():[]});
 }
 for(const d of discovered){
  if(!exact(d,['path','present'])||!pathOK(d.path)||typeof d.present!=='boolean'||actual.has(d.path))fail();
  actual.set(d.path,d);
  if(!expected.has(d.path)||disposition(d.path)==='quarantine'||!d.present||expected.get(d.path).present!==true)fail();
 }
 for(const p of expected.values())if(p.present!==actual.has(p.path))fail();
 if(!business.length)fail();
 return sortRows(business);
}
// readTime is passed unchanged to every discovery call and batchGet.
// Real caller below is fixed loopback; a synthetic injected seam cannot prove database completeness.
export async function captureCoveredSynthetic({key,expectedIdentity,plan,readTime,read,pageSize}){
 if(!idOK(expectedIdentity))fail();
 const discovered=await discoverSynthetic({readTime,read,pageSize});
 const expectedInventory=compareCoverage(discovered,plan);
 const responses=await read({kind:'batch',paths:expectedInventory.map(d=>d.path),readTime});
 if(!Array.isArray(responses)||responses.length!==expectedInventory.length)fail();
 const schemas=new Map(plan.map(p=>[p.path,p]));
 for(const r of responses){
  if(Object.hasOwn(r,'found')){
   if(typeof r.found?.name!=='string'||!r.found.name.startsWith(ROOT+'/'))fail();
   const p=schemas.get(r.found.name.slice(ROOT.length+1));
   if(!p||p.disposition!=='business'||!p.present)fail();
   checkFields(r.found.fields??{},p.schema);
  }
 }
 const archive=captureSynthetic({key,expectedIdentity,expectedInventory,readTime,responses});
 return {archive,expectedInventory,counts:{business:expectedInventory.filter(d=>d.present).length,absent:expectedInventory.filter(d=>!d.present).length,excluded:plan.filter(d=>d.disposition==='excluded'&&d.present).length}};
}
const enc=p=>p.split('/').map(encodeURIComponent).join('/');
// No configurable host/project/credentials or arbitrary URLs.
export async function readLoopback(request){
 if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8080'||!snap(request.readTime))fail();
 const base='http://127.0.0.1:8080/v1/'+ROOT;
 const {kind,path,pageSize,pageToken,readTime,paths}=request;
 let url,body;
 if(kind==='collections'){
  if(path!==''&&!pathOK(path))fail();
  url=base+(path?'/'+enc(path):'')+':listCollectionIds';
  body={pageSize,readTime,...(pageToken?{pageToken}:{})};
 }else if(kind==='documents'){
  if(typeof path!=='string'||path.split('/').length%2!==1||!path.split('/').every(part))fail();
  const q=new URLSearchParams({pageSize:String(pageSize),readTime,showMissing:'true','mask.fieldPaths':'familyBackupInventoryMarker',...(pageToken?{pageToken}:{})});
  url=base+'/'+enc(path)+'?'+q;
 }else if(kind==='batch'){
  if(!Array.isArray(paths)||!paths.length||paths.length>500||!paths.every(pathOK)||!paths.every(p=>disposition(p)==='business'))fail();
  url=base+':batchGet';body={documents:paths.map(p=>ROOT+'/'+p),readTime};
 }else fail();
 const r=await fetch(url,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer owner'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok){
  // Synthetic service errors only: do not log document names, values or response bodies.
  let category='OTHER';
  try{const x=await r.json();const m=String(x.error?.message??'');
   const known=[['READ_TIME',/read.?time|historical|timestamp/i],['SHOW_MISSING',/show.?missing|missing documents/i],['MASK',/mask|field.?path/i],['PAGINATION',/page.?token|page.?size/i],['UNIMPLEMENTED',/not implemented|unsupported/i],['ROUTE',/route|not found|unknown method/i]];
   category=known.filter(([,re])=>re.test(m)).map(([k])=>k).join('_')||'OTHER';
  }catch{}
  throw Error('INVENTORY_HTTP_'+kind+'_'+r.status+'_'+category);
 }
 const raw=await r.text();if(Buffer.byteLength(raw)>16*1024*1024)fail();
 try{return JSON.parse(raw);}catch{fail();}
}
