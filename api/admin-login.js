// Administrator login remains compatible with existing app roles.
// PUSH gets a separate, short-lived, HttpOnly cookie. No shared notification key is returned.
import pushAuth from "../server/pushAuth.cjs";
export default async function handler(req,res){
 res.setHeader("Content-Type","application/json");
 res.setHeader("Cache-Control","no-store");
 if(req.method!=="POST")return res.status(405).json({ok:false,error:"Method not allowed"});
 let body=req.body;if(typeof body==="string"){try{body=JSON.parse(body);}catch{body={};}}
 const {login,haslo}=body||{};
 if(!process.env.ADMIN_PASSWORD)return res.status(500).json({ok:false,error:"Serwer logowania nie jest skonfigurowany."});
 if(!pushAuth.checkStaff(process.env,login,haslo)){
  await new Promise(r=>setTimeout(r,800));
  return res.status(401).json({ok:false,error:"Błędne hasło admina."});
 }
 const token=pushAuth.sameOrigin(req)?pushAuth.issueSession(process.env,login):null;
 if(pushAuth.sameOrigin(req))res.setHeader("Set-Cookie",pushAuth.sessionCookie(token));
 return res.status(200).json({ok:true,login,rola:login,pushSession:!!token});
}
