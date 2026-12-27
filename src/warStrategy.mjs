// Explicit, season-local strategy. Never infer it from continent or old battles.
import {timestamp} from "./intelligence.mjs";
export const WAR_STRATEGY_FIELD="warStrategyV1";
const modeOK=m=>m==="DMG"||m==="LVL";
const regionOK=r=>r==="asia"||r==="europe";
const timeOK=t=>Number.isSafeInteger(t)&&t>0;
const epochOK=e=>typeof e==="string"&&e.trim()===e&&e.length>0&&e.length<=128;
export const emptyWarStrategy=epoch=>({version:1,epoch,changes:[]});
function normalize(raw){
 if(raw==null)return null;
 if((raw.region!==undefined&&!regionOK(raw.region))||raw.version!==1||!epochOK(raw.epoch)||!Array.isArray(raw.changes)||raw.changes.length>64)return undefined;
 const changes=[];
 for(const c of raw.changes){
  if(!modeOK(c?.mode)||!timeOK(c.at)||(changes.length&&(c.at<=changes.at(-1).at||c.mode===changes.at(-1).mode)))return undefined;
  changes.push({mode:c.mode,at:c.at});
 }
 return {version:1,epoch:raw.epoch,changes,...(raw.region?{region:raw.region}:{})};
}
export function readWarStrategy(raw,now,ready=true){
 const state=normalize(raw);
 if(!ready||!timeOK(now))return {mode:null,from:null,status:"unready",changes:[]};
 if(state===undefined||state?.changes.some(c=>c.at>now))return {mode:null,from:null,status:"invalid",changes:[]};
 const changes=state?.changes??[],last=changes.at(-1);
 return {mode:last?.mode??null,region:state?.region??null,from:last?.at??null,status:last?"active":"unset",changes};
}
export function planWarStrategyChange({main,expected,expectedRestoreRevision,role,mode,region,fromSeasonStart=false,now,newEpoch}){
 if(role!=="admin")throw Error("Brak uprawnień do zmiany strategii.");
 if((mode!==undefined&&!modeOK(mode))||(region!==undefined&&!regionOK(region))||(mode===undefined&&region===undefined)||typeof fromSeasonStart!=="boolean"||!timeOK(now)||!epochOK(newEpoch)||!main)throw Error("Nieprawidłowa strategia.");
 const current=normalize(main[WAR_STRATEGY_FIELD]),previous=normalize(expected);
 if(current===undefined||previous===undefined||JSON.stringify(current)!==JSON.stringify(previous)||(main.eventImportRestoreRevision??null)!==(expectedRestoreRevision??null))throw Error("Strategia lub sezon zmieniły się. Odśwież dane.");
 const state=current??emptyWarStrategy(newEpoch),last=state.changes.at(-1);
 if(last&&last.at>now)throw Error("Nieprawidłowy czas strategii.");
 const modeChanged=mode!==undefined&&last?.mode!==mode,regionChanged=region!==undefined&&state.region!==region;
 if(!modeChanged&&!regionChanged)return {changed:false,next:state};
 let changes=state.changes;
 if(modeChanged){
  if(changes.length>=64||last?.at>=now)throw Error("Nie można dopisać zmiany strategii.");
  if(last&&fromSeasonStart)throw Error("Tylko pierwszą strategię można zastosować od początku sezonu.");
  const dates=fromSeasonStart&&Array.isArray(main.walki)?main.walki.map(w=>timestamp(w?.data)).filter(t=>t!==null&&t<=now):[];
  const at=dates.length?Math.min(...dates):now;
  changes=[...changes,{mode,at}];
 }
 return {changed:true,next:{...state,changes,...(regionChanged?{region}:{})}};
}
