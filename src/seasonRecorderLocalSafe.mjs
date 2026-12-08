// LOCAL SAFE: isolated synthetic IndexedDB laboratory. No network or production data.
import {demoDay} from './seasonRecorderPreview.mjs';
import {recordBytes} from './seasonRecorder.mjs';
export const LOCAL_DB='family-recorder-local-safe-demo-v1';
export const LOCAL_COUNT=32,LOCAL_BYTES=512*1024;
const TOTAL=9.5*1024*1024,MAX_RECORD=64*1024,MAX_SLOTS=93;
const fail=m=>{throw new Error('LOCAL SAFE: '+m);};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const size=x=>new TextEncoder().encode(JSON.stringify(x)).length;
// Cache only canonical strings from the fixed synthetic generator, never stored user input.
// A copy returned to callers cannot mutate the canonical fixture.
const canonical=new Map();
function fixtureText(slot){
 if(!Number.isInteger(slot)||slot<0||slot>=MAX_SLOTS)fail('nieprawidłowy identyfikator demo');
 if(!canonical.has(slot)){
  const day=Math.floor(slot/3);
  demoDay(day).forEach((record,i)=>{const index=day*3+i;canonical.set(index,JSON.stringify({slot:index,record}));});
 }
 return canonical.get(slot);
}
export function fixture(slot){return JSON.parse(fixtureText(slot));}
export function emptyLocal(){return {version:1,pending:[],receipts:[]};}
export function verifyLocal(s){
 if(!s||s.version!==1||!Array.isArray(s.pending)||!Array.isArray(s.receipts)||Object.keys(s).length!==3||s.pending.length>LOCAL_COUNT||s.receipts.length>MAX_SLOTS)fail('nieprawidłowy magazyn; nie nadpisano');
 for(const list of [s.pending,s.receipts]){
  const ids=new Set();
  for(const entry of list){
   if(!entry||JSON.stringify(entry)!==fixtureText(entry.slot)||ids.has(entry.slot)||recordBytes(entry.record)>MAX_RECORD)fail('uszkodzony lub obcy rekord; nie nadpisano');
   ids.add(entry.slot);
  }
 }
 if(size(s.pending)>LOCAL_BYTES||size(s)>TOTAL)fail('przekroczony budżet');
 return s;
}
export function localView(s){
 verifyLocal(s);
 return {pending:s.pending.length,receipts:s.receipts.length,bytes:size(s.pending),totalBytes:size(s),pendingSlots:s.pending.map(x=>x.slot),receiptSlots:s.receipts.map(x=>x.slot)};
}
// Atomic pure transition, no input mutation. Fixture receipt is NOT server evidence.
export function localStep(raw,action,slot){
 const s=verifyLocal(raw);
 const next={version:1,pending:[...s.pending],receipts:[...s.receipts]};
 let status;
 if(action==='stage'){
  const item=fixture(slot);
  if(s.pending.some(x=>x.slot===slot))status='already-pending';
  else if(s.receipts.some(x=>x.slot===slot))status='already-received';
  else if(s.pending.length>=LOCAL_COUNT||size([...s.pending,item])>LOCAL_BYTES||size({...s,pending:[...s.pending,item]})>TOTAL)status='limit';
  else {next.pending.push(item);status='queued';}
 }else if(action==='lost-ack'||action==='recover'){
  const selected=s.pending.slice(0,action==='lost-ack'?1:3);
  const statuses=[];
  for(const entry of selected){
   if(next.receipts.some(x=>x.slot===entry.slot))statuses.push('duplicate');
   else {next.receipts.push(entry);statuses.push('created');}
   if(action==='recover')next.pending=next.pending.filter(x=>x.slot!==entry.slot);
  }
  if(size(next)>TOTAL)return {state:s,status:'limit',view:localView(s)};
  status=selected.length?(action==='lost-ack'?'ack-lost: ':'recovered: ')+statuses.join(', '):'empty';
 }else fail('nieznana operacja');
 return {state:verifyLocal(next),status,view:localView(next)};
}
function openDatabase(){
 return new Promise((resolve,reject)=>{
  let abandoned=false,req;
  try{req=window.indexedDB.open(LOCAL_DB,1);}catch(e){reject(e);return;}
  req.onupgradeneeded=()=>{req.result.createObjectStore('lab');};
  req.onerror=()=>reject(req.error||Error('IndexedDB niedostępne'));
  req.onblocked=()=>{abandoned=true;reject(Error('IndexedDB zablokowane przez inną kartę'));};
  req.onsuccess=()=>{const db=req.result;if(abandoned){db.close();return;}db.onversionchange=()=>db.close();resolve(db);};
 });
}
export async function localTransaction(action='read',slot){
 const db=await openDatabase();
 try{return await new Promise((resolve,reject)=>{
  let tx,output,problem;
  const mode=action==='read'?'readonly':'readwrite';
  try{
   if(mode==='readwrite'){try{tx=db.transaction('lab',mode,{durability:'strict'});}catch(e){if(!(e instanceof TypeError))throw e;tx=db.transaction('lab',mode);}}
   else tx=db.transaction('lab',mode);
  }catch(e){reject(e);return;}
  tx.oncomplete=()=>resolve(output);
  tx.onabort=()=>reject(problem||tx.error||Error('Transakcja przerwana'));
  const store=tx.objectStore('lab'),req=store.get('state');
  req.onsuccess=()=>{
   try{
    const previous=req.result===undefined?emptyLocal():req.result;
    if(action==='read')output={status:'read',view:localView(previous)};
    else {
     const next=localStep(previous,action,slot);
     if(!same(previous,next.state))store.put(next.state,'state');
     output={status:next.status,view:next.view};
    }
   }catch(e){problem=e;tx.abort();}
  };
 });}finally{db.close();}
}
