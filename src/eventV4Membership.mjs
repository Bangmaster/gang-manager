// Client-side consistency only; Firestore authorization is a separate concern.
import {attestContinuity,reconcileContinuity,normalizeContinuitySource} from './eventV4Continuity.mjs';
export const MEMBERSHIP_FIELD='eventMembershipV1';
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&v.trim()&&v.length<=200?v:Number.isSafeInteger(v)?String(v):null;
const canonical=s=>s.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/ł/g,'l');
const cmp=(a,b)=>a<b?-1:a>b?1:0;
const epoch=v=>Number.isSafeInteger(v)&&v>0&&Number.isFinite(new Date(v).getTime());
const token=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const seasonId=v=>token(v)&&v!=='legacy';
function stable(v){if(Array.isArray(v))return v.map(stable);if(obj(v))return Object.fromEntries(Object.keys(v).sort(cmp).map(k=>[k,stable(v[k])]));return v;}
const key=v=>JSON.stringify(stable(v??null));
export function membershipRosterKey(members){
 if(!Array.isArray(members)||members.length>20)return null;
 const roster=members.map(p=>[id(p?.id),typeof p?.nazwa==='string'&&p.nazwa.trim()&&p.nazwa.length<=200?p.nazwa:null]);
 if(roster.some(p=>p.includes(null))||new Set(roster.map(p=>p[0])).size!==roster.length||new Set(roster.map(p=>canonical(p[1]))).size!==roster.length)return null;
 return JSON.stringify(roster.sort((a,b)=>cmp(a[0],b[0])));
}
function validApproval(a){return obj(a)&&Object.keys(a).length===5&&typeof a.memberId==='string'&&id(a.memberId)!==null&&typeof a.nickname==='string'&&a.nickname.trim()&&seasonId(a.seasonId)&&epoch(a.seasonStart)&&epoch(a.since)&&a.since>=a.seasonStart;}
function validMemory(memory,members){
 const rosterKey=membershipRosterKey(members);
 return rosterKey!==null&&obj(memory)&&Object.keys(memory).length===4&&memory.version===1&&token(memory.revision)&&memory.rosterKey===rosterKey&&Array.isArray(memory.approvals)&&memory.approvals.length<=20&&memory.approvals.every(validApproval)&&reconcileContinuity(memory.approvals,members).length===memory.approvals.length;
}
export function emptyMembership(members,revision){
 if(!token(revision))throw Error('Nieprawidłowa wersja członkostwa.');
 return {version:1,revision,rosterKey:membershipRosterKey(members)??'',approvals:[]};
}
// Opaque comparison tokens bind a displayed server snapshot, not authentication.
export function membershipExpectation(main){
 return {roster:key(main?.czlonkowie),memory:key(main?.[MEMBERSHIP_FIELD])};
}
function matches(main,expected){const actual=membershipExpectation(main);return expected?.roster===actual.roster&&expected?.memory===actual.memory;}
export function readMembership(main,source){
 const s=normalizeContinuitySource(source),m=main?.[MEMBERSHIP_FIELD];
 if(!s||!validMemory(m,main?.czlonkowie))return [];
 return m.approvals.filter(a=>a.seasonId===s.seasonId&&a.seasonStart===s.seasonStart&&a.since<=s.now);
}
export function planMembershipChange({main,source,request,revision}={}){
 const s=normalizeContinuitySource(source);
 if(!s||!Array.isArray(main?.czlonkowie)||!matches(main,request?.expected)||s.seasonId!==request.seasonId||s.seasonStart!==request.seasonStart)throw Error('Dane członkostwa lub sezon zmieniły się. Odśwież i powtórz.');
 if(membershipRosterKey(main.czlonkowie)===null)throw Error('Niejednoznaczny skład.');
 const result=emptyMembership(main.czlonkowie,revision);
 const old=readMembership(main,s);
 const ids=request.memberIds;
 if(!Array.isArray(ids)||ids.length>20||ids.some(x=>typeof x!=='string'||id(x)===null)||new Set(ids).size!==ids.length)throw Error('Nieprawidłowa lista członków.');
 if(request.action==='confirm'){
  if(!ids.length)throw Error('Brak wybranych członków.');
  const next=ids.map(memberId=>attestContinuity({members:main.czlonkowie,source:s,memberId,since:request.since}));
  result.approvals=[...old.filter(a=>!ids.includes(a.memberId)),...next];
 }else if(request.action==='revoke'){
  if(!ids.length||ids.some(k=>!old.some(a=>a.memberId===k)))throw Error('Potwierdzenie już się zmieniło.');
  result.approvals=old.filter(a=>!ids.includes(a.memberId));
 }else if(request.action==='clear'){
  if(ids.length)throw Error('Nieprawidłowe cofnięcie.');
 }else throw Error('Nieznana operacja członkostwa.');
 result.approvals.sort((a,b)=>cmp(a.memberId,b.memberId));
 return result;
}
export function planMembershipRosterChange({main,members,expected,revision}={}){
 if(!Array.isArray(main?.czlonkowie)||!Array.isArray(members)||!matches(main,expected))throw Error('Skład lub potwierdzenia zmieniły się. Odśwież i powtórz.');
 const before=membershipRosterKey(main.czlonkowie),after=membershipRosterKey(members);
 const memory=main[MEMBERSHIP_FIELD];
 // Circle edits and reordering do not change identity; preserve metadata byte-for-byte.
 if(before!==null&&before===after)return {czlonkowie:members};
 const next=emptyMembership(members,revision);
 if(after!==null&&validMemory(memory,main.czlonkowie))next.approvals=reconcileContinuity(memory.approvals,members);
 return {czlonkowie:members,[MEMBERSHIP_FIELD]:next};
}
export function restoredMembership(main,revision){return {...main,[MEMBERSHIP_FIELD]:emptyMembership(main?.czlonkowie,revision)};}
