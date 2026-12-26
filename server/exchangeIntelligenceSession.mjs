import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
export const ORIGIN='https://gang-manager-beta.vercel.app';
const COOKIE='__Host-familyExchange';
const TTL=7*24*60*60*1000;
const MAX=30*24*60*60*1000;
const role=v=>v==='admin'||v==='zastepca';
const secretOk=s=>typeof s==='string'&&/^[a-f0-9]{64}$/i.test(s);
export const analyticsEnabled=env=>env.VERCEL_ENV==='production'&&env.EXCHANGE_INTELLIGENCE_ENABLED==='1'&&secretOk(env.EXCHANGE_INTELLIGENCE_SECRET);
export const validAnalyticsOrigin=req=>req.headers?.origin===ORIGIN;
const sign=(payload,secret)=>createHmac('sha256',Buffer.from(secret,'hex')).update('family-exchange-session-v1.'+payload).digest('base64url');
export function makeAnalyticsSession(user,secret,now=Date.now(),createdAt=now){
 if(!role(user)||!secretOk(secret)||!Number.isSafeInteger(createdAt)||createdAt>now||now-createdAt>=MAX)return null;
 const payload=Buffer.from(JSON.stringify({role:user,iat:now,createdAt,exp:Math.min(now+TTL,createdAt+MAX),nonce:randomBytes(16).toString('hex')})).toString('base64url');
 return payload+'.'+sign(payload,secret);
}
export function verifyAnalyticsSession(cookie,secret,now=Date.now()){
 if(typeof cookie!=='string'||cookie.length>4096||!secretOk(secret))return null;
 const tokens=cookie.split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
 if(tokens.length!==1)return null;
 const parts=tokens[0].slice(COOKIE.length+1).split('.');
 if(parts.length!==2||!parts.every(x=>/^[A-Za-z0-9_-]+$/.test(x))||parts[0].length>512)return null;
 const expected=Buffer.from(sign(parts[0],secret)),actual=Buffer.from(parts[1]);
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return null;
 try{
  const p=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));
  return role(p.role)&&Number.isSafeInteger(p.iat)&&Number.isSafeInteger(p.createdAt)&&p.createdAt<=p.iat&&p.iat<=now&&p.exp===Math.min(p.iat+TTL,p.createdAt+MAX)&&p.exp>now&&/^[a-f0-9]{32}$/.test(p.nonce)?p:null;
 }catch{return null;}
}
export const readAnalyticsSession=(cookie,secret,now)=>verifyAnalyticsSession(cookie,secret,now)?.role??null;
export const analyticsCookie=token=>COOKIE+'='+(token||'')+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+(token?TTL/1000:0);
