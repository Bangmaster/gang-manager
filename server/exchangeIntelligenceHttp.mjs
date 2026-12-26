import {analyticsEnabled,validAnalyticsOrigin,verifyAnalyticsSession,makeAnalyticsSession,analyticsCookie} from './exchangeIntelligenceSession.mjs';
import {createExchangeArchiveService} from './exchangeIntelligenceService.mjs';
// Inject DB factory so authorization and failure behavior can be tested with no Firebase.
export function createExchangeHttpHandler({env=process.env,getDb,clock=Date.now}){
 return async function handler(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
  if(req.method!=='POST'||!validAnalyticsOrigin(req))return res.status(403).json({ok:false});
  if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type']||'')))return res.status(415).json({ok:false});
  let body=req.body;
  try{
   if(typeof body==='string'){if(body.length>16000)throw Error('Too large');body=JSON.parse(body);}
   if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>16000)throw Error('Invalid body');
  }catch{return res.status(400).json({ok:false});}
  if(body.action==='logout'){res.setHeader('Set-Cookie',analyticsCookie(null));return res.status(200).json({ok:true});}
  if(!analyticsEnabled(env))return res.status(503).json({ok:false});
  const now=clock(),session=verifyAnalyticsSession(req.headers?.cookie,env.EXCHANGE_INTELLIGENCE_SECRET,now);
  if(!session)return res.status(401).json({ok:false});
  if(!['capture','close','list'].includes(body.action))return res.status(400).json({ok:false});
  try{
   const service=createExchangeArchiveService(getDb(),env.VERCEL_GIT_COMMIT_SHA);
   const result=await service.perform(body);
   // Ordinary daily exchanges renew the seven-day idle session, capped at 30 days.
   // No client role, notification key, or request timestamp is trusted.
   const renewal=makeAnalyticsSession(session.role,env.EXCHANGE_INTELLIGENCE_SECRET,now,session.createdAt);
   if(renewal)res.setHeader('Set-Cookie',analyticsCookie(renewal));
   return res.status(200).json(result);
  }catch{return res.status(503).json({ok:false});} // never log payload/credentials
 };
}
