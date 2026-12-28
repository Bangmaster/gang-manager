// FAMILY calendar: date-only events, Poland time, no predicted entries written to storage.
// "retired" types cannot be chosen for new events, but stay defined so that
// events already saved with them keep their name, icon and statistics.
export const EVENT_TYPES=Object.freeze({
 "złote":{icon:"⭐",label:"Złota wymiana",color:"#e4b85e"},
 diamentowe:{icon:"💎",label:"Diamentowa wymiana",color:"#79d4ff"},
 zwykla_wymiana:{icon:"🔄",label:"Zwykła wymiana",color:"#c9c2b6"},
 event_wymiana:{icon:"🎉",label:"Wymiana EVENT",color:"#78d6a0"},
 card_heist:{icon:"🎯",label:"Card Heist",color:"#bea3ff"},
 // Emoji has no casino chip: views draw it, plain-text lists use the icon.
 house_of_risk:{icon:"🎰",chip:true,label:"House of Risk",color:"#e5484d"},
 event6h_tak:{icon:"✅",label:"Event 6H – tak",color:"#78d6a0",retired:true},
 event6h_nie:{icon:"❌",label:"Event 6H – nie",color:"#f58c8c",retired:true},
 karty2x:{icon:"🃏",label:"Karty 2×",color:"#f2a0ef",retired:true},
 specjalne:{icon:"🏆",label:"Wydarzenie specjalne",color:"#e4b85e"},
 inne:{icon:"📌",label:"Inne wydarzenie",color:"#d4b8aa"}
});
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const fail=message=>{throw Error(message);};
export const eventType=type=>own(EVENT_TYPES,type)?EVENT_TYPES[type]:EVENT_TYPES.inne;
// Types offered in the form; an edited event keeps its own retired type.
export const selectableTypes=current=>Object.entries(EVENT_TYPES).filter(([id,t])=>!t.retired||id===current);
// Legend of the viewed month ("YYYY-MM"): less common types only when used.
export const legendTypes=(events,month)=>Object.entries(EVENT_TYPES).filter(([id,t])=>(!t.retired&&id!=="specjalne")||
 Object.entries(events).some(([day,rows])=>day.startsWith(month+"-")&&rows.some(e=>e.typ===id)));
// COMMAND asks about these until one of them is recorded for the day.
export const REMINDER_TYPES=Object.freeze(["card_heist","house_of_risk"]);
export const reminderNeeded=(events,day)=>!(events[day]??[]).some(e=>REMINDER_TYPES.includes(e.typ));
export const eventName=e=>e.typ==="inne"||!own(EVENT_TYPES,e.typ)?e.tekst||eventType(e.typ).label:eventType(e.typ).label;
export const dayKey=(year,month,day)=>`${year}-${String(month+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
export function validDay(key){
 if(typeof key!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(key)||key<"1900-01-01"||key>"9999-12-31")return false;
 const d=new Date(key+"T00:00:00Z");
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===key;
}
const dayNumber=key=>Date.parse(key+"T00:00:00Z")/86400000;
export function shiftDay(key,delta){
 if(!validDay(key)||!Number.isInteger(delta))fail("Nieprawidłowa data.");
 return new Date((dayNumber(key)+delta)*86400000).toISOString().slice(0,10);
}
const warsaw=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Warsaw",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"});
export function publicationTiming(now=Date.now()){
 const parts=Object.fromEntries(warsaw.formatToParts(new Date(now)).map(x=>[x.type,x.value]));
 const day=`${parts.year}-${parts.month}-${parts.day}`;
 return {day,cycleDay:Number(parts.hour)<21?shiftDay(day,-1):day};
}
export function warsawDay(now=Date.now()){return publicationTiming(now).day;}
// Strict read prevents destructive overwrite of a corrupt calendar. Legacy
// empty [] and the previously used dYYYY_MM_DD key are accepted.
export function readCalendar(raw){
 if(raw===undefined)return {};
 if(typeof raw!=="string")fail("Kalendarz ma nieprawidłowy format. Nie zmieniono danych.");
 let parsed;try{parsed=JSON.parse(raw);}catch{fail("Kalendarz ma nieprawidłowy JSON. Nie zmieniono danych.");}
 if(Array.isArray(parsed)&&parsed.length===0)return {};
 if(!plain(parsed))fail("Kalendarz ma nieprawidłową strukturę. Nie zmieniono danych.");
 const result={};
 for(const [key,entries] of Object.entries(parsed)){
  const day=key.replace(/^d(\d{4})_(\d{2})_(\d{2})$/,"$1-$2-$3");
  if(!validDay(day)||!Array.isArray(entries))fail("Kalendarz zawiera nieprawidłowy dzień. Nie zmieniono danych.");
  const list=result[day]??[];
  for(const e of entries){
   if(!plain(e)||!["number","string"].includes(typeof e.id)||!String(e.id).length||typeof e.typ!=="string"||typeof e.tekst!=="string")fail("Kalendarz zawiera nieprawidłowy wpis. Nie zmieniono danych.");
   if(e.source==="publication"){
    if((e.cycleDay!==undefined&&!validDay(e.cycleDay))||(e.publicationDay!==undefined&&!validDay(e.publicationDay))||(e.corrected!==undefined&&typeof e.corrected!=="boolean"))fail("Kalendarz zawiera nieprawidłowe dane publikacji.");
   }
   const previous=list.find(x=>x.id===e.id);
   if(previous){if(JSON.stringify(previous)!==JSON.stringify(e))fail("Kalendarz zawiera sprzeczne wpisy. Nie zmieniono danych.");}
   else list.push(e);
  }
  if(list.length)result[day]=list;
 }
 return result;
}
const normalized=s=>s.trim().replace(/\s+/g," ").toLocaleLowerCase("pl");
export function eventGroup(e){return e.typ==="inne"||!own(EVENT_TYPES,e.typ)?JSON.stringify([e.typ,normalized(e.tekst)]):e.typ;}
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function publicationType(kind){return kind==="złote"||kind==="diamentowe"?kind:kind==="event"?"event_wymiana":null;}
// Metadata lives next to the legacy eventy JSON in the same document. No
// hidden/tombstone entries are placed in the visible calendar or its history.
export function readCalendarMeta(raw){
 if(raw===undefined)return {trustedFrom:null,suppressed:[]};
 let value;try{value=JSON.parse(raw);}catch{fail("Kalendarz ma nieprawidłowe ustawienia.");}
 if(typeof raw!=="string"||!plain(value)||!own(value,"trustedFrom")||
    (value.trustedFrom!==null&&!validDay(value.trustedFrom))||!Array.isArray(value.suppressed))fail("Kalendarz ma nieprawidłowe ustawienia.");
 for(const e of value.suppressed){
  if(!plain(e)||!["złote","diamentowe","event_wymiana"].includes(e.typ)||
     (e.cycleDay!==null&&!validDay(e.cycleDay))||typeof e.planId!=="string"||!e.planId)fail("Kalendarz ma nieprawidłową historię usunięć.");
 }
 return value;
}
const entriesOf=events=>Object.entries(events).flatMap(([date,rows])=>rows.map(e=>({date,e})));
export const isCalendarLeader=role=>role==="admin"||role==="zastepca";
export function publicationNeedsReview(e,date){return e.source==="publication"&&!!e.cycleDay&&e.cycleDay!==date&&!e.corrected;}
export function calendarPublication(events,{kind,day,cycleDay=day,planId,previous},meta=readCalendarMeta()){
 const typ=publicationType(kind);
 if(!typ)return events;
 if(!validDay(day)||!validDay(cycleDay)||typeof planId!=="string"||!planId)fail("Nieprawidłowe dane publikacji kalendarza.");
 if(meta.suppressed.some(e=>e.typ===typ&&(e.planId===planId||e.cycleDay===cycleDay||
    (previous?.cycleDay===cycleDay&&e.planId===previous.planId))))return events;
 const all=entriesOf(events),id=`auto:${typ}:cycle:${cycleDay}`;
 const matches=all.filter(({e})=>e.source==="publication"&&(e.planId===planId||
   (e.typ===typ&&(e.cycleDay===cycleDay||(!e.cycleDay&&previous?.cycleDay===cycleDay&&e.planId===previous.planId)))));
 if(matches.length>1||matches.some(({e})=>e.typ!==typ||all.filter(row=>row.e.id===e.id).length!==1))fail("Konflikt identyfikatora wydarzenia.");
 const old=matches[0];
 if(old){
  if(old.e.planId===planId&&old.e.cycleDay)return events;
  // New publication of the same exchange updates only the link, never
  // an administrator's correction or the original publication day.
  const next={...old.e,planId,cycleDay:old.e.cycleDay??cycleDay,publicationDay:old.e.publicationDay??old.date};
  return {...events,[old.date]:events[old.date].map(e=>e.id===old.e.id?next:e)};
 }
 if(all.some(({e})=>e.id===id))fail("Konflikt identyfikatora wydarzenia.");
 // A manual record on the actual exchange start day already covers the event.
 if((events[cycleDay]??[]).some(e=>e.source!=="publication"&&e.typ===typ))return events;
 // Two exchanges may be published on one civil day (before and after 21:00).
 return {...events,[day]:[...(events[day]??[]),{id,typ,tekst:eventType(typ).label,source:"publication",planId,cycleDay,publicationDay:day}]};
}
function manualEntry(id,typ,title,note){
 if(typeof id!=="string"&&typeof id!=="number")fail("Brak identyfikatora wydarzenia.");
 if(String(id).startsWith("auto:")||!String(id).length||!own(EVENT_TYPES,typ))fail("Nieprawidłowy typ lub identyfikator wydarzenia.");
 const tekst=(typ==="inne"?String(title??"").trim():eventType(typ).label);
 const notatka=String(note??"").trim();
 if(!tekst||tekst.length>120||notatka.length>400)fail("Podaj nazwę (do 120 znaków) i opis (do 400 znaków).");
 return {id,typ,tekst,...(notatka?{notatka}:{})};
}
// Mutate only against a fresh server snapshot. Stale edit/delete must not
// erase another administrator's work; add retries use an immutable id.
export function mutateCalendar(events,request,role,legacyCycle){
 const {action,day,id,typ,title,note,fromDay,expected}=request??{};
 if(!["add","edit","delete"].includes(action))fail("Nieznana operacja kalendarza.");
 if(!validDay(day)||((action==="edit"||action==="delete")&&!validDay(fromDay)))fail("Nieprawidłowa data wydarzenia.");
 const next={...events};
 let entry=null;
 if(action==="add"){
  entry=manualEntry(id,typ,title,note);
  const existing=entriesOf(events).filter(({e})=>e.id===id);
  if(existing.length){if(existing.length===1&&existing[0].date===day&&same(existing[0].e,entry))return events;fail("Identyfikator wydarzenia już istnieje.");}
 }else{
  const rows=events[fromDay]??[],current=rows.find(e=>e.id===id);
  if(!current||!same(current,expected)||entriesOf(events).filter(({e})=>e.id===id).length!==1)fail("Wydarzenie zmieniło się. Otwórz aktualne dane i spróbuj ponownie.");
  if(current.source==="publication"){
   if(role!=="admin")fail("Tylko administrator może zmieniać automatyczne wydarzenia.");
   if(action==="edit"){
    if(typ!==current.typ||day>(current.publicationDay??fromDay)||typeof current.planId!=="string"||!current.planId)fail("Nieprawidłowa korekta automatycznego wydarzenia.");
    const notatka=String(note??"").trim();
    if(notatka.length>400)fail("Opis może mieć do 400 znaków.");
    entry={...current,publicationDay:current.publicationDay??fromDay,cycleDay:current.cycleDay??legacyCycle??day,corrected:true};
    delete entry.notatka;if(notatka)entry.notatka=notatka;
   }
  }else if(action==="edit"){
   const rest={...current};delete rest.notatka;
   entry={...rest,...manualEntry(id,typ,title,note)};
  }
  next[fromDay]=rows.filter(e=>e.id!==id);
  if(!next[fromDay].length)delete next[fromDay];
 }
 if(entry){
  const rows=next[day]??[];
  if(rows.some(e=>e.id===id||(eventGroup(e)===eventGroup(entry)&&
    // Allow confirmation in place if a different exchange was published
    // that same day; moving onto another recorded start remains blocked.
    !(action==="edit"&&fromDay===day&&entry.source==="publication"&&e.source==="publication"&&e.cycleDay&&entry.cycleDay!==e.cycleDay))))fail("Takie wydarzenie jest już zapisane w tym dniu.");
  next[day]=[...rows,entry];
 }
 return next;
}
export function mutateCalendarState(events,meta,request,role,legacyCycle){
 if(!isCalendarLeader(role))fail("Brak uprawnień do kalendarza.");
 if(request?.action==="trustedFrom"){
  if(role!=="admin")fail("Tylko administrator może zmieniać ustawienia analizy.");
  const {trustedFrom,expected}=request;
  if(trustedFrom!==null&&!validDay(trustedFrom))fail("Nieprawidłowa data początku historii.");
  if(expected!==meta.trustedFrom)fail("Ustawienia zmieniły się. Otwórz aktualne dane.");
  return {events,meta:trustedFrom===expected?meta:{...meta,trustedFrom}};
 }
 const next=mutateCalendar(events,request,role,legacyCycle);
 const original=events[request.fromDay]?.find(e=>e.id===request.id);
 if(request.action==="delete"&&original?.source==="publication"){
  if(typeof original.planId!=="string"||!original.planId)fail("Brak identyfikatora publikacji.");
  const record={typ:original.typ,cycleDay:original.cycleDay??legacyCycle??null,planId:original.planId};
  // Reject malformed legacy publication metadata before any transaction write.
  const nextMeta=readCalendarMeta(JSON.stringify({...meta,suppressed:[...meta.suppressed,record]}));
  return {events:next,meta:nextMeta};
 }
 return {events:next,meta};
}
export function eventGroups(events){
 const groups=new Map();
 for(const rows of Object.values(events))for(const e of rows){const key=eventGroup(e);if(!groups.has(key))groups.set(key,{key,label:eventName(e),icon:eventType(e.typ).icon});}
 return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label,"pl"));
}
const percentile=(values,p)=>{
 const sorted=[...values].sort((a,b)=>a-b),i=(sorted.length-1)*p,lo=Math.floor(i),hi=Math.ceil(i);
 return sorted[lo]+(sorted[hi]-sorted[lo])*(i-lo);
};
export function calendarStats(events,group,today,trustedFrom=null){
 if(!validDay(today)||(trustedFrom!==null&&!validDay(trustedFrom)))fail("Nieprawidłowa data odniesienia.");
 const days=Object.entries(events).filter(([d,rows])=>d<=today&&rows.some(e=>eventGroup(e)===group)).map(([d])=>d).sort();
 const intervals=days.slice(1).map((d,i)=>dayNumber(d)-dayNumber(days[i]));
 const trustedDays=trustedFrom?days.filter(d=>d>=trustedFrom&&events[d].some(e=>eventGroup(e)===group&&!publicationNeedsReview(e,d))):[];
 const gaps=trustedDays.slice(1).map((d,i)=>dayNumber(d)-dayNumber(trustedDays[i]));
 const last=days.at(-1)??null,median=gaps.length?percentile(gaps,.5):null;
 const min=gaps.length?Math.min(...gaps):null,max=gaps.length?Math.max(...gaps):null;
 const pending=trustedFrom?Object.entries(events).some(([d,rows])=>d<=today&&d>=trustedFrom&&rows.some(e=>eventGroup(e)===group&&publicationNeedsReview(e,d))):false;
 let forecast=null;
 if(gaps.length>=4&&!pending){
  // Empirical middle half of past intervals, widened by at least one day.
  // This is a conservative heuristic, not a statistical confidence interval.
  const lower=Math.max(1,Math.floor(Math.min(percentile(gaps,.25),median-1)));
  const upper=Math.ceil(Math.max(percentile(gaps,.75),median+1));
  const irregular=min<median/2||max>median*2||upper-lower>median;
  const confidence=irregular||trustedDays.length<8?"low":trustedDays.length<12||upper-lower>median/2?"medium":"high";
  forecast={from:shiftDay(last,lower),to:shiftDay(last,upper),confidence,irregular};
 }
 return {days,intervals,trustedDays,gaps,last,since:last?dayNumber(today)-dayNumber(last):null,median,min,max,pending,forecast};
}
export function upcomingCalendar(events,today){
 const until=shiftDay(today,29);
 return Object.entries(events).filter(([day])=>day>=today&&day<=until).sort(([a],[b])=>a.localeCompare(b));
}
