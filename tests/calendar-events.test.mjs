import test from "node:test";
import assert from "node:assert/strict";
import {reminderNeeded,EVENT_TYPES,selectableTypes,legendTypes,eventName,eventType,warsawDay,publicationTiming,validDay,shiftDay,readCalendar,readCalendarMeta,calendarPublication,mutateCalendar,mutateCalendarState,calendarStats,eventGroup,upcomingCalendar,publicationNeedsReview} from "../src/calendarEvents.mjs";
const day="2026-12-18",evt=(id,typ="card_heist",tekst="Card Heist")=>({id,typ,tekst});
const add=(id,typ="card_heist",d=day)=>({action:"add",id,typ,day:d,title:"",note:""});
test("Calendar Warsaw day at UTC midnight, DST, leap/year boundaries",()=>{
 assert.equal(warsawDay(Date.parse("2026-12-31T23:10:00Z")),"2027-01-01");
 assert.equal(warsawDay(Date.parse("2026-07-01T22:15:00Z")),"2026-07-02");
 assert.equal(shiftDay("2028-02-28",1),"2028-02-29");assert.equal(shiftDay("2026-12-31",1),"2027-01-01");
 assert.equal(validDay("2026-02-29"),false);assert.equal(validDay("2026-01-32"),false);
 assert.equal(shiftDay("2026-03-29",1),"2026-03-30");
});
test("Calendar preserves old entries and accepts empty legacy and alias keys",()=>{
 const a=evt(123,"złote","Notatka"),b=evt("b","unknown","Inny");
 assert.deepEqual(readCalendar(JSON.stringify({[day]:[a],d2026_12_18:[b]})),{[day]:[a,b]});
 assert.deepEqual(readCalendar("[]"),{});assert.deepEqual(readCalendar(undefined),{});
 for(const bad of ["bad","null","[1]",'{"x":[]}',JSON.stringify({[day]:[{}]})])assert.throws(()=>readCalendar(bad));
});
test("Automatic publication only once per day per type, retains history and manual notes",()=>{
 const before={[day]:[evt("a")]},p={kind:"diamentowe",day,planId:"r1"};
 const first=calendarPublication(before,p),second=calendarPublication(first,{...p,planId:"r2"});
 assert.equal(first[day].length,2);assert.equal(second[day].length,2);
 assert.equal(second[day][1].planId,"r2");assert.deepEqual(second[day][0],before[day][0]);
 assert.equal(calendarPublication(second,{...p,planId:"r2"}),second);
 assert.equal(calendarPublication(before,{...p,kind:"unknown"}),before);
 const manual={[day]:[evt(1,"diamentowe","Ręcznie")]};
 assert.equal(calendarPublication(manual,p),manual);
 assert.equal(calendarPublication(second,{...p,kind:"event"})[day][2].typ,"event_wymiana");
 assert.equal(calendarPublication(second,{...p,day:shiftDay(day,1)} )[shiftDay(day,1)].length,1);
});
test("Manual mutations prevent duplicate, stale and unauthorized auto edit/delete; support backdating and retry",()=>{
 const r=add("a"),one=mutateCalendar({},r);assert.equal(mutateCalendar(one,r),one);
 assert.throws(()=>mutateCalendar(one,add("b")),/już zapisane/);
 const old=one[day][0],edit={...r,action:"edit",day:"2026-12-02",fromDay:day,expected:old,note:"Historia"};
 const two=mutateCalendar(one,edit);assert.equal(two[day],undefined);assert.equal(two[edit.day][0].notatka,"Historia");
 assert.throws(()=>mutateCalendar(two,{...edit,note:"Stara zmiana"}),/zmieniło/);
 const e=two[edit.day][0],three=mutateCalendar(two,{...edit,fromDay:edit.day,expected:e,note:""});
 assert.equal(three[edit.day][0].notatka,undefined);
 const auto=calendarPublication({}, {kind:"złote",day,planId:"x"}),entry=auto[day][0];
 assert.throws(()=>mutateCalendar(auto,{action:"delete",day,fromDay:day,id:entry.id,expected:entry},"zastepca"),/Tylko administrator/);
 assert.throws(()=>mutateCalendar({},add("a","bad")),/Nieprawidłowy/);
});
test("Calendar requires trusted history and five distinct starts, excludes future and never writes prediction",()=>{
 const e=evt("a"),events={"2026-07-24":[e],"2026-11-20":[e],"2026-11-27":[e,e],"2026-12-04":[e],"2026-12-11":[e],[day]:[e],"2026-12-25":[e]};
 const group=eventGroup(e),before=JSON.stringify(events);
 const missing=calendarStats(events,group,day);assert.equal(missing.forecast,null);assert.equal(missing.median,null);
 const stats=calendarStats(events,group,day,"2026-11-20");
 assert.equal(stats.days.length,6);assert.deepEqual(stats.gaps,[7,7,7,7]);assert.equal(stats.median,7);
 assert.deepEqual(stats.forecast,{from:"2026-12-24",to:"2026-12-26",confidence:"low",irregular:false});
 assert.equal(stats.since,0);assert.equal(calendarStats(events,group,day,"2026-11-27").forecast,null);
 assert.deepEqual(upcomingCalendar(events,day).map(([d])=>d),[day,"2026-12-25"]);
 assert.equal(JSON.stringify(events),before);
});
test("Calendar robust median and range, unequal intervals and confidence reflect data quality",()=>{
 const e=evt("x"),days=["2026-01-01","2026-01-08","2026-01-15","2026-01-22","2026-03-15","2026-03-22"];
 const events=Object.fromEntries(days.map(day=>[day,[e]]));
 const stats=calendarStats(events,"card_heist","2026-03-30","2026-01-01");
 assert.equal(stats.median,7);assert.equal(stats.max,52);assert.equal(stats.forecast.confidence,"low");assert.equal(stats.forecast.irregular,true);
 assert.equal(stats.forecast.to,"2026-03-30");
 const regular=Object.fromEntries(Array.from({length:12},(_,i)=>[shiftDay("2026-01-01",i*7),[e]]));
 assert.equal(calendarStats(regular,"card_heist","2026-12-18","2026-01-01").forecast.confidence,"high");
});
test("Exchange cycle switches at 21:00 Warsaw in summer/winter and across year boundary",()=>{
 assert.deepEqual(publicationTiming(Date.parse("2026-12-22T19:59:59Z")),{day:"2026-12-22",cycleDay:"2026-12-21"});
 assert.deepEqual(publicationTiming(Date.parse("2026-12-22T20:00:00Z")),{day:"2026-12-22",cycleDay:"2026-12-22"});
 assert.deepEqual(publicationTiming(Date.parse("2026-07-01T19:00:00Z")),{day:"2026-07-01",cycleDay:"2026-07-01"});
 assert.deepEqual(publicationTiming(Date.parse("2026-12-31T23:10:00Z")),{day:"2027-01-01",cycleDay:"2026-12-31"});
});
const meta=readCalendarMeta(),morning={kind:"złote",day:"2026-12-18",cycleDay:"2026-12-17",planId:"morning"},evening={...morning,cycleDay:day,planId:"evening"};
const change=(e,fromDay=day,to="2026-12-17")=>({action:"edit",id:e.id,typ:e.typ,day:to,fromDay,expected:e,note:""});
const remove=(e,d)=>({action:"delete",id:e.id,day:d,fromDay:d,expected:e});
test("Morning publication can move to actual start and same-cycle republish preserves correction; evening is distinct",()=>{
 const before=calendarPublication({},morning),entry=before[day][0];
 assert.equal(publicationNeedsReview(entry,day),true);
 assert.throws(()=>mutateCalendarState(before,meta,change(entry),"zastepca"),/Tylko administrator/);
 const moved=mutateCalendarState(before,meta,change(entry),"admin").events,corrected=moved[morning.cycleDay][0];
 assert.equal(moved[day],undefined);assert.equal(corrected.id,entry.id);assert.equal(corrected.publicationDay,day);
 assert.equal(corrected.corrected,true);assert.equal(publicationNeedsReview(corrected,morning.cycleDay),false);
 const retry=calendarPublication(moved,{...morning,planId:"new-morning"});
 assert.equal(retry[day],undefined);assert.equal(retry[morning.cycleDay][0].planId,"new-morning");
 const both=calendarPublication(retry,evening);
 assert.equal(both[day][0].planId,"evening");assert.equal(both[morning.cycleDay].length,1);
 assert.equal(calendarPublication(both,evening),both);
 assert.throws(()=>mutateCalendarState(both,meta,change(corrected,morning.cycleDay,day),"admin"),/zmieniło/);
 assert.throws(()=>mutateCalendarState(both,meta,change(both[morning.cycleDay][0],morning.cycleDay,day),"admin"),/już zapisane/);
});
test("Two cycles on same publication day survive until manually corrected",()=>{
 const both=calendarPublication(calendarPublication({},morning),evening);
 assert.equal(both[day].length,2);assert.notEqual(both[day][0].id,both[day][1].id);
 const corrected=mutateCalendarState(both,meta,change(both[day][0]),"admin").events;
 assert.equal(corrected[day].length,1);assert.equal(corrected[day][0].planId,"evening");
 const pending=calendarStats(both,"złote",day,"2026-12-01");assert.equal(pending.pending,true);
});
test("Deleted automatic exchange stays deleted through re-publication, without suppressing a later exchange",()=>{
 const before=calendarPublication({},morning),entry=before[day][0],request=remove(entry,day);
 assert.throws(()=>mutateCalendarState(before,meta,request,"czlonek"),/uprawnień/);
 assert.throws(()=>mutateCalendarState(before,meta,request,"zastepca"),/Tylko administrator/);
 const deleted=mutateCalendarState(before,meta,request,"admin");
 assert.deepEqual(deleted.events,{});assert.equal(deleted.meta.suppressed.length,1);
 const restoredMeta=readCalendarMeta(JSON.stringify(deleted.meta));
 assert.equal(calendarPublication(deleted.events,{...morning,planId:"new-morning"},restoredMeta),deleted.events);
 assert.equal(calendarPublication(deleted.events,evening,restoredMeta)[day][0].planId,"evening");
 assert.throws(()=>mutateCalendarState(deleted.events,restoredMeta,request,"admin"),/zmieniło/);
});
test("Legacy automatic corrections keep ID and publication date; known active slot can be deduplicated",()=>{
 const legacy={id:"auto:złote:"+day,typ:"złote",tekst:"Złota wymiana",source:"publication",planId:"old"};
 const events=readCalendar(JSON.stringify({[day]:[legacy]}));
 const previous={planId:"old",cycleDay:morning.cycleDay};
 const dedup=calendarPublication(events,{...morning,previous});
 assert.equal(dedup[day].length,1);assert.equal(dedup[day][0].id,legacy.id);
 const moved=mutateCalendarState(events,meta,change(legacy),"admin").events;
 assert.equal(moved[morning.cycleDay][0].cycleDay,morning.cycleDay);
 const deleted=mutateCalendarState(events,meta,remove(legacy,day),"admin",morning.cycleDay);
 assert.equal(calendarPublication({},morning,deleted.meta)[day],undefined);
 assert.ok(calendarPublication({},evening,deleted.meta)[day]);
});
test("Malformed legacy publication cannot write invalid deletion metadata",()=>{
 const malformed={id:"old",typ:"unknown",tekst:"Stary wpis",source:"publication",planId:"old-plan"};
 const events={[day]:[malformed]};
 assert.throws(()=>mutateCalendarState(events,meta,remove(malformed,day),"admin"),/historię usunięć/);
 assert.deepEqual(events,{[day]:[malformed]});assert.deepEqual(meta.suppressed,[]);
});
test("Trusted start setting is admin-only, stale edits rejected, malformed metadata safely rejected",()=>{
 const request={action:"trustedFrom",trustedFrom:"2026-11-01",expected:null};
 assert.throws(()=>mutateCalendarState({},meta,request,"zastepca"),/Tylko administrator/);
 const result=mutateCalendarState({},meta,request,"admin");assert.equal(result.meta.trustedFrom,request.trustedFrom);
 assert.throws(()=>mutateCalendarState({},result.meta,request,"admin"),/zmieniły/);
 for(const bad of ["bad","null","{}",'{"trustedFrom":"invalid","suppressed":[]}', '{"trustedFrom":null,"suppressed":[{}]}'])assert.throws(()=>readCalendarMeta(bad));
 assert.equal(mutateCalendarState({},result.meta,{...request,trustedFrom:null,expected:request.trustedFrom},"admin").meta.trustedFrom,null);
});
test("Custom events separate histories by normalized title",()=>{
 assert.equal(eventGroup(evt("x","inne","  Bonus  Weekend ")),eventGroup(evt("y","inne","bonus weekend")));
 assert.notEqual(eventGroup(evt("x","inne","Bonus Weekend")),eventGroup(evt("y","inne","Inny event")));
});

test("Retired types are not offered for new events but saved ones stay readable and editable",()=>{
 const retired=["event6h_tak","event6h_nie","karty2x"],ids=current=>selectableTypes(current).map(([id])=>id);
 assert.deepEqual(Object.keys(EVENT_TYPES).filter(id=>!ids().includes(id)),retired);
 assert.deepEqual(ids("karty2x").filter(id=>retired.includes(id)),["karty2x"]);
 const saved={"2026-11-05":[evt("a","event6h_tak","Event 6H – tak"),evt("b","karty2x","Karty 2×")]};
 assert.deepEqual(readCalendar(JSON.stringify(saved)),saved);
 assert.equal(eventName(saved["2026-11-05"][1]),"Karty 2×");assert.equal(eventType("event6h_tak").icon,"✅");
 const e=saved["2026-11-05"][1],next=mutateCalendar(saved,{action:"edit",id:"b",typ:"karty2x",day:"2026-11-06",fromDay:"2026-11-05",expected:e,note:""});
 assert.deepEqual(next["2026-11-06"],[e]);assert.equal(next["2026-11-05"].length,1);
 const legend=month=>legendTypes(saved,month).map(([id])=>id);
 assert.ok(legend("2026-11").includes("karty2x"));assert.ok(!legend("2026-11").includes("event6h_nie"));
 assert.ok(!legend("2026-12").some(id=>retired.includes(id)));
 for(const id of ["zwykla_wymiana","house_of_risk"])assert.ok(legend("2026-12").includes(id));
});
test("Ordinary exchange and House of Risk: add, duplicate guard, retype from other, statistics",()=>{
 const one=mutateCalendar(mutateCalendar({},add("a","zwykla_wymiana")),add("b","house_of_risk"));
 assert.deepEqual(one[day].map(eventName),["Zwykła wymiana","House of Risk"]);
 assert.throws(()=>mutateCalendar(one,add("c","house_of_risk")),/już zapisane/);
 assert.deepEqual(readCalendar(JSON.stringify(one)),one);
 const other={[day]:[evt("x","inne","House of Risk")]};
 const retyped=mutateCalendar(other,{action:"edit",id:"x",typ:"house_of_risk",day,fromDay:day,expected:other[day][0],note:""});
 assert.deepEqual(retyped[day],[{id:"x",typ:"house_of_risk",tekst:"House of Risk"}]);
 assert.equal(calendarStats(one,"house_of_risk",day).last,day);
 // Ordinary exchanges are manual only; publishing gold still adds gold.
 assert.equal(calendarPublication(one,{kind:"złote",day,planId:"p"})[day][2].typ,"złote");
});

test("COMMAND reminder asks until today's Card Heist or House of Risk is recorded",()=>{
 assert.equal(reminderNeeded({},day),true);
 assert.equal(reminderNeeded({[shiftDay(day,-1)]:[evt("a")]},day),true);
 assert.equal(reminderNeeded({[day]:[evt("a","złote","Złota wymiana")]},day),true);
 for(const typ of ["card_heist","house_of_risk"])assert.equal(reminderNeeded(mutateCalendar({},add("a",typ)),day),false);
});
