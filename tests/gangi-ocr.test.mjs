import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const load=async path=>import("data:text/javascript;base64,"+Buffer.from(await readFile(new URL(path,import.meta.url),"utf8")).toString("base64"));
const O=await load("../src/gangiOcr.js"),L=await load("../src/gangiLogika.js");
const result={gang:{nazwa:"FAMILY",dywizja:1,moc:3836,czlonkow:1,max:20},gracze:[{miejsce:1,nazwa:"⚡ A",poziom:3836}]};
const response=(parts,finishReason="STOP")=>({candidates:[{finishReason,content:{parts}}]});
test("GANGI OCR joins only non-thought parts and preserves Unicode",()=>{
 const json=JSON.stringify(result);
 assert.deepEqual(O.odczytJsonGangu(response([{thought:true,text:"ignore"},{text:json.slice(0,57)},{text:json.slice(57)}])),result);
 assert.deepEqual(O.odczytJsonGangu(response([{text:"\x60\x60\x60json\n"+json+"\n\x60\x60\x60"}])),result);
});
test("GANGI OCR rejects truncated and malformed JSON, blocked response and wrong shape",()=>{
 const json=JSON.stringify(result);
 for(const r of [response([{text:json.slice(0,-1)}]),response([{text:'{"gang":"unterminated'}]),response([{text:json}],"MAX_TOKENS"),response([{text:json}],"SAFETY"),{},response([{text:'{"gang":{},"gracze":[]}'}])])assert.throws(()=>O.odczytJsonGangu(r));
 for(const p of [{miejsce:21,nazwa:"A",poziom:1},{miejsce:1,nazwa:{},poziom:1},{miejsce:1,nazwa:"A",poziom:"100"}])assert.throws(()=>O.odczytJsonGangu(response([{text:JSON.stringify({...result,gracze:[p]})}])));
 assert.throws(()=>O.odczytJsonGangu(response([{text:JSON.stringify({...result,gracze:[result.gracze[0],result.gracze[0]]})}])));
});
test("GANGI OCR blank nick blocks even when sum matches; manual edit unlocks",()=>{
 const r=O.odczytJsonGangu(response([{text:JSON.stringify({...result,gracze:[{miejsce:1,nazwa:null,poziom:3836}]})}]));
 const s=L.scalOdczyty([r]);const check=L.sprawdzSnapshot(s);
 assert.equal(check.zgodnaSuma,true);assert.equal(check.blokady.length,1);assert.ok(check.podejrzane.has(1));
 s.gracze[0].n="Ręcznie sprawdzony";assert.equal(L.sprawdzSnapshot(s).blokady.length,0);
 s.gracze[0].l=0;assert.equal(L.sprawdzSnapshot(s).blokady.length,1);
});
test("GANGI overlapping screen fills blank nick only for same rank and level",()=>{
 const blank={...result,gracze:[{...result.gracze[0],nazwa:""}]};
 for(const reads of [[blank,result],[result,blank]])assert.equal(L.scalOdczyty(reads).gracze[0].n,result.gracze[0].nazwa);
 assert.equal(L.scalOdczyty([blank,{...result,gracze:[{...result.gracze[0],poziom:3837}]}]).gracze[0].n,"");
});
test("GANGI retry batch keeps successful screens and repeats only failures",async()=>{
 const files=["one","two","three"],calls=[];
 const first=await O.odczytajPartieGangow(files,[],async f=>{calls.push(f);if(f==="two")throw Error("invalid");return result;});
 assert.deepEqual(calls,files);assert.equal(first.bledy[0].i,1);
 const second=await O.odczytajPartieGangow(files,first.odczyty,async f=>{calls.push(f);return result;});
 assert.deepEqual(calls,[...files,"two"]);assert.equal(second.bledy.length,0);assert.equal(second.odczyty.filter(Boolean).length,3);
});
test("Gemini proxy restores classic configuration for all callers, no live request",async()=>{
 const {default:handler}=await load("../api/gemini.js");
 const oldFetch=globalThis.fetch,oldKey=process.env.REACT_APP_GEMINI_API_KEY,calls=[];
 process.env.REACT_APP_GEMINI_API_KEY="TEST_ONLY";
 globalThis.fetch=async(_url,opts)=>{calls.push(JSON.parse(opts.body));return {ok:true,json:async()=>response([{text:JSON.stringify(result)}])};};
 try{
  for(const req of [{prompt:"test",base64:"abc",mimeType:"image/jpeg",tryb:"gangi-ocr"},{prompt:"test",base64:"abc",mimeType:"image/jpeg"},{prompt:"test",tryb:"gangi-ocr"}]){
   const res={setHeader(){},status(s){assert.equal(s,200);return this;},json(){}};
   await handler({method:"POST",body:req},res);
  }
  for(const call of calls)assert.deepEqual(call.generationConfig,{temperature:0,maxOutputTokens:8192});
 }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.REACT_APP_GEMINI_API_KEY;else process.env.REACT_APP_GEMINI_API_KEY=oldKey;}
});

test("GANGI classic automatic retries on HTTP 503 with increasing delays and key rotation",async()=>{
 const waits=[],events=[];let calls=0;
 const r=await O.odczytajZPonowieniami(async()=>{events.push("call");return ++calls<3?{ok:false,status:503}:{ok:true,json:async()=>response([{text:JSON.stringify(result)}])};},()=>events.push("rotate"),async ms=>waits.push(ms));
 assert.deepEqual(r,result);assert.deepEqual(waits,[8000,16000]);assert.deepEqual(events,["call","rotate","call","rotate","call","rotate"]);
});
test("GANGI classic retries malformed JSON, stops permanent 400 and limits attempts",async()=>{
 let calls=0;const waits=[];
 const request=async()=>{calls++;return {ok:true,json:async()=>response([{text:"broken"}])};};
 await assert.rejects(O.odczytajZPonowieniami(request,()=>{},async ms=>waits.push(ms)),/JSON/);
 assert.equal(calls,3);assert.deepEqual(waits,[8000,8000]);
 calls=0;await assert.rejects(O.odczytajZPonowieniami(async()=>{calls++;return {ok:false,status:400};},()=>{},async()=>assert.fail("retry")),/400/);assert.equal(calls,1);
});
// Manually transcribed levels and names from user's SkazaneBongo screenshots.
// Simplified decorative characters; not a claim of an actual OCR call.
const names=["SkB Rafix","SkB Monia","SkB WUJA","SkB Pixa","SkB Victorion","SkB Herger","SkB Netti","SkB SzoSzoN CPT","SkB 2Pac","SkB Andrzej","SkB MATI","SkB Marcin","badGirl","Samson","SkB Svinx","SkB Aaajfon BOSS","SkB VIKA","SkB GACEK","SkB Lexus","Mob"];
const levels=[4268,4224,3604,3252,3215,3162,3129,3042,2961,2935,2872,2687,2507,2486,2325,2132,2119,1797,1270,12];
const header={nazwa:"SkazaneBongo",dywizja:1,moc:53987,czlonkow:19,max:20};
const rows=levels.map((poziom,i)=>({miejsce:i+1,nazwa:names[i],poziom}));
test("SkazaneBongo 19/20 sample: exactly 53987, excludes verified Mob in either screen order",()=>{
 for(const reads of [[rows.slice(0,10),rows.slice(10)],[rows.slice(10),rows.slice(0,10)]]){
  const s=L.scalOdczyty(reads.map(gracze=>({gang:header,gracze})));const check=L.sprawdzSnapshot(s);
  assert.equal(s.gracze.length,19);assert.equal(s.liczba,19);assert.equal(check.sumaLvl,53987);assert.equal(check.zgodnaSuma,true);assert.deepEqual(check.blokady,[]);assert.deepEqual(check.bledy,[]);
  assert.equal(L.statystykiPoziomow(s).mediana,2935);assert.equal(L.statystykiPoziomow(s).srednia,53987/19);
 }
});
test("Mob ambiguity cannot be saved, Mobster is a real nickname, multiple vacant slots",()=>{
 const bad=L.scalOdczyty([{gang:{...header,moc:53988},gracze:rows}]);
 assert.equal(bad.gracze.length,20);assert.equal(L.sprawdzSnapshot(bad).blokady.length,1);
 const conflict=L.scalOdczyty([{gang:header,gracze:rows.slice(0,10)},{gang:{...header,czlonkow:20},gracze:rows.slice(10)}]);assert.equal(conflict.gracze.length,20);
 const a={gang:{...header,moc:100,czlonkow:1},gracze:[{miejsce:1,nazwa:"Mobster",poziom:100},{miejsce:2,nazwa:"Mob",poziom:12},{miejsce:3,nazwa:"Mob",poziom:12}]};
 const s=L.scalOdczyty([a]);assert.equal(s.gracze.length,1);assert.equal(s.gracze[0].n,"Mobster");assert.equal(L.sprawdzSnapshot(s).zgodnaSuma,true);
});
test("Mob never contributes to historical roster growth, rotation, median, mean or fallback power; raw history preserved",()=>{
 const a={ts:1,liczba:1,mocZLvl:112,gracze:[{m:1,n:"Real",l:100},{m:2,n:"Mob",l:12}]};
 const b={ts:86400001,liczba:1,mocZLvl:145,gracze:[{m:1,n:"Real",l:120},{m:2,n:"Mob",l:25}]};
 const gang={snapshoty:[a,b]};
 assert.equal(L.mocSnapshotu(a),100);assert.equal(L.mocSnapshotu(b),120);
 assert.equal(L.statystykiPoziomow(a).mediana,100);assert.equal(L.statystykiPoziomow(a).liczba,1);
 assert.equal(L.wzrostOrganiczny(gang).delta,20);assert.equal(L.zmianaRzeczywista(gang).delta,20);
 assert.equal(L.sledzGraczy(gang).wiersze.length,1);assert.equal(L.sledzGraczy(gang).nowi.length,0);
 assert.equal(L.porownaj(a,b).zmiany.length,1);assert.equal(L.przyrostyGraczy(gang).mapaPoMiejscu[2],undefined);
 assert.equal(a.gracze.length,2);assert.equal(a.mocZLvl,112);
});
