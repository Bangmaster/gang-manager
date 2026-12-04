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
test("Gemini proxy selects fixed schema only for GANGI OCR, no live request",async()=>{
 const {default:handler}=await load("../api/gemini.js");
 const oldFetch=globalThis.fetch,oldKey=process.env.REACT_APP_GEMINI_API_KEY,calls=[];
 process.env.REACT_APP_GEMINI_API_KEY="TEST_ONLY";
 globalThis.fetch=async(_url,opts)=>{calls.push(JSON.parse(opts.body));return {ok:true,json:async()=>response([{text:JSON.stringify(result)}])};};
 try{
  for(const req of [{prompt:"test",base64:"abc",mimeType:"image/jpeg",tryb:"gangi-ocr"},{prompt:"test",base64:"abc",mimeType:"image/jpeg"},{prompt:"test",tryb:"gangi-ocr"}]){
   const res={setHeader(){},status(s){assert.equal(s,200);return this;},json(){}};
   await handler({method:"POST",body:req},res);
  }
  assert.equal(calls[0].generationConfig.responseMimeType,"application/json");assert.deepEqual(calls[0].generationConfig.responseSchema.required,["gang","gracze"]);
  for(const call of calls.slice(1))assert.deepEqual(call.generationConfig,{temperature:0,maxOutputTokens:8192});
 }finally{globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.REACT_APP_GEMINI_API_KEY;else process.env.REACT_APP_GEMINI_API_KEY=oldKey;}
});
