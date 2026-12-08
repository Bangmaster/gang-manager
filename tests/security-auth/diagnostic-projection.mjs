// SECURE DATA 1.5: historical diagnostics only; never trust legacy device IDs or PINs.
const fail=()=>{throw Error('diagnostic-schema-review');};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,allowed,required=[]){if(!plain(v)||Object.keys(v).some(k=>!allowed.includes(k))||required.some(k=>!own(v,k)))fail();}
const str=v=>typeof v==='string';
const safeKey=k=>str(k)&&k.trim().length>0&&!['constructor','prototype','__proto__'].includes(k);
const timestamp=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000000;
const scalar=(v,fn)=>{if(!fn(v))fail();return v;};
const arr=(v,fn)=>{if(!Array.isArray(v))fail();return v.map(fn);};
function optional(v,out,key,fn){if(own(v,key))out[key]=scalar(v[key],fn);}
function log(v){
 fields(v,['nick','rola','czas','fp','typ','noweUrzadzenie'],['nick','rola','czas','typ']);
 const out={nick:scalar(v.nick,str),rola:scalar(v.rola,str),czas:scalar(v.czas,timestamp),typ:scalar(v.typ,str)};
 optional(v,out,'fp',str);
 optional(v,out,'noweUrzadzenie',x=>typeof x==='boolean');
 return out;
}
function block(v){
 fields(v,['fp','nick','czas','powod'],['fp','nick','czas']);
 const out={fp:scalar(v.fp,str),nick:scalar(v.nick,str),czas:scalar(v.czas,timestamp)};
 optional(v,out,'powod',str);
 return out;
}
export function projectDiagnosticCore(v){
 if(v===null)return {staff:null,private:null};
 fields(v,['logi','fingerprinty','zablokowane']);
 const raw={},staff={provenance:'legacy-unverified'};
 if(own(v,'logi')){
  raw.logi=arr(v.logi,log);
  staff.logi=raw.logi.map(({fp,...row})=>row);
 }
 if(own(v,'fingerprinty')){
  if(!plain(v.fingerprinty))fail();
  raw.fingerprinty=Object.fromEntries(Object.entries(v.fingerprinty).map(([k,ids])=>[scalar(k,safeKey),arr(ids,x=>scalar(x,str))]));
 }
 if(own(v,'zablokowane')){
  raw.zablokowane=arr(v.zablokowane,block);
  staff.zablokowane=raw.zablokowane.map(({nick,czas})=>({nick,czas}));
 }
 return {staff,private:raw};
}
// No credential material, attempt counters, invitation/recovery digest, version or legacy PIN in output.
export function accountStatus(uid,m,a,now){
 const deny=()=>{throw Error('account-status-unavailable');};
 if(!m||!a||!['admin','deputy','member'].includes(m.role)||typeof m.nick!=='string'||!m.nick.trim()||typeof m.active!=='boolean'||typeof m.revoked!=='boolean')deny();
 let status;
 const validCredential=c=>c&&c.scheme==='scrypt-v1'&&/^[a-f0-9]{32}$/.test(c.salt)&&/^[a-f0-9]{128}$/.test(c.hash);
 if(m.revoked){
  if(m.active||a.credential!==null||a.inviteDigest!==null)deny();
  status='revoked';
 }else if(m.active){
  if(!validCredential(a.credential)||a.inviteDigest!==null)deny();
  status='active';
 }else{
  if(a.credential!==null||typeof a.inviteDigest!=='string'||!/^[a-f0-9]{64}$/.test(a.inviteDigest)||!timestamp(a.expires)||a.expires===0)deny();
  status=a.expires<=now?'expired':'pending';
 }
 return {uid,nick:m.nick,role:m.role,status};
}
