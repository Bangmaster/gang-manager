// Season list shared by Records and FAMILY TIMES, so both count exactly the same battles.
import {timestamp} from "./intelligence.mjs";
import {verifiedBattles} from "./leadership.mjs";
import {buildWarStatistics} from "./warStatistics.mjs";
// Every readable archived season counts. A battle already seen in a newer season is not counted twice.
export function seasonList(statistics,walki,archive,now){
 const seen=new Set(verifiedBattles(walki,now).rows.map(b=>b.id)),dates=new Set();
 const old=(Array.isArray(archive)?archive:[]).filter(s=>s&&Array.isArray(s.walki)&&timestamp(s.data)!==null&&timestamp(s.data)<=now)
  .sort((a,b)=>timestamp(b.data)-timestamp(a.data)).flatMap(s=>{
   const ts=timestamp(s.data);
   if(dates.has(ts))return [];
   dates.add(ts);
   const scan=verifiedBattles(s.walki,now),fresh=scan.rows.filter(b=>!seen.has(b.id));
   for(const b of fresh)seen.add(b.id);
   if(!fresh.length)return [];
   return [{key:String(s.data),label:typeof s.sezon==="string"&&s.sezon.trim()?s.sezon:"Sezon bez nazwy",ts,skipped:scan.invalid,
    statistics:buildWarStatistics({walki:fresh.map(b=>b.w),roster:[],now})}];
  });
 return [{key:"current",label:"Bieżący sezon",ts:now,skipped:verifiedBattles(walki,now).invalid,statistics},...old];
}
