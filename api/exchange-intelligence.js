// Production explicitly opt-in. The server role is independent of the UI role.
import admin from 'firebase-admin';
import {createExchangeHttpHandler} from '../server/exchangeIntelligenceHttp.mjs';
function database(){
 const credentials=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT||'{}');
 if(credentials.project_id!=='gang-wymiana')throw Error('Wrong Firebase target');
 const name='family-exchange-intelligence';
 const app=admin.apps.find(a=>a?.name===name)||admin.initializeApp({credential:admin.credential.cert(credentials),projectId:credentials.project_id},name);
 return app.firestore();
}
export default createExchangeHttpHandler({getDb:database});
