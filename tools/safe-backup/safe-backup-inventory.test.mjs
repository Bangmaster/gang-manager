import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {discoverSynthetic,compareCoverage,captureCoveredSynthetic} from './safe-backup-inventory.mjs';
import {openArchive} from './safe-backup-core.mjs';
const root='projects/demo-family-safe-backup/databases/(default)/documents/',readTime='2026-12-10T09:00:00.123456Z';
const key=randomBytes(32),expectedIdentity={project:'demo-family-safe-backup',database:'(default)',schema:1,sourceSha:'a'.repeat(40)};
const plan=[{path:'gang/main',present:true,disposition:'business',schema:{members:{array:{map:{name:'string',level:'int'}}}}},{path:'gang/event',present:false,disposition:'business',schema:null},{path:'gang_data/piny',present:true,disposition:'excluded',schema:null}];
const metadata=path=>({name:root+path,createTime:readTime,updateTime:readTime});
const found={found:{...metadata('gang/main'),fields:{members:{arrayValue:{values:[{mapValue:{fields:{name:{stringValue:'Synthetic'},level:{integerValue:'10'}}}}]}}}},readTime};
const missing={missing:root+'gang/event',readTime};
function fixture(overrides={}){
 const calls=[];
 const read=async r=>{
  calls.push(r);assert.equal(r.readTime,readTime);
  const k=r.kind+':'+(r.path??'');
  if(Object.hasOwn(overrides,k))return typeof overrides[k]==='function'?overrides[k](r):overrides[k];
  if(k==='collections:')return r.pageToken?{collectionIds:['gang_data']}:{collectionIds:['gang'],nextPageToken:'next'};
  if(k==='documents:gang')return {documents:[metadata('gang/main')]};
  if(k==='documents:gang_data')return {documents:[metadata('gang_data/piny')]};
  if(r.kind==='collections')return {};
  if(r.kind==='batch'){assert.deepEqual(r.paths,['gang/event','gang/main']);return [found,missing];}
  throw Error('unexpected fixture call');
 };return {read,calls};
}
const capture=(f,extra={})=>captureCoveredSynthetic({key,expectedIdentity,plan,readTime,read:f.read,pageSize:1,...extra});
const reject=p=>assert.rejects(p,/INVENTORY_INVALID|SAFE_BACKUP_INVALID|CAPTURE_INVALID/);
test('01 all pages and every discovered document traversed',async()=>{const f=fixture();assert.deepEqual(await discoverSynthetic({readTime,read:f.read,pageSize:1}),[{path:'gang/main',present:true},{path:'gang_data/piny',present:true}]);assert.equal(f.calls.filter(r=>r.path===''&&r.kind==='collections').length,2);assert.ok(f.calls.some(r=>r.path==='gang_data/piny'&&r.kind==='collections'));});
test('02 independent plan, no excluded payload fetched, archive matches',async()=>{const f=fixture(),r=await capture(f);assert.deepEqual(r.counts,{business:1,absent:1,excluded:1});const p=openArchive({key,expectedIdentity,expectedInventory:r.expectedInventory,archive:r.archive});assert.deepEqual(p.documents.map(d=>d.path),['gang/event','gang/main']);assert.ok(f.calls.filter(r=>r.kind==='batch').every(r=>!r.paths.includes('gang_data/piny')));});
test('03 unexpected root blocks before content read',async()=>{const f=fixture({'collections:':{collectionIds:['gang','gang_data','unknown']},'documents:unknown':{documents:[metadata('unknown/item')]}});await reject(capture(f));assert.equal(f.calls.some(r=>r.kind==='batch'),false);});
test('04 orphan descendant detected and blocks even under absent parent',async()=>{const f=fixture({'documents:gang':{documents:[metadata('gang/main'),{name:root+'gang/orphan'}]},'collections:gang/orphan':{collectionIds:['children']},'documents:gang/orphan/children':{documents:[metadata('gang/orphan/children/item')]}});const d=await discoverSynthetic({readTime,read:f.read});assert.ok(d.some(x=>x.path==='gang/orphan'&&!x.present));assert.ok(d.some(x=>x.path==='gang/orphan/children/item'&&x.present));await reject(capture(f));assert.equal(f.calls.some(r=>r.kind==='batch'),false);});
test('05 known excluded paths cannot be promoted to business',()=>{assert.throws(()=>compareCoverage([{path:'gang_data/piny',present:true}],[{path:'gang_data/piny',present:true,disposition:'business',schema:{}}]),/INVENTORY_INVALID/);});
test('06 quarantine paths cannot be declared excluded',()=>{assert.throws(()=>compareCoverage([{path:'gang/logi',present:true}],[{path:'gang/logi',present:true,disposition:'excluded',schema:null}]),/INVENTORY_INVALID/);});
test('07 missing expected document and incorrect presence rejected',async()=>{await reject(capture(fixture({'documents:gang':{}})));await reject(capture(fixture({'documents:gang':{documents:[metadata('gang/main'),metadata('gang/event')]}})));});
test('08 duplicate documents and looping page tokens rejected',async()=>{await reject(capture(fixture({'documents:gang':{documents:[metadata('gang/main'),metadata('gang/main')]}})));await reject(capture(fixture({'collections:':{collectionIds:['gang'],nextPageToken:'repeat'}})));});
test('09 metadata unexpectedly contains fields, stop without exporting',async()=>{await reject(capture(fixture({'documents:gang_data':{documents:[{...metadata('gang_data/piny'),fields:{pin:{stringValue:'SYNTHETIC'}}}]}})));});
test('10 nested unknown field rejected, including sensitive field',async()=>{for(const k of ['unexpected','password']){const d=structuredClone(found);d.found.fields.members.arrayValue.values[0].mapValue.fields[k]={stringValue:'SYNTHETIC'};await reject(capture(fixture({'batch:':[d,missing]})));}});
test('11 reviewed schema cannot authorize sensitive nested field',async()=>{const bad=structuredClone(plan);bad[0].schema.members.array.map.password='string';const d=structuredClone(found);d.found.fields.members.arrayValue.values[0].mapValue.fields.password={stringValue:'SYNTHETIC'};await reject(capture(fixture({'batch:':[d,missing]}),{plan:bad}));});
test('12 wrong identity, wrong snapshot, malformed path and fields',async()=>{await reject(capture(fixture(),{expectedIdentity:{...expectedIdentity,project:'real-project'}}));await reject(capture(fixture({'batch:':[found,{...missing,readTime:'2026-12-10T09:00:00.123457Z'}]})));await reject(capture(fixture({'documents:gang':{documents:[metadata('gang/main/nested/item')]}})));await reject(capture(fixture(),{readTime:'2026-02-31T00:00:00Z'}));});
test('13 transport errors never produce archive',async()=>{const f=fixture({'documents:gang':()=>{throw Error('offline');}});await assert.rejects(capture(f),/offline/);assert.equal(f.calls.some(r=>r.kind==='batch'),false);});
