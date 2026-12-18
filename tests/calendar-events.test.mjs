import test from "node:test";
import assert from "node:assert/strict";
import {warsawDay,validDay,shiftDay,readCalendar,calendarPublication,mutateCalendar,calendarStats,eventGroup,upcomingCalendar} from "../src/calendarEvents.mjs";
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
test("Manual mutations prevent duplicate, stale and auto edit/delete; support backdating and retry",()=>{
 const r=add("a"),one=mutateCalendar({},r);assert.equal(mutateCalendar(one,r),one);
 assert.throws(()=>mutateCalendar(one,add("b")),/już zapisane/);
 const old=one[day][0],edit={...r,action:"edit",day:"2026-12-02",fromDay:day,expected:old,note:"Historia"};
 const two=mutateCalendar(one,edit);assert.equal(two[day],undefined);assert.equal(two[edit.day][0].notatka,"Historia");
 assert.throws(()=>mutateCalendar(two,{...edit,note:"Stara zmiana"}),/zmieniło/);
 const e=two[edit.day][0],three=mutateCalendar(two,{...edit,fromDay:edit.day,expected:e,note:""});
 assert.equal(three[edit.day][0].notatka,undefined);
 const auto=calendarPublication({}, {kind:"złote",day,planId:"x"}),entry=auto[day][0];
 assert.throws(()=>mutateCalendar(auto,{action:"delete",day,fromDay:day,id:entry.id,expected:entry}),/zmieniło/);
 assert.throws(()=>mutateCalendar({},add("a","bad")),/Nieprawidłowy/);
});
test("Calendar estimates distinct historic starts only, never stores prediction, requires three occurrences",()=>{
 const e=evt("a"),events={"2026-12-02":[e],"2026-12-12":[e,e],[day]:[e],"2026-12-25":[e]};
 const stats=calendarStats(events,eventGroup(e),day);
 assert.deepEqual(stats.intervals,[10,6]);assert.equal(stats.mean,8);assert.equal(stats.estimate,"2026-12-26");
 assert.equal(stats.min,6);assert.equal(stats.max,10);assert.equal(stats.since,0);
 assert.equal(calendarStats(events,eventGroup(e),"2026-12-12").estimate,null);
 assert.deepEqual(upcomingCalendar(events,day).map(([d])=>d),[day,"2026-12-25"]);
 assert.equal(events[stats.estimate],undefined);
});
test("Custom events separate histories by normalized title",()=>{
 assert.equal(eventGroup(evt("x","inne","  Bonus  Weekend ")),eventGroup(evt("y","inne","bonus weekend")));
 assert.notEqual(eventGroup(evt("x","inne","Bonus Weekend")),eventGroup(evt("y","inne","Inny event")));
});
