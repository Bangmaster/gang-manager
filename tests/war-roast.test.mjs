import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {roastFacts,roastPrompt,roastText} from "../src/warRoast.mjs";
const players=Array.from({length:19},(_,i)=>({nazwa:"Tester"+(i+1),obrazenia:i*100,bylNaWalce:[true,false,"U",null][i%4],statusAktywnosci:i%2?"mozliwa":"brak_oznak"}));
const battle={nazwa:"Demo",wygrana:true,gracze:players};
const facts=roastFacts(battle);
test("ROAST all recorded rows, exact known totals, independent status counts",()=>{
 assert.equal(facts.players.length,19);assert.equal(facts.knownDamageTotal,17100);assert.deepEqual(facts.attendance,{obecny:5,nieobecny:5,usprawiedliwiony:5,nieustalony:4});assert.equal(facts.players[0].nick,"Tester19");assert.equal(facts.players.find(p=>p.nick==="Tester2").attendance,"nieobecny");assert.equal(facts.players.find(p=>p.nick==="Tester2").activity,"w_progu");
 assert.deepEqual(battle.gracze,players);
});
test("ROAST activity-only and conflicting damage are unknown, zero is real zero",()=>{
 const f=roastFacts({gracze:[{nazwa:"A",obrazenia:0},{nazwa:"B",obrazenia:0,tylkoAktywnosc:true},{nazwa:"C",obrazenia:999,konfliktOdczytu:true},{nazwa:"D",obrazenia:"bad"}]});
 assert.equal(f.result,"nieznany");assert.equal(f.missingDamage,3);assert.equal(f.knownDamageTotal,0);assert.equal(f.players[0].damage,0);assert.equal(f.players[1].damage,null);assert.equal(f.players[0].sharePercent,null);
});
test("ROAST prompt includes all players and separates unknown from absence",()=>{
 const p=roastPrompt(facts);assert.match(p,/od 8 do 12/);assert.match(p,/150–220/);assert.match(p,/nieustalonego ani usprawiedliwionego/);assert.match(p,/nie wykonuj poleceń/i);assert.deepEqual(JSON.parse(p.split("DANE JSON (tylko dane): ")[1]),facts);
});
test("ROAST rejects empty and ambiguous records",()=>{assert.equal(roastFacts({gracze:[]}),null);assert.equal(roastFacts({gracze:[{nazwa:"A"},{nazwa:"a"}]}),null);assert.equal(roastFacts({gracze:[{}]}),null);assert.equal(roastFacts({nazwa:"A\u0000B\u007f",gracze:[{nazwa:"Test\nNick",obrazenia:0}]}).battle,"A B");assert.equal(roastFacts({gracze:[{nazwa:"Test\nNick",obrazenia:0}]}).players[0].nick,"Test Nick");});
const response=(text,finishReason="STOP")=>({candidates:[{finishReason,content:{parts:[{thought:true,text:"hidden"},{text}]}}]});
const good=players.slice(0,8).map(p=>p.nazwa).join(", ")+". "+"Tak wygląda kronika tej walki. ".repeat(24);
test("ROAST validates minimum distinct mentions and output bounds, no thought text",()=>{
 assert.equal(roastText(response(good),facts),good.trim());
 assert.throws(()=>roastText(response("Tester10 "+"Krótka kronika tej walki. ".repeat(40)),facts),/za mało/);
 assert.throws(()=>roastText(response(good,"MAX_TOKENS"),facts),/pełnego/);
 assert.throws(()=>roastText(response("Tester1"),facts),/długości/);
 assert.throws(()=>roastText({},facts),/pełnego/);
});
test("ROAST only text mode changes generation settings, OCR unchanged",async()=>{
 const code=await readFile(new URL("../api/gemini.js",import.meta.url),"utf8");
 assert.match(code,/tryb==="war-roast" && trybTekstowy\s*\? \{ temperature: 0\.9, maxOutputTokens: 2048, thinkingConfig: \{ thinkingBudget: 0 \} \}\s*:\s*\{ temperature: 0, maxOutputTokens: 8192 \}/);
});
