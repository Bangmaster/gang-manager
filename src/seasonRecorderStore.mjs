// Firestore adapter contract; SDK operations supplied by caller. Not connected to the app.
// The only domain read is the authoritative current-season index. All writes stay in recorder.
export const RECORDER_COLLECTION='family_season_recorder';
export const RECORDER_CONTROL_PATH=RECORDER_COLLECTION+'/control';
export const ACTIVE_SEASON_PATH='gang/porownanie_sezony';
export function createRecorderStore({ref,transact}){
 if(typeof ref!=='function'||typeof transact!=='function')throw Error('Recorder: brak adaptera SDK.');
 const controlRef=ref(RECORDER_CONTROL_PATH),seasonRef=ref(ACTIVE_SEASON_PATH);
 const recordRef=id=>{
  if(typeof id!=='string'||!id||id.includes('/')||id==='control'||id==='.'||id==='..')throw Error('Recorder: nieprawidłowa ścieżka.');
  return ref(RECORDER_COLLECTION+'/'+id);
 };
 return {transact:callback=>transact(async tx=>{
  const read=async r=>{const s=await tx.get(r);return s.data()??null;};
  return callback({
   async readControl(){
    const season=await read(seasonRef),control=await read(controlRef);
    if(!season||!control)return null;
    // Season cannot be supplied by the recorder control document or by a stale UI.
    return {seasonId:season.aktywny,seasonStart:season.rozpoczeto,enabled:control.enabled,usedBytes:control.usedBytes,archiveSeasonId:control.archiveSeasonId};
   },
   readRecord:id=>read(recordRef(id)),
   createRecord:(id,r)=>tx.set(recordRef(id),r),
   setUsedBytes:n=>tx.update(controlRef,{usedBytes:n})
  });
 })};
}
