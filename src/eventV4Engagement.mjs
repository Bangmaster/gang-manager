// Isolated EVENT engagement; no persistence or production wiring.
function engagementFactory(){
 const DAY=86400000;
 const weights=Object.freeze({attendance:.4,levels:.4,combat:.2});
 const id=v=>typeof v==="string"&&v.trim()?v:Number.isSafeInteger(v)?String(v):null;
 const ts=v=>{
  if(typeof v==="number")return Number.isFinite(v)&&Number.isFinite(new Date(v).getTime())?v:null;
  if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(v))return null;
  const n=Date.parse(v),d=new Date(v.slice(0,10)+"T00:00:00Z");
  return Number.isFinite(n)&&Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v.slice(0,10)?n:null;
 };
 const canonical=s=>s.normalize("NFD").replace(/\p{M}/gu,"").trim().toLowerCase().replace(/ł/g,"l");
 const level=v=>Number.isSafeInteger(v)&&v>0;
 const knownStatus=v=>v===true||v===false;
 function rank(values,ids){
  const known=ids.filter(k=>values[k]!==null),n=known.length;
  return Object.fromEntries(ids.map(k=>[k,values[k]===null||n<2?.5:(known.filter(q=>values[q]<values[k]).length+(known.filter(q=>values[q]===values[k]).length-1)/2)/(n-1)]));
 }
 function build({members,walki,seasonStart,now,ready=false}={}){
  if(!Array.isArray(members)||members.length<1||members.length>20)throw Error("Invalid roster");
  const people=members.map(p=>{const k=id(p?.id);if(k===null||typeof p?.nazwa!=="string"||!p.nazwa.trim())throw Error("Invalid identity");return {id:k,name:p.nazwa,form:canonical(p.nazwa)}});
  const ids=people.map(p=>p.id);if(new Set(ids).size!==ids.length)throw Error("Duplicate member ID");
  const start=ts(seasonStart),end=ts(now),neutral=Object.fromEntries(ids.map(k=>[k,.5]));
  const result={engagement:neutral,weights,periods:null,observations:0,ready:false,combatEnabled:false,identityBasis:"exact-current-roster-nickname",issues:[]};
  const issue=s=>{if(!result.issues.includes(s))result.issues.push(s)};
  if(!ready||start===null||end===null||start>end||!Array.isArray(walki)){issue("Season or source not ready");return result}
  const ambiguous=new Set(people.filter(p=>people.filter(q=>q.form===p.form).length!==1).map(p=>p.id));
  if(ambiguous.size)issue("Ambiguous roster identity");
  const byName=new Map(people.filter(p=>!ambiguous.has(p.id)).map(p=>[p.name,p]));
  const wars=new Map();
  for(const w of walki){
   const at=ts(w?.data),k=id(w?.id);
   if(at===null){issue("Invalid battle date");continue}
   if(at<start||at>end)continue;
   if(k===null||!Array.isArray(w.gracze)){issue("Invalid battle record");continue}
   if(wars.has(k)){wars.get(k).duplicate=true;issue("Duplicate battle ID");continue}
   wars.set(k,{w,at,duplicate:false});
  }
  const evidence=new Map(ids.map(k=>[k,[]]));
  for(const {w,at,duplicate} of [...wars.values()].sort((a,b)=>a.at-b.at)){
   if(duplicate)continue;result.observations++;
   const counts=new Map();
   for(const g of w.gracze)if(typeof g?.nazwa==="string"){const f=canonical(g.nazwa);counts.set(f,(counts.get(f)||0)+1)}
   for(const g of w.gracze){
    const p=byName.get(g?.nazwa);if(!p)continue;
    if(counts.get(p.form)!==1||g.konfliktOdczytu){issue("Conflicting player observation");continue}
    evidence.get(p.id).push({at,attendance:knownStatus(g.bylNaWalce)?g.bylNaWalce:null,level:g.poziomAktNiepewny!==true&&level(g.poziomAkt)?g.poziomAkt:null});
   }
  }
  const periods={};
  for(const [name,from] of [["season",start],["recent",Math.max(start,end-7*DAY)]]){
   const attendance=Object.create(null),levels=Object.create(null),details=Object.create(null);
   for(const k of ids){
    const rows=evidence.get(k).filter(r=>r.at>=from),a=rows.filter(r=>r.attendance!==null),l=rows.filter(r=>r.level!==null);
    const separated=a.length>=2&&a.at(-1).at-a[0].at>=DAY;
    attendance[k]=separated?a.filter(r=>r.attendance).length/a.length:null;
    const valid=l.length>=2&&l.at(-1).at-l[0].at>=DAY&&!l.some((r,i)=>i>0&&r.level<l[i-1].level);
    levels[k]=valid?(l.at(-1).level-l[0].level)/((l.at(-1).at-l[0].at)/DAY):null;
    details[k]={attendanceKnown:a.length,levelKnown:l.length,attendanceRate:attendance[k],levelsPerDay:levels[k],combat:null};
   }
   const aRank=rank(attendance,ids),lRank=rank(levels,ids);
   periods[name]={from,to:end,details,scores:Object.fromEntries(ids.map(k=>[k,{attendance:aRank[k],levels:lRank[k],combat:.5,index:weights.attendance*aRank[k]+weights.levels*lRank[k]+weights.combat*.5}]))};
  }
  result.ready=true;result.periods=periods;
  result.engagement=Object.fromEntries(ids.map(k=>[k,Math.round((periods.season.scores[k].index+periods.recent.scores[k].index)*500000)/1000000]));
  return result;
 }
 return {buildEventEngagement:build,EVENT_ENGAGEMENT_WEIGHTS:weights};
}
export const {buildEventEngagement,EVENT_ENGAGEMENT_WEIGHTS}=engagementFactory();
