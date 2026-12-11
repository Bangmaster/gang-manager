// Firebase Admin is initialized only after authorization and message validation.
// No shared secret, raw token, raw provider error or credential is logged.
const {createPushHandler}=require("../server/pushHandler.cjs");
function firebaseAdmin(){
 const admin=require("firebase-admin");
 if(!admin.apps.length){
  const sa=JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT||"{}");
  admin.initializeApp({credential:admin.credential.cert(sa)});
 }
 return admin;
}
module.exports=createPushHandler({
 loadTokens:async()=>{const snap=await firebaseAdmin().firestore().collection("fcm_tokens").get();return snap.docs.map(d=>d.data().token);},
 sendBatch:async(tokens,message)=>firebaseAdmin().messaging().sendEachForMulticast({
  tokens,notification:message,webpush:{notification:{...message,icon:"/logo192.png",badge:"/logo192.png"},fcm_options:{link:"https://gang-manager-beta.vercel.app"}}
 }),
 saveHistory:async record=>{const admin=firebaseAdmin();await admin.firestore().collection("powiadomienia").add({...record,timestamp:admin.firestore.FieldValue.serverTimestamp()});}
});
// Invalid-token cleanup intentionally deferred until registration ownership and safe deletion are verified.
