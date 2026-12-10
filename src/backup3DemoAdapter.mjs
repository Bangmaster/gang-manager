// Only for a local Firebase emulator, never an existing production SDK instance.
// The trusted test harness supplies the SDK namespace. No app is connected until called.
import {createWebReadAdapter} from './backup3Capture.mjs';
export function createDemoRestoreAdapter(appSdk,firestoreSdk,{port=8080}={}){
  if(!Number.isInteger(port)||port<1||port>65535)throw new Error('Nieprawidłowy port emulatora.');
  const app=appSdk.initializeApp({projectId:'demo-family-backup3',apiKey:'demo-only',appId:'demo-only'},'family-backup3-'+crypto.randomUUID());
  const db=firestoreSdk.getFirestore(app);
  firestoreSdk.connectFirestoreEmulator(db,'127.0.0.1',port);
  const {doc,runTransaction}=firestoreSdk;
  const ref=p=>doc(db,...p.split('/'));
  const allowed=p=>/^(gang\/(main|event|historia|kalendarz|porownanie|porownanie_sezony|porownanie_sezon_[A-Za-z0-9_-]{1,128})|gang_data\/(taktyka|chat)|gang_backupy\/[A-Za-z0-9_-]{1,200})$/.test(p);
  const checked=p=>{if(typeof p!=='string'||!allowed(p))throw new Error('Niedozwolona ścieżka.');return ref(p);};
  return {...createWebReadAdapter(db,firestoreSdk),atomic:work=>runTransaction(db,tx=>work({
    async readAll(paths){return Promise.all(paths.map(async path=>{const s=await tx.get(checked(path));if(s.metadata.fromCache||s.metadata.hasPendingWrites)throw new Error('Niepotwierdzony odczyt.');return {path,data:s.exists()?s.data():null};}));},
    set:(p,d)=>tx.set(checked(p),d),delete:p=>tx.delete(checked(p))
  })),db,close:async()=>{await firestoreSdk.terminate(db);await appSdk.deleteApp(app);}};
}
