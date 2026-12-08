// EMULATOR ONLY — no real files, provider URLs, or external traffic.
import {createHash} from 'node:crypto';
export const CHUNK_BYTES=1024*1024,MAX_UPLOAD=64*CHUNK_BYTES,UPLOAD_TTL=30*60*1000;
export const UPLOAD_BUDGET=Object.freeze({actor:2,global:4});
const invalid=()=>{throw Error('invalid-command');};
const exact=(x,keys)=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const id=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{16,80}$/.test(x);
export function validateUpload(b){
 if(!b||typeof b!=='object')invalid();
 if(b.action==='init'){
  if(!exact(b,['action','requestId','mimeType','fileSize','displayName'])||!id(b.requestId)||!['video/mp4','video/webm','video/quicktime'].includes(b.mimeType)||!Number.isSafeInteger(b.fileSize)||b.fileSize<1||b.fileSize>MAX_UPLOAD||typeof b.displayName!=='string'||!b.displayName.trim()||Buffer.byteLength(b.displayName)>200)invalid();
  return b;
 }
 if(b.action==='status'||b.action==='cancel'){
  if(!exact(b,['action','handle'])||!id(b.handle))invalid();
  return b;
 }
 if(b.action!=='chunk'||!exact(b,['action','handle','chunkData','chunkOffset','chunkSize','isLast'])||!id(b.handle)||!Number.isSafeInteger(b.chunkOffset)||b.chunkOffset<0||b.chunkOffset>=MAX_UPLOAD||b.chunkOffset%CHUNK_BYTES!==0||!Number.isSafeInteger(b.chunkSize)||b.chunkSize<1||b.chunkSize>CHUNK_BYTES||typeof b.isLast!=='boolean'||typeof b.chunkData!=='string'||b.chunkData.length>Math.ceil(CHUNK_BYTES/3)*4||b.chunkData.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(b.chunkData))invalid();
 const bytes=Buffer.from(b.chunkData,'base64');
 if(bytes.length!==b.chunkSize||bytes.toString('base64')!==b.chunkData)invalid();
 const {chunkData,...fields}=b;
 return {...fields,hash:createHash('sha256').update(bytes).digest('hex')};
}
export function validateVideo(b){
 if(!exact(b,['handle','prompt'])||!id(b.handle)||typeof b.prompt!=='string'||!b.prompt.trim()||Buffer.byteLength(b.prompt)>96*1024)invalid();
 return b;
}
export function uploadView(s){return {handle:s.handle,offset:s.offset,fileSize:s.fileSize,mimeType:s.mimeType,expires:s.expires,state:s.state};}
export function requireUpload(s,actor,handle,now){
 if(!s||s.uid!==actor.uid||s.version!==actor.familyVersion||s.handle!==handle)throw Error('forbidden');
 if(s.expires<=now)throw Error('upload-expired');
 if(s.state==='cancelled')throw Error('upload-conflict');
 return s;
}
