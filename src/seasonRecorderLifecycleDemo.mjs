// Synthetic lifecycle fixtures, no real data or network.
import {demoDay} from './seasonRecorderPreview.mjs';
import {decodeSnapshot} from './seasonRecorder.mjs';
import {createLifecycleLab} from './seasonRecorderLifecycleLab.mjs';
export const START=Date.UTC(2026,0,1),SEASON='demo-2026-01',NEXT='demo-2026-02';
export function lifecycleFixture(){
 const [scan,pub]=demoDay(),data=decodeSnapshot(pub.snapshot),row=pub.plans[pub.selected][0],at=Date.parse(pub.at);
 const publication=(roundId='r0',when=at,before=data)=>({status:'committed',category:'ordinary',event:{seasonId:SEASON,eventId:roundId,phase:'published',at:when,kind:pub.kind},payload:{before,plans:pub.plans,selected:pub.selected,algorithmVersion:pub.algorithmVersion,scope:pub.scope,settings:pub.settings,committedRows:pub.plans[pub.selected]}});
 const scanReceipt=(after,when=Date.parse(scan.at),seasonId=SEASON,eventId='s0')=>({status:'committed',category:'ordinary',event:{seasonId,eventId,phase:'scan',at:when},payload:{after}});
 return {data,row,at,publication,scanReceipt};
}
export const LIFECYCLE_SCENARIOS={
 normal:'Zwykły przebieg: skan, publikacja, zamknięcie',cancel:'Anulowanie bez deklaracji',confirmed:'Anulowanie po deklaracji – blokada',edit:'Zmiana rozpiski po potwierdzeniu',replace:'Zastąpienie aktywnej rozpiski',offline:'Brak sieci – kolejka do odzyskania',ack:'Zapis wykonany, utracone potwierdzenie',unknown:'Utrata potwierdzenia głównej operacji',crash:'Awaria przed zapisaniem kolejki',journal:'Awaria dziennika',permission:'Odmowa uprawnień Recordera',disabled:'Recorder wyłączony',rollover:'Zmiana sezonu z aktywną rundą',event:'Import wyłącznie EVENT'
};
export async function runLifecycleScenario(mode){
 const f=lifecycleFixture(),lab=createLifecycleLab({seasonId:SEASON,seasonStart:START,data:f.data,enabled:mode!=='disabled'});let i=0;
 const act=(type,at,extra={})=>lab.dispatch({type,at,opId:'demo-'+(++i),expectedRevision:lab.checkpoint().revision,...extra});
 const publish=(fault='none')=>act('publish',f.at,{receipt:f.publication(),fault});
 if(mode==='normal'){
  const data=JSON.parse(JSON.stringify(f.data));data.posiadane['p2_t1_Karta 2']=true;
  await act('scan',START+3600000,{receipt:f.scanReceipt(data)});await act('publish',f.at,{receipt:f.publication('r0',f.at,data)});await act('confirm',f.at+1000,{roundId:'r0',sender:f.row.od,value:true});await act('close',f.at+2000);
 }else if(mode==='event')await act('event',f.at);
 else if(mode==='offline')await publish('offline');
 else if(mode==='ack')await publish('lost-recorder-ack');
 else if(mode==='unknown')await publish('lost-domain-ack');
 else if(mode==='crash')await publish('crash-after-domain');
 else if(mode==='journal')await publish('journal-unavailable');
 else if(mode==='permission')await publish('permission');
 else if(mode==='disabled')await publish();
 else {
  await publish();
  if(mode==='cancel')await act('cancel',f.at+1000);
  if(mode==='confirmed'||mode==='edit'){
   await act('confirm',f.at+1000,{roundId:'r0',sender:f.row.od,value:true});
   if(mode==='confirmed'){const blocked=await act('cancel',f.at+2000);return {lab,blocked};}
   await act('edit',f.at+2000,{roundId:'r0',rows:[]});await act('close',f.at+3000);
  }
  if(mode==='replace')await act('replace',f.at+1000,{receipt:f.publication('r1',f.at+1000)});
  if(mode==='rollover'){const at=Date.UTC(2026,1,1);await act('rollover',at,{newSeasonId:NEXT});await act('scan',at+1000,{receipt:f.scanReceipt(f.data,at+1000,NEXT,'new-scan')});}
 }
 return {lab,blocked:null};
}
