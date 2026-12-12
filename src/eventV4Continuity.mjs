// Session-only owner attestation, not a cryptographic identity or server authorization.
import {reviewEventIdentity,guardEventIdentity} from './eventV4Identity.mjs';
const id=v=>typeof v==='string'&&v.trim()&&v.length<=200?v:Number.isSafeInteger(v)?String(v):null;
const canonical=s=>s.normalize('NFD').replace(/\p{M}/gu,'').trim().toLowerCase().replace(/ł/g,'l');
const epoch=v=>Number.isSafeInteger(v)&&v>0&&Number.isFinite(new Date(v).getTime());
const validSeason=s=>typeof s?.seasonId==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(s.seasonId)&&s.seasonId!=='legacy'&&epoch(s.seasonStart)&&epoch(s.now)&&s.seasonStart<=s.now;
function uniqueMembers(members){
 if(!Array.isArray(members)||members.length<1||members.length>20)return [];
 const valid=members.map(p=>({memberId:id(p?.id),nickname:typeof p?.nazwa==='string'&&p.nazwa.trim()?p.nazwa:null}));
 if(valid.some(p=>p.memberId===null||p.nickname===null)||new Set(valid.map(p=>p.memberId)).size!==valid.length)return [];
 return valid.filter(p=>valid.filter(q=>canonical(q.nickname)===canonical(p.nickname)).length===1);
}
export function normalizeContinuitySource(value){
 const {seasonId,seasonStart,now,walki,ready=false}=value??{};
 const source={seasonId,seasonStart,now,walki,ready};
 return ready===true&&validSeason(source)&&Array.isArray(walki)?source:null;
}
// Only the owner action calls this function. No default membership start, ID-date inference or backup approvals.
export function attestContinuity({members,source,memberId,since}={}){
 const s=normalizeContinuitySource(source),p=uniqueMembers(members).find(m=>m.memberId===id(memberId));
 if(!s||!p||!epoch(since)||since<s.seasonStart||since>s.now)throw Error('Nieprawidłowy okres członkostwa.');
 return {...p,since,seasonId:s.seasonId,seasonStart:s.seasonStart};
}
export function reconcileContinuity(approvals,members){
 if(!Array.isArray(approvals))return [];
 const people=uniqueMembers(members);
 return approvals.filter(a=>a&&people.some(p=>p.memberId===a.memberId&&p.nickname===a.nickname)&&approvals.filter(b=>b?.memberId===a.memberId).length===1);
}
export function continuityEvidence({members,source,approvals=[]}={}){
 const s=normalizeContinuitySource(source);
 if(!s)return {walki:[],verifiedMembers:0,approvedIds:[],acceptedRows:0,issues:['SOURCE_NOT_READY']};
 const valid=reconcileContinuity(approvals,members).filter(a=>a.seasonId===s.seasonId&&a.seasonStart===s.seasonStart&&epoch(a.since)&&a.since>=s.seasonStart&&a.since<=s.now);
 const memberSince=Object.fromEntries(valid.map(a=>[a.memberId,a.since]));
 const args={members,walki:s.walki,seasonStart:s.seasonStart,now:s.now,ready:true,memberSince};
 // Reuse the strict row validation and conflict checks. The approval is for the
 // continuous current-name period, so later owner-maintained observations may change.
 const candidates=reviewEventIdentity(args).candidates;
 return guardEventIdentity({...args,identityApprovals:candidates.map(c=>({memberId:c.memberId,snapshot:c.snapshot,approved:true}))});
}
// Keep only fields consumed by identity and engagement, including malformed rows
// and duplicate IDs for fail-closed checks. Never import stored approval tokens.
export function minimalWalkHistory(walki){
 if(!Array.isArray(walki))return null;
 const scalar=v=>typeof v==='string'||typeof v==='boolean'||typeof v==='number'?v:null;
 return walki.map(w=>({id:scalar(w?.id),data:scalar(w?.data),gracze:Array.isArray(w?.gracze)?w.gracze.map(g=>({nazwa:scalar(g?.nazwa),bylNaWalce:scalar(g?.bylNaWalce),poziomAkt:scalar(g?.poziomAkt),poziomAktNiepewny:g?.poziomAktNiepewny===true,konfliktOdczytu:!!g?.konfliktOdczytu,sugestiaNicku:!!g?.sugestiaNicku,memberId:g?.memberId==null?null:scalar(g.memberId)??false})):null}));
}
