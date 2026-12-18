// FAMILY calendar: date-only events, Poland time, no predicted entries written to storage.
export const EVENT_TYPES=Object.freeze({
 "złote":{icon:"⭐",label:"Złota wymiana",color:"#e4b85e"},
 diamentowe:{icon:"💎",label:"Diamentowa wymiana",color:"#79d4ff"},
 event_wymiana:{icon:"🎉",label:"Wymiana EVENT",color:"#78d6a0"},
 card_heist:{icon:"🎯",label:"Card Heist",color:"#bea3ff"},
 event6h_tak:{icon:"✅",label:"Event 6H – tak",color:"#78d6a0"},
 event6h_nie:{icon:"❌",label:"Event 6H – nie",color:"#f58c8c"},
 karty2x:{icon:"🃏",label:"Karty 2×",color:"#f2a0ef"},
 specjalne:{icon:"🏆",label:"Wydarzenie specjalne",color:"#e4b85e"},
 inne:{icon:"📌",label:"Inne wydarzenie",color:"#d4b8aa"}
});
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const plain=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const fail=message=>{throw Error(message);};
export const eventType=type=>own(EVENT_TYPES,type)?EVENT_TYPES[type]:EVENT_TYPES.inne;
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
const warsaw=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Warsaw",year:"numeric",month:"2-digit",day:"2-digit"});
export function warsawDay(now=Date.now()){
 const parts=Object.fromEntries(warsaw.formatToParts(new Date(now)).map(x=>[x.type,x.value]));
 return `${parts.year}-${parts.month}-${parts.day}`;
}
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
export function calendarPublication(events,{kind,day,planId}){
 const typ=publicationType(kind);
 if(!typ)return events;
 if(!validDay(day)||typeof planId!=="string"||!planId)fail("Nieprawidłowe dane publikacji kalendarza.");
 const rows=events[day]??[],id=`auto:${typ}:${day}`;
 const old=rows.find(e=>e.id===id);
 if(old){
  if(old.source!=="publication"||old.typ!==typ)fail("Konflikt identyfikatora wydarzenia.");
  if(old.planId===planId)return events;
  return {...events,[day]:rows.map(e=>e.id===id?{...e,planId}:e)};
 }
 // Already logged manually: keep the original note and avoid a second event.
 if(rows.some(e=>e.typ===typ))return events;
 return {...events,[day]:[...rows,{id,typ,tekst:eventType(typ).label,source:"publication",planId}]};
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
export function mutateCalendar(events,request){
 const {action,day,id,typ,title,note,fromDay,expected}=request??{};
 if(!["add","edit","delete"].includes(action))fail("Nieznana operacja kalendarza.");
 if(!validDay(day)||((action==="edit"||action==="delete")&&!validDay(fromDay)))fail("Nieprawidłowa data wydarzenia.");
 const entry=action==="delete"?null:manualEntry(id,typ,title,note);
 const next={...events};
 if(action==="add"){
  const existing=Object.entries(events).flatMap(([date,rows])=>rows.filter(e=>e.id===id).map(e=>({date,e})));
  if(existing.length){if(existing.length===1&&existing[0].date===day&&same(existing[0].e,entry))return events;fail("Identyfikator wydarzenia już istnieje.");}
 }else{
  const rows=events[fromDay]??[],current=rows.find(e=>e.id===id);
  if(!current||current.source==="publication"||!same(current,expected))fail("Wydarzenie zmieniło się. Otwórz aktualne dane i spróbuj ponownie.");
  if(action==="edit"){
   // Preserve unrelated legacy metadata; update the editable fields only.
   const rest={...current};delete rest.notatka;
   Object.assign(entry,{...rest,...entry});
  }
  next[fromDay]=rows.filter(e=>e.id!==id);
  if(!next[fromDay].length)delete next[fromDay];
 }
 if(entry){
  const rows=next[day]??[];
  if(rows.some(e=>e.id===id||eventGroup(e)===eventGroup(entry)))fail("Takie wydarzenie jest już zapisane w tym dniu.");
  next[day]=[...rows,entry];
 }
 return next;
}
export function eventGroups(events){
 const groups=new Map();
 for(const rows of Object.values(events))for(const e of rows){const key=eventGroup(e);if(!groups.has(key))groups.set(key,{key,label:eventName(e),icon:eventType(e.typ).icon});}
 return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label,"pl"));
}
export function calendarStats(events,group,today){
 if(!validDay(today))fail("Nieprawidłowa data odniesienia.");
 const days=Object.entries(events).filter(([d,rows])=>d<=today&&rows.some(e=>eventGroup(e)===group)).map(([d])=>d).sort();
 const intervals=days.slice(1).map((d,i)=>dayNumber(d)-dayNumber(days[i]));
 const last=days.at(-1)??null,mean=intervals.length?intervals.reduce((a,b)=>a+b,0)/intervals.length:null;
 return {days,intervals,last,since:last?dayNumber(today)-dayNumber(last):null,mean,min:intervals.length?Math.min(...intervals):null,max:intervals.length?Math.max(...intervals):null,
  estimate:intervals.length>=2?shiftDay(last,Math.round(mean)):null};
}
export function upcomingCalendar(events,today){
 const until=shiftDay(today,29);
 return Object.entries(events).filter(([day])=>day>=today&&day<=until).sort(([a],[b])=>a.localeCompare(b));
}
