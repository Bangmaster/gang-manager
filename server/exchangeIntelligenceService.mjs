import {ARCHIVE_COLLECTION,LIST_LIMIT,validRoundId,captureArchiveRecord,findClosedRound,closeArchiveRecord,publicArchiveRecord,parseExchangeHistory} from './exchangeIntelligenceArchive.mjs';
// Separate transactions after the original exchange transaction has committed.
// No writes to gang/main, gang/historia, event, calendar, or backup documents.
export function createExchangeArchiveService(db,serverSha){
 const records=db.collection(ARCHIVE_COLLECTION),main=db.doc('gang/main'),history=db.doc('gang/historia'),season=db.doc('gang/porownanie_sezony');
 async function capture(body){
  if(!validRoundId(body.roundId))return {ok:false};
  const ref=records.doc(body.roundId);
  return db.runTransaction(async tx=>{
   const [m,s,old]=await Promise.all([tx.get(main),tx.get(season),tx.get(ref)]);
   const next=captureArchiveRecord(m.data()?.aktywnaWymiana,s.data(),{...body,serverSha});
   if(!next)return {ok:false,code:'not-current'};
   if(old.exists){
    const value=old.data();
    return {ok:value.planDigest===next.planDigest&&value.publishedAt===next.publishedAt&&value.kind===next.kind&&value.closedAt===null,code:'existing'};
   }
   tx.create(ref,next);return {ok:true};
  });
 }
 async function close(roundId){
  if(!validRoundId(roundId))return {ok:false};
  const ref=records.doc(roundId);
  return db.runTransaction(async tx=>{
   const [m,h,old]=await Promise.all([tx.get(main),tx.get(history),tx.get(ref)]);
   const row=findClosedRound(parseExchangeHistory(h.data()?.historia),m.data()?.aktywnaWymiana,roundId);
   if(!row)return {ok:false,code:'not-final'};
   const previous=old.exists?old.data():null;
   const next=closeArchiveRecord(previous,row,serverSha);
   if(!next)return {ok:false,code:'conflict'};
   if(next!==previous){if(old.exists)tx.set(ref,next);else tx.create(ref,next);}
   return {ok:true};
  });
 }
 async function list(){
  const [snapshot,s,h,m]=await Promise.all([records.orderBy('publishedAt','desc').limit(LIST_LIMIT+1).get(),season.get(),history.get(),main.get()]);
  const raw=snapshot.docs.slice(0,LIST_LIMIT),rawHistory=parseExchangeHistory(h.data()?.historia),active=m.data()?.aktywnaWymiana;
  const output=[];let rejected=0,pending=0,repaired=0,conflicts=0;
  for(const doc of raw){
   const value=doc.data();
   if(doc.id!==value?.roundId||active?.idRozpiski===value.roundId&&value.closedAt!==null){rejected++;continue;}
   let current=value;
   const row=findClosedRound(rawHistory,active,value.roundId);
   if(row){
    const calculated=closeArchiveRecord(value,row,serverSha);
    if(!calculated){conflicts++;continue;}
    if(calculated!==value){
     // Repair at most five missed closure writes per explicit panel load, using
     // the current transaction rather than trusting this read-only snapshot.
     if(repaired<5){
      repaired++;
      try{const result=await close(value.roundId);
       if(result.ok){const fresh=await records.doc(value.roundId).get();current=fresh.data();}
       else pending++;
      }catch{pending++;}
     }else pending++;
    }
   }else if(value?.closedAt===null&&active?.idRozpiski!==value.roundId)pending++;
   const publicRecord=publicArchiveRecord(current);
   if(publicRecord)output.push(publicRecord);else rejected++;
  }
  // Existing historical rows are not silently backfilled as captured plans.
  const currentSeason=s.data()?.aktywny;
  const tracked=new Set(raw.map(d=>d.id));
  const recentUntracked=rawHistory===null?null:new Set(rawHistory.filter(r=>validRoundId(r?.idRozpiski)&&!tracked.has(r.idRozpiski)&&findClosedRound(rawHistory,active,r.idRozpiski)).map(r=>r.idRozpiski)).size;
  return {ok:true,records:output,truncated:snapshot.docs.length>LIST_LIMIT,rejected,conflicts,pending,recentUntracked,
   seasonId:validRoundId(currentSeason)&&currentSeason!=='legacy'?currentSeason:null};
 }
 return {perform(body){if(body.action==='capture')return capture(body);if(body.action==='close')return close(body.roundId);if(body.action==='list')return list();return Promise.resolve({ok:false});}};
}
