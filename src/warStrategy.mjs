// Explicit, season-local strategy. Never infer it from continent or old battles.
export const WAR_STRATEGY_FIELD="warStrategyV1";
const modeOK=m=>m==="DMG"||m==="LVL";
const timeOK=t=>Number.isSafeInteger(t)&&t>0;
const epochOK=e=>typeof e==="string"&&e.trim()===e&&e.length>0&&e.length<=128;
export const emptyWarStrategy=epoch=>({version:1,epoch,changes:[]});
function normalize(raw){
 if(raw==null)return null;
 if(raw.version!==1||!epochOK(raw.epoch)||!Array.isArray(raw.changes)||raw.changes.length>64)return undefined;
 const changes=[];
 for(const c of raw.changes){
  if(!modeOK(c?.mode)||!timeOK(c.at)||(changes.length&&(c.at<=changes.at(-1).at||c.mode===changes.at(-1).mode)))return undefined;
  changes.push({mode:c.mode,at:c.at});
 }
 return {version:1,epoch:raw.epoch,changes};
}
export function readWarStrategy(raw,now,ready=true){
 const state=normalize(raw);
 if(!ready||!timeOK(now))return {mode:null,from:null,status:"unready",changes:[]};
 if(state===undefined||state?.changes.some(c=>c.at>now))return {mode:null,from:null,status:"invalid",changes:[]};
 const changes=state?.changes??[],last=changes.at(-1);
 return {mode:last?.mode??null,from:last?.at??null,status:last?"active":"unset",changes};
}
export function planWarStrategyChange({main,expected,expectedRestoreRevision,role,mode,now,newEpoch}){
 if(role!=="admin")throw Error("Brak uprawnień do zmiany strategii.");
 if(!modeOK(mode)||!timeOK(now)||!epochOK(newEpoch)||!main)throw Error("Nieprawidłowa strategia.");
 const current=normalize(main[WAR_STRATEGY_FIELD]),previous=normalize(expected);
 if(current===undefined||previous===undefined||JSON.stringify(current)!==JSON.stringify(previous)||(main.eventImportRestoreRevision??null)!==(expectedRestoreRevision??null))throw Error("Strategia lub sezon zmieniły się. Odśwież dane.");
 const state=current??emptyWarStrategy(newEpoch),last=state.changes.at(-1);
 if(last&&last.at>now)throw Error("Nieprawidłowy czas strategii.");
 if(last?.mode===mode)return {changed:false,next:state};
 if(state.changes.length>=64||last?.at>=now)throw Error("Nie można dopisać zmiany strategii.");
 return {changed:true,next:{...state,changes:[...state.changes,{mode,at:now}]}};
}
