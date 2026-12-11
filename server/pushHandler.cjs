"use strict";
const auth=require("./pushAuth.cjs");
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
function bodyOf(req){if(typeof req.body==="string"){if(req.body.length>8192)return null;try{return JSON.parse(req.body);}catch{return null;}}return req.body;}
function messageOf(body){if(!plain(body)||Object.keys(body).some(k=>!["title","body"].includes(k))||typeof body.title!=="string"||typeof body.body!=="string")return null;
 const title=body.title.trim(),text=body.body.trim();if(!title||!text||title.length>120||text.length>1000||Buffer.byteLength(title+text)>3500)return null;return {title,body:text};}
function uniqueTokens(rows){return [...new Set((Array.isArray(rows)?rows:[]).filter(t=>typeof t==="string"&&t.length>0&&t.length<=4096&&t===t.trim()))];}
function createPushHandler({env=process.env,clock=Date.now,loadTokens,sendBatch,saveHistory}){
 return async function(req,res){
  res.setHeader("Content-Type","application/json");res.setHeader("Cache-Control","no-store");
  if(req.method!=="POST")return res.status(405).json({error:"Niedozwolona metoda."});
  if(!auth.sameOrigin(req))return res.status(403).json({error:"Niedozwolone źródło żądania."});
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers?.["content-type"]||""))return res.status(415).json({error:"Wymagany JSON."});
  const body=bodyOf(req);
  if(plain(body)&&Object.keys(body).length===1&&body.action==="logout"){res.setHeader("Set-Cookie",auth.sessionCookie(null));return res.status(200).json({success:true});}
  if(!auth.configured(env))return res.status(503).json({error:"Wysyłka PUSH wymaga konfiguracji serwera.",code:"PUSH_NOT_CONFIGURED"});
  const actor=auth.verifySession(env,auth.readCookie(req.headers?.cookie),clock());
  if(!actor)return res.status(401).json({error:"Potwierdź ponownie hasło dowództwa.",code:"PUSH_REAUTH"});
  const message=messageOf(body);if(!message)return res.status(400).json({error:"Nieprawidłowy tytuł lub treść."});
  let tokens;try{tokens=uniqueTokens(await loadTokens());}catch{return res.status(503).json({error:"Nie udało się odczytać odbiorców. Nie rozpoczęto wysyłki."});}
  if(!tokens.length)return res.status(200).json({success:true,sent:0,failed:0,unknown:0,attempted:0,message:"Brak zarejestrowanych urządzeń."});
  let sent=0,failed=0,unknown=0,attempted=0;
  for(let i=0;i<tokens.length;i+=500){const batch=tokens.slice(i,i+500);attempted+=batch.length;
   try{const result=await sendBatch(batch,message);if(!Number.isInteger(result?.successCount)||!Number.isInteger(result?.failureCount)||result.successCount<0||result.failureCount<0||result.successCount+result.failureCount!==batch.length){unknown+=batch.length;break;}sent+=result.successCount;failed+=result.failureCount;}
   catch{unknown+=batch.length;break;}
  }
  const skipped=tokens.length-attempted;
  let historySaved=true;
  try{await saveHistory({...message,sent,failed,unknown,skipped,actor:actor.role});}catch{historySaved=false;}
  return res.status(200).json({success:true,sent,failed,unknown,skipped,attempted,historySaved,warning:unknown||skipped?"Wynik częściowo nieznany. Nie ponawiaj automatycznie.":!historySaved?"FCM obsłużył żądanie, ale zapis historii się nie udał. Nie ponawiaj tylko z tego powodu.":undefined});
 };
}
module.exports={createPushHandler,uniqueTokens,messageOf};
