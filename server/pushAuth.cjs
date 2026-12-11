"use strict";
const crypto=require("node:crypto");
const COOKIE="family_push_session";
const ORIGIN="https://gang-manager-beta.vercel.app";
const TTL=15*60;
const roles=new Set(["admin","zastepca"]);
const equal=(a,b)=>{if(typeof a!=="string"||typeof b!=="string")return false;return crypto.timingSafeEqual(crypto.createHash("sha256").update(a).digest(),crypto.createHash("sha256").update(b).digest());};
function passwordFor(env,role){if(!roles.has(role)||typeof env.ADMIN_PASSWORD!=="string"||!env.ADMIN_PASSWORD)return null;return role==="admin"?env.ADMIN_PASSWORD:env.ZASTEPCA_PASSWORD||env.ADMIN_PASSWORD;}
function checkStaff(env,role,password){const expected=passwordFor(env,role);return !!expected&&typeof password==="string"&&password.length<=512&&equal(password,expected);}
function configured(env){return typeof env.PUSH_SESSION_SECRET==="string"&&Buffer.byteLength(env.PUSH_SESSION_SECRET)>=32;}
function key(env,role){const password=passwordFor(env,role);if(!configured(env)||!password)return null;return crypto.createHmac("sha256",env.PUSH_SESSION_SECRET).update(JSON.stringify(["family-push-v1",role,password])).digest();}
function issueSession(env,role,now=Date.now()){const k=key(env,role);if(!k||!Number.isFinite(now))return null;const iat=Math.floor(now/1000);const payload=Buffer.from(JSON.stringify({aud:"family-push-v1",role,iat,exp:iat+TTL,jti:crypto.randomBytes(16).toString("base64url")})).toString("base64url");return payload+"."+crypto.createHmac("sha256",k).update(payload).digest("base64url");}
function verifySession(env,token,now=Date.now()){
 if(typeof token!=="string"||token.length>512||!Number.isFinite(now))return null;
 const parts=token.split(".");if(parts.length!==2||parts.some(x=>!/^[A-Za-z0-9_-]+$/.test(x)))return null;
 try{const [payload,sig]=parts;const p=JSON.parse(Buffer.from(payload,"base64url").toString("utf8"));if(!p||p.aud!=="family-push-v1"||!roles.has(p.role)||!Number.isInteger(p.iat)||!Number.isInteger(p.exp)||p.exp-p.iat!==TTL||typeof p.jti!=="string"||!/^[A-Za-z0-9_-]{22}$/.test(p.jti))return null;
 const t=Math.floor(now/1000);if(t<p.iat||t>=p.exp)return null;
 const k=key(env,p.role);if(!k||!equal(sig,crypto.createHmac("sha256",k).update(payload).digest("base64url")))return null;
 return {role:p.role,expiresAt:p.exp*1000};
 }catch{return null;}
}
function sessionCookie(token){return COOKIE+"="+(token||"")+"; Path=/api/send-notification; HttpOnly; Secure; SameSite=Strict; Max-Age="+(token?TTL:0);}
function readCookie(header){if(typeof header!=="string"||header.length>8192)return null;const values=header.split(";").map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+"="));return values.length===1?values[0].slice(COOKIE.length+1):null;}
function sameOrigin(req){return req.headers?.origin===ORIGIN;}
module.exports={COOKIE,ORIGIN,TTL,checkStaff,configured,issueSession,verifySession,sessionCookie,readCookie,sameOrigin};
