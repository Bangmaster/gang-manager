import test from 'node:test';
import assert from 'node:assert/strict';
import {historyPeriods,inHistoryPeriod,historyTime,prepareHistory,historyStats,historyConfirmation} from '../src/historySeason.mjs';
const d=s=>Date.parse(s+'T00:00:00Z'),start=d('2026-12-01'),end=d('2026-12-18'),older=d('2026-11-01');
const idx={aktywny:'S2',rozpoczeto:start,historia:[{id:'S1',zakonczono:start},{id:'S0',zakonczono:older},{id:'imported',zakonczono:d('2026-11-15'),odzyskany:true}]};
const periods=historyPeriods(idx,end),current=periods[0],all=periods[1],past=periods[2],first=periods[3];
const m=[{id:'A',nazwa:'ALFA'},{id:'B',nazwa:'BETA'},{id:'C',nazwa:'NEW'}];
const row=(date,extra={})=>({id:1,idRozpiski:'p1',typWymiany:'złote',data:date,wymiany:[{od:'ALFA',do:'BETA'},{od:'BETA',do:'ALFA'}],potwierdzone:{ALFA:true},...extra});
const approval=(p,since=start)=>({memberId:p.id,nickname:p.nazwa,seasonId:'S2',seasonStart:start,since});
test('current boundary inclusive, previous half-open; missing or conflicting timestamps never guessed',()=>{
 assert.equal(inHistoryPeriod(row(start),current),true);assert.equal(inHistoryPeriod(row(start),past),false);
 assert.equal(inHistoryPeriod(row(start-1),past),true);assert.equal(inHistoryPeriod(row(start-1),current),false);
 assert.equal(inHistoryPeriod(row(end+1),current),false);assert.equal(inHistoryPeriod(row('2026-12-01'),current),false);
 assert.equal(inHistoryPeriod(row(start,{seasonId:'S1'}),current),false);assert.equal(inHistoryPeriod(row(start,{seasonId:'S2'}),current),true);
 assert.equal(historyTime('2026-02-30T00:00:00Z'),null);assert.equal(historyTime('2026-12-01T00:00:00'),null);
 assert.equal(inHistoryPeriod(row('bogus'),all),true);
});
test('unavailable index never falls back to all; imports cannot create season boundaries; oldest only explicitly tagged',()=>{
 assert.equal(historyPeriods(null,end)[0].available,false);assert.equal(inHistoryPeriod(row(start),historyPeriods(null,end)[0]),false);
 assert.equal(periods.length,4);assert.equal(past.start,older);assert.equal(first.start,null);
 assert.equal(inHistoryPeriod(row(older-1),first),false);assert.equal(inHistoryPeriod(row(older-1,{seasonId:'S0'}),first),true);
 assert.equal(historyPeriods({...idx,rozpoczeto:end+1},end)[0].available,false);
});
test('latest closed revision wins over manual copy; archived rows remain available; active copy excluded',()=>{
 const old=row(start,{id:5,potwierdzone:{}}),closed=row(start,{id:6,powodZamkniecia:'zamkniecie'}),copy=row(start,{id:7,potwierdzone:{ALFA:true,BETA:true}});
 const entries=prepareHistory([copy,old,closed]);assert.deepEqual(entries.map(r=>r.status),['duplicate','duplicate','counted']);
 const stats=historyStats(entries,m,[],current);assert.equal(stats.rounds,1);assert.equal(stats.confirmed,1);assert.equal(stats.planned,2);
 assert.equal(prepareHistory([copy],{idRozpiski:'p1'})[0].status,'active');
 assert.equal(prepareHistory([row(start,{id:1}),row(start+1,{id:2})]).every(x=>x.status==='uncertain'),true);
});
test('legacy date/type copy maps to one ID only; ambiguous matches excluded without collapsing explicit sessions',()=>{
 const a=row(start),legacy=row(start,{id:2,idRozpiski:start}),b=row(start,{id:3,idRozpiski:'p2'});
 assert.deepEqual(prepareHistory([a,legacy]).map(x=>x.status),['duplicate','counted']);
 assert.deepEqual(prepareHistory([a,legacy,b]).map(x=>x.status),['counted','uncertain','counted']);
 assert.equal(prepareHistory([row(start,{id:1}),row(start,{id:1,potwierdzone:{}})]).every(x=>x.status==='uncertain'),true);
});
test('strict sender confirmations only; missing map unknown and missing sender in valid map pending; no invented receipts',()=>{
 assert.equal(historyConfirmation(row(start),'ALFA'),true);assert.equal(historyConfirmation(row(start),'BETA'),false);
 assert.equal(historyConfirmation(row(start,{potwierdzone:null}),'ALFA'),null);
 assert.equal(historyConfirmation(row(start,{potwierdzone:{ALFA:1}}),'ALFA'),null);
 assert.equal(historyConfirmation(row(start,{potwierdzone:{ALFA:true,alfa:false}}),'ALFA'),null);
 const entries=prepareHistory([row(start),row(start+1,{id:2,idRozpiski:'p2',potwierdzone:null}),row(start+2,{id:3,idRozpiski:'p3',wymiany:[{od:'ALFA',do:'FORMER'}]})]);
 const s=historyStats(entries,m,[],current);assert.equal(s.confirmed,2);assert.equal(s.planned,5);assert.equal(s.unknown,2);assert.equal(s.outside,1);assert.equal(s.average,1/3);assert.ok(s.ranking.every(r=>r.gap===null));
});
test('season membership fairness compares same window, unknown membership or prior seasons never accrue debt',()=>{
 const entries=prepareHistory([row(start),row(start+86400000,{id:2,idRozpiski:'p2',potwierdzone:{ALFA:true,BETA:true}})]);
 const s=historyStats(entries,m,[approval(m[0]),approval(m[1]),approval(m[2],start+86400000)],current);
 const by=Object.fromEntries(s.ranking.map(r=>[r.name,r]));assert.equal(by.ALFA.gap,0.5);assert.equal(by.BETA.gap,-0.5);assert.equal(by.NEW.compared,1);assert.equal(by.NEW.gap,2/3);
 assert.ok(historyStats(entries,m,[approval(m[0]),approval(m[1])],all).ranking.every(r=>r.gap===null));
 assert.equal(historyStats(entries,m,[approval(m[0])],current).ranking.every(r=>r.gap===null),true);
});
test('unknown confirmation rows omitted from comparative samples, invalid rows and ambiguous names handled',()=>{
 const entries=prepareHistory([row(start,{potwierdzone:null}),row(start+1,{id:2,idRozpiski:'p2',wymiany:[null,{od:'ALFA',do:'BETA'}]})]);
 const s=historyStats(entries,m,[approval(m[0]),approval(m[1])],current);assert.equal(s.invalid,1);assert.ok(s.ranking.every(r=>r.gap===null));
 const ambiguous=historyStats(entries,[...m,{id:'D',nazwa:'alfa'}],[],all);assert.equal(ambiguous.ambiguous,2);
});
