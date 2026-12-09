// SECURE CORE 1.0: offline staging and coherent server reads, never a public write endpoint.
import {isDeepStrictEqual} from 'node:util';
import {projectCollectionCore,rosterLinks,checkProjectionSize} from './collection-projection.mjs';
import {projectExchangeCore} from './exchange-projection.mjs';
import {projectBattleCore} from './battle-projection.mjs';
export const DOMAINS=Object.freeze(['collections','event','round','history','battles','archive','aliases','metadata','bindings']);
const viewDomains=Object.freeze({collections:'collections',event:'event',round:'round',history:'history',battles:'battles',archive:'archive',aliases:'aliases',roundAudit:'round',historyAudit:'history'});
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const fail=code=>{throw Error(code);};
const positive=n=>Number.isSafeInteger(n)&&n>0;
const exact=(v,keys)=>plain(v)&&Object.keys(v).length===keys.length&&keys.every(k=>own(v,k));
const take=(v,keys)=>Object.fromEntries(keys.filter(k=>own(v,k)).map(k=>[k,v[k]]));
const uidOk=v=>typeof v==='string'&&v.length>0&&v.length<=128&&!v.includes('/')&&!['.','..','__proto__','constructor','prototype'].includes(v)&&!/^__.*__$/.test(v);
function revisionMap(v){
 if(!plain(v)||Object.entries(v).some(([k,n])=>!k||['__proto__','constructor','prototype'].includes(k)||!Number.isSafeInteger(n)||n<0))fail('core-schema-review');
}
export function prepareCore(input){
 if(!exact(input,['main','event','historyDoc','bindings']))fail('core-schema-review');
 const {main,event,historyDoc,bindings}=input;
 const c=projectCollectionCore(main,event);
 const e=projectExchangeCore(own(main,'aktywnaWymiana')?main.aktywnaWymiana:null,historyDoc);
 const b=projectBattleCore(take(main,['walki','walkiAliasy','archiwumWalk']));
 if(own(main,'_rev'))revisionMap(main._rev);
 if(event!==null&&own(event,'_rev'))revisionMap(event._rev);
 const links=rosterLinks(c.core.czlonkowie,bindings);
 if(links.some(l=>!uidOk(l.uid)))fail('invalid-roster-link');
 const sources={
  collections:take(main,['czlonkowie','talie','posiadane','duplikaty']),
  event:event===null?null:take(event,['talieEvent','posiadaneEvent','duplikatyEvent','eventEpoch']),
  round:take(main,['aktywnaWymiana']),
  history:historyDoc,
  battles:take(main,['walki']),
  archive:take(main,['archiwumWalk']),
  aliases:take(main,['walkiAliasy']),
  metadata:{main:take(main,['_rev']),event:event===null?null:take(event,['_rev'])},
  bindings:{bindings,links}
 };
 const views={collections:c.core,event:{present:c.eventCore!==null,...(c.eventCore||{})},
  round:{present:own(main,'aktywnaWymiana'),active:e.active},history:{history:e.history},
  battles:b.current,archive:b.archive,aliases:b.aliases,
  roundAudit:{audit:e.activeAudit},historyAudit:{audit:e.historyAudit}};
 return {sources,views};
}
// Exact reconstruction for private migration verification; never a member response.
export function reconstructCore(sources){
 if(!exact(sources,DOMAINS))fail('core-unavailable');
 const s=sources;
 return {main:{...s.collections,...s.round,...s.battles,...s.archive,...s.aliases,...s.metadata.main},
  event:s.event===null?null:{...s.event,...s.metadata.event},historyDoc:s.history,bindings:s.bindings.bindings};
}
export function validateManifest(m){
 if(!exact(m,['schema','revision','versions'])||m.schema!==1||!positive(m.revision)||!exact(m.versions,DOMAINS)||Object.values(m.versions).some(n=>!positive(n)||n>m.revision))fail('core-unavailable');
 return m;
}
export function planCoreCommit(previous,prepared){
 const old=previous?.manifest;
 if(old)validateManifest(old);
 const changed=DOMAINS.filter(d=>!old||!isDeepStrictEqual(previous.sources[d],prepared.sources[d]));
 if(old&&!changed.length)return {manifest:old,writes:[]};
 const revision=(old?.revision??0)+1;
 if(!positive(revision))fail('invalid-revision');
 const versions=Object.fromEntries(DOMAINS.map(d=>[d,changed.includes(d)?revision:old.versions[d]]));
 const manifest={schema:1,revision,versions};
 const writes=[{path:'labSecureCoreControl/current',data:manifest},
  ...changed.map(d=>({path:'labSecureCoreSource/'+d,data:{revision:versions[d],value:prepared.sources[d]}})),
  ...Object.entries(viewDomains).filter(([,d])=>changed.includes(d)).map(([name,d])=>({path:'labSecureCoreView/'+name,data:{revision:versions[d],value:prepared.views[name]}}))];
 let bytes=0;
 for(const w of writes){checkProjectionSize(w.data);bytes+=Buffer.byteLength(JSON.stringify(w.data));}
 // Lab request budget, not an encoded Firestore limit or live cost measurement.
 if(bytes>4*1024*1024)fail('projection-size-review');
 return {manifest,writes};
}
const viewRoles=Object.freeze({collections:['admin','deputy','member'],event:['admin','deputy','member'],round:['admin','deputy','member'],history:['admin','deputy','member'],battles:['admin','deputy','member'],archive:['admin','deputy','member'],aliases:['admin','deputy'],roundAudit:['admin'],historyAudit:['admin']});
export const DEFAULT_CORE_VIEWS=Object.freeze(['collections','event','round','history','battles']);
export function authorizeCoreViews(role,views){
 if(!Array.isArray(views)||!views.length||views.length>Object.keys(viewDomains).length||new Set(views).size!==views.length||views.some(k=>typeof k!=='string'||!own(viewRoles,k)))fail('invalid-command');
 if(views.some(k=>!viewRoles[k].includes(role)))fail('forbidden');
 return views;
}
export function requireCoreDocument(doc,revision){
 if(!exact(doc,['revision','value'])||doc.revision!==revision)fail('core-unavailable');
 return doc.value;
}
export async function readCoreViews(tx,db,role,views){
 authorizeCoreViews(role,views);
 const manifest=validateManifest((await tx.get(db.doc('labSecureCoreControl/current'))).data());
 const values={};
 for(const name of views)values[name]=requireCoreDocument((await tx.get(db.doc('labSecureCoreView/'+name))).data(),manifest.versions[viewDomains[name]]);
 // Do not return private source, UID map, legacy revisions or unrelated role views.
 return {revision:manifest.revision,views:values};
}
export async function stageCore(tx,db,prepared,expectedRevision,validateLinks){
 const ref=db.doc('labSecureCoreControl/current'),snap=await tx.get(ref);
 const manifest=snap.exists?validateManifest(snap.data()):null;
 if((manifest?.revision??0)!==expectedRevision)fail('stale-projection');
 const sources={};
 if(manifest){
  for(const d of DOMAINS)sources[d]=requireCoreDocument((await tx.get(db.doc('labSecureCoreSource/'+d))).data(),manifest.versions[d]);
  const reconstructed=prepareCore(reconstructCore(sources));
  if(!isDeepStrictEqual(reconstructed.sources,sources))fail('core-unavailable');
  for(const [name,d] of Object.entries(viewDomains)){
   const current=requireCoreDocument((await tx.get(db.doc('labSecureCoreView/'+name))).data(),manifest.versions[d]);
   if(!isDeepStrictEqual(current,reconstructed.views[name]))fail('core-unavailable');
  }
 }
 await validateLinks(tx,prepared.sources.bindings.bindings);
 const plan=planCoreCommit(manifest?{manifest,sources}:null,prepared);
 for(const w of plan.writes){
  // Bootstrap never overwrites orphan state from an interrupted/foreign import.
  if(!manifest)tx.create(db.doc(w.path),w.data);
  else tx.set(db.doc(w.path),w.data);
 }
 return {revision:plan.manifest.revision,changed:plan.writes.length};
}
