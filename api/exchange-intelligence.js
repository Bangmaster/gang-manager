// Production explicitly opt-in. The server role is independent of the UI role.
// Vercel loads .js entrypoints as CommonJS. Keep the .mjs boundary a native import().
function database(){
 const credentials=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT||'{}');
 if(credentials.project_id!=='gang-wymiana')throw Error('Wrong Firebase target');
 const admin=require('firebase-admin');
 const name='family-exchange-intelligence';
 const app=admin.apps.find(a=>a?.name===name)||admin.initializeApp({credential:admin.credential.cert(credentials),projectId:credentials.project_id},name);
 return app.firestore();
}
module.exports=async function handler(req,res){
 let createExchangeHttpHandler;
 try{
  ({createExchangeHttpHandler}=await import('../server/exchangeIntelligenceHttp.mjs'));
 }catch{
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
  return res.status(503).json({ok:false});
 }
 return createExchangeHttpHandler({getDb:database})(req,res);
};
