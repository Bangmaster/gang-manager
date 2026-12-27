
// Read-only briefing: no backend, timers, storage or mutation.
export const INTEL_RULES=Object.freeze({days:14,importantAbsences:2,exchangeMisses:2,exchangeSample:3,trend:25,trendSample:6,attendanceSample:4,attendancePct:80});
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const obj=o=>o!==null&&typeof o==="object"&&!Array.isArray(o);
const name=n=>typeof n==="string"&&n.trim().length>0;
const id=v=>typeof v==="string"&&v.trim()?v:Number.isSafeInteger(v)?String(v):null;
export const canonical=s=>String(s).normalize("NFD").replace(/\p{M}/gu,"").trim().toLowerCase().replace(/ł/g,"l");
export const timestamp=v=>{
 if(typeof v==="number")return Number.isFinite(v)&&v>0&&Number.isFinite(new Date(v).getTime())?v:null;
 if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2}))?$/.test(v))return null;
 const n=Date.parse(v),day=new Date(v.slice(0,10)+"T00:00:00Z");
 return Number.isFinite(n)&&Number.isFinite(day.getTime())&&day.toISOString().slice(0,10)===v.slice(0,10)?n:null;
};
const explicitSession=r=>id(r?.idRozpiski)!==id(r?.data)?id(r?.idRozpiski):null;
const sessionKey=r=>explicitSession(r)??id(r?.data)??id(r?.id);
export const validDamage=g=>!g.tylkoAktywnosc&&!g.konfliktOdczytu&&g.obrazeniaNiepewne!==true&&Number.isFinite(g.obrazenia)&&g.obrazenia>=0;
const confirmation=(r,nick)=>{
 const p=r.potwierdzone;
 if(!obj(p)||Object.keys(p).some(k=>k!==nick&&canonical(k)===canonical(nick)))return null;
 if(!own(p,nick))return false;
 return p[nick]===true?true:p[nick]===false?false:null;
};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function buildIntelligence({roster=[],walki=[],history=[],active=null,ready=false,now,performance}={}){
 const rules=INTEL_RULES,from=Number.isFinite(now)?now-rules.days*86400000:null;
 const result={strategy:performance?.selection??{mode:null,status:"unset",from:null},strategyFrom:performance?.from??null,from,to:now,ready:false,groups:{priority:[],support:[],recognition:[],guardian:[]},issues:[],battles:0,sessions:0};
 if(!ready||from===null||!Array.isArray(roster)||!Array.isArray(walki)||!Array.isArray(history)){
  result.issues.push("Dane nie są jeszcze gotowe lub potwierdzone. Rekomendacje wstrzymano.");return result;
 }
 result.ready=true;
 if(result.strategy.status==="invalid")result.issues.push("Strategia sezonu jest nieprawidłowa — ocena wyników wstrzymana.");
 const issue=s=>{if(!result.issues.includes(s))result.issues.push(s);},inWindow=t=>t!==null&&t>=from&&t<=now;
 const memberNames=new Map(),memberIds=new Map(),memberForms=new Map();
 for(const m of roster){
  if(!obj(m)||!name(m.nazwa)){issue("Niepełna tożsamość w składzie.");continue;}
  memberNames.set(m.nazwa,(memberNames.get(m.nazwa)||0)+1);
  memberForms.set(canonical(m.nazwa),(memberForms.get(canonical(m.nazwa))||0)+1);
  if(id(m.id)===null){issue("Niepełna tożsamość w składzie.");continue;}
  memberIds.set(id(m.id),(memberIds.get(id(m.id))||0)+1);
 }
 const members=new Map();
 for(const m of roster){
  if(!obj(m)||!name(m.nazwa)||id(m.id)===null)continue;
  if(memberNames.get(m.nazwa)!==1||memberIds.get(id(m.id))!==1||memberForms.get(canonical(m.nazwa))!==1){
   if(!result.groups.guardian.some(x=>x.name===m.nazwa))result.groups.guardian.push({name:m.nazwa,id:null,notes:["Niejednoznaczna tożsamość w aktualnym składzie."],blocked:true});
   continue;
  }
  members.set(m.nazwa,{name:m.nazwa,id:m.id,attendance:[],sessions:[],notes:new Set(),warUnsafe:false,tradeUnsafe:false});
 }
 let warUnsafe=false,tradeUnsafe=false;
 const battles=new Map();
 for(const w of walki){
  if(!obj(w)){warUnsafe=true;continue;}
  const ts=timestamp(w.data);
  if(ts===null||ts>now){warUnsafe=true;continue;}
  if(!inWindow(ts))continue;
  const key=id(w.id);
  if(key===null||!Array.isArray(w.gracze)){warUnsafe=true;continue;}
  const prev=battles.get(key);
  if(prev){if(!same(prev.w,w)){warUnsafe=true;prev.conflict=true;}continue;}
  battles.set(key,{w,ts,key});
 }
 for(const b of [...battles.values()].filter(b=>!b.conflict).sort((a,b)=>a.ts-b.ts||a.key.localeCompare(b.key))){
  result.battles++;const rows=new Map();
  for(const g of b.w.gracze){
   if(!obj(g)||!name(g.nazwa)){warUnsafe=true;continue;}
   if(!members.has(g.nazwa)){
    for(const m of members.values())if(canonical(m.name)===canonical(g.nazwa)){m.warUnsafe=true;m.notes.add("Niejednoznaczny nick w zapisie walki.");}
    continue;
   }
   const list=rows.get(g.nazwa)||[];list.push(g);rows.set(g.nazwa,list);
  }
  for(const [nick,list] of rows){
   const m=members.get(nick),g=list[0];
   if(list.some(x=>!same(x,g))){m.warUnsafe=true;m.notes.add("Sprzeczne wpisy gracza w jednej walce.");continue;}
   if(g.sugestiaNicku||g.konfliktAktywnosci||["memberId","identityManualMemberId","identityOverlapMemberId"].some(k=>g[k]!=null&&id(g[k])!==id(m.id))){m.warUnsafe=true;m.notes.add("Niepotwierdzona tożsamość lub obecność.");continue;}
   const evidence={id:b.key,ts:b.ts,label:typeof b.w.nazwa==="string"?b.w.nazwa:"Walka",important:b.w.wazna===true};
   const status=g.bylNaWalce;
   if(status!==true&&status!==false&&status!=="U"&&status!==null&&status!==undefined){m.warUnsafe=true;m.notes.add("Nieznany status obecności.");}
   m.attendance.push({...evidence,status:status??null});
  }
 }
 if(warUnsafe)issue("Niepełne lub sprzeczne dane walk — rekomendacje wstrzymane.");
 const activeKey=sessionKey(active),activeDate=timestamp(active?.data);
 if(active!=null&&(!obj(active)||activeKey===null||activeDate===null))tradeUnsafe=true;
 const archives=new Map(),explicitByTime=new Map();
 for(const r of history){
  const ts=timestamp(r?.data),key=explicitSession(r);
  if(!inWindow(ts)||!key)continue;
  const keys=explicitByTime.get(ts)||new Set();keys.add(key);explicitByTime.set(ts,keys);
 }
 for(const r of history){
  if(!obj(r)){tradeUnsafe=true;continue;}
  const ts=timestamp(r.data);
  if(ts===null||ts>now){tradeUnsafe=true;continue;}
  if(!inWindow(ts))continue;
  const candidates=explicitByTime.get(ts);
  if(active&&(sessionKey(r)===activeKey||(ts===activeDate&&(!explicitSession(r)||!explicitSession(active)))))continue;
  if(!explicitSession(r)&&candidates?.size>1){tradeUnsafe=true;continue;}
  const key=explicitSession(r)??(candidates?.size===1?[...candidates][0]:sessionKey(r));
  if(key===null){tradeUnsafe=true;continue;}
  if(active&&key===activeKey)continue;
  const revision=typeof r.id==="number"&&Number.isFinite(r.id)?r.id:typeof r.id==="string"&&/^\d+$/.test(r.id)?Number(r.id):null;
  const previous=archives.get(key);
  if(previous){
   if(same(previous.r,r))continue;
   if(previous.ts!==ts||revision===null||previous.revision===null||revision===previous.revision){previous.conflict=true;tradeUnsafe=true;continue;}
   if(revision>previous.revision&&!previous.conflict)archives.set(key,{r,ts,key,revision});
  }else archives.set(key,{r,ts,key,revision});
 }
 for(const s of [...archives.values()].filter(s=>!s.conflict).sort((a,b)=>b.ts-a.ts||(b.revision??0)-(a.revision??0)||String(a.key).localeCompare(String(b.key)))){
  const r=s.r;
  if(!Array.isArray(r.wymiany)||r.wymiany.some(w=>!obj(w)||!name(w.od))){tradeUnsafe=true;continue;}
  result.sessions++;const assigned=new Set(r.wymiany.map(w=>w.od));
  for(const m of members.values()){
   const variants=[...assigned].some(n=>n!==m.name&&canonical(n)===canonical(m.name));
   if(variants){m.tradeUnsafe=true;m.notes.add("Niejednoznaczny nick nadawcy w wymianie.");}
   if(assigned.has(m.name))m.sessions.push({id:s.key,ts:s.ts,label:typeof r.typWymiany==="string"?r.typWymiany:"Wymiana",status:variants?null:confirmation(r,m.name)});
  }
 }
 if(tradeUnsafe)issue("Niepełne lub sprzeczne dane archiwum wymian — rekomendacje przekrojowe wstrzymane.");
 for(const m of members.values()){
  const a=m.attendance,known=a.filter(x=>x.status===true||x.status===false),present=known.filter(x=>x.status===true).length;
  const absences=a.filter(x=>x.important&&x.status===false);
  const {trend,metric,damage,levels,qualityWarning}=performance?.brief.get(String(m.id))??{trend:null,metric:result.strategy.mode,damage:[],levels:[]};
  const sessions=m.sessions.slice(0,rules.exchangeSample),confirmed=sessions.filter(x=>x.status===true).length,missed=sessions.filter(x=>x.status===false).length,unknown=sessions.filter(x=>x.status===null).length;
  const attendancePct=known.length?100*present/known.length:null;
  const goodAttendance=known.length>=rules.attendanceSample&&attendancePct>=rules.attendancePct;
  const safeWar=!warUnsafe&&!m.warUnsafe,safeTrade=!tradeUnsafe&&!m.tradeUnsafe&&!unknown;
  if(known.length<rules.attendanceSample)m.notes.add("Za mało potwierdzonych statusów obecności.");
  if(metric&&qualityWarning&&trend!==null)m.notes.add("Analiza uwzględnia zapisane wyniki z ostrzeżeniami jakości. Sprawdź odczyty przed decyzją.");
  if(metric&&trend===null)m.notes.add("Za mało wiarygodnych wyników od zmiany strategii lub zerowa baza formy.");
  if(sessions.length<rules.exchangeMisses)m.notes.add("Za mało przypisanych sesji wymian.");
  if(unknown)m.notes.add("Brak wiarygodnej mapy lub jednoznacznego statusu potwierdzenia sesji.");
  if(!safeWar)m.notes.add("Dane walk wymagają weryfikacji.");
  if(!safeTrade)m.notes.add("Dane wymian wymagają weryfikacji.");
  const row={name:m.name,id:m.id,absences,attendance:{present,known:known.length,unknown:a.filter(x=>x.status==null).length,excused:a.filter(x=>x.status==="U").length,pct:attendancePct},trend,metric,damage,levels,qualityWarning,sessions,confirmed,missed,unknown,notes:[...m.notes]};
  if(safeWar&&safeTrade&&absences.length>=rules.importantAbsences&&missed>=rules.exchangeMisses)result.groups.priority.push(row);
  else if(safeWar&&goodAttendance&&trend!==null&&trend<=-rules.trend)result.groups.support.push(row);
  else if(safeWar&&safeTrade&&goodAttendance&&trend!==null&&trend>=rules.trend&&sessions.length===rules.exchangeSample&&confirmed===rules.exchangeSample&&!absences.length)result.groups.recognition.push(row);
  else if(row.notes.length)result.groups.guardian.push({...row,blocked:!safeWar||!safeTrade||known.length<rules.attendanceSample||trend===null});
 }
 result.groups.priority.sort((a,b)=>b.absences.length-a.absences.length||b.missed-a.missed||a.name.localeCompare(b.name));
 result.groups.support.sort((a,b)=>a.trend-b.trend||a.name.localeCompare(b.name));
 result.groups.recognition.sort((a,b)=>b.trend-a.trend||a.name.localeCompare(b.name));
 result.groups.guardian.sort((a,b)=>a.name.localeCompare(b.name));
 return result;
}
