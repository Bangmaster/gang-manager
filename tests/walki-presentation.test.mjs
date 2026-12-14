import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const code=await readFile(new URL("../src/walkiPresentation.js",import.meta.url),"utf8");
const {naglowekWalki,etykietaPoziomu,wskaznikWalki,herbPrzeciwnika,HERBY_GANGOW,GANG_ART_PATH,tloWalki}=await import("data:text/javascript;base64,"+Buffer.from(code).toString("base64"));
test("Battle title retains actual opponent and explicit battle number",()=>{
 assert.deepEqual(naglowekWalki("H_T - Walka 29"),{przeciwnik:"H_T",numer:"29"});
 assert.deepEqual(naglowekWalki("13 - Walka 28"),{przeciwnik:"13",numer:"28"});
 assert.deepEqual(naglowekWalki("A-B"),{przeciwnik:"A-B",numer:null});
 assert.deepEqual(naglowekWalki("Walka #5"),{przeciwnik:"",numer:"5"});
});
test("Equal levels collapse visually without hiding discrepancies or warnings",()=>{
 assert.equal(etykietaPoziomu({poziom:1909,poziomAkt:1909}),"L1909");
 assert.equal(etykietaPoziomu({poziom:1909,poziomAkt:1910,poziomAktNiepewny:true}),"L1909 → L1910 ⚠");
});
test("Activity indicator remains separate from manual attendance and damage",()=>{
 assert.match(wskaznikWalki({statusAktywnosci:"brak_oznak",bylNaWalce:true,obrazenia:9960000,minutTemu:420}).label,/Poza progiem/);
 assert.equal(wskaznikWalki({bylNaWalce:"U"}).label,"Usprawiedliwiony");
 assert.equal(wskaznikWalki({statusAktywnosci:"brak_danych",bylNaWalce:true}).label,"Brak danych aktywności");
});

test("Gang emblems are stable, normalized, bounded and decorative",()=>{
 assert.equal(HERBY_GANGOW.length,24);
 assert.equal(new Set(HERBY_GANGOW).size,24);
 assert.equal(herbPrzeciwnika(" H_T "),herbPrzeciwnika("h_t"));
 assert.equal(herbPrzeciwnika("Ｎｉｇｈｔ  Cobras"),herbPrzeciwnika("night cobras"));
 assert.equal(herbPrzeciwnika(" "),null);
 assert.equal(herbPrzeciwnika(null),null);
 assert.ok(HERBY_GANGOW.includes(herbPrzeciwnika("長い名前🦁").slice(6,-5)));
 const used=new Set(Array.from({length:500},(_,i)=>herbPrzeciwnika("Gang "+i)));
 assert.equal(used.size,24);
 assert.equal(GANG_ART_PATH,"/static/walki-2-4/");
});
test("All 32 local Gang Edition artwork files are real WebP within budget",async()=>{
 const names=[...HERBY_GANGOW.map(name=>"crest-"+name+".webp"),"family.webp","medal-1.webp","medal-2.webp","medal-3.webp","bg-victory.webp","bg-defeat.webp","bg-important.webp","bg-neutral.webp"];
 let bytes=0;
 for(const name of names){
  const b=await readFile(new URL("../public/static/walki-2-4/"+name,import.meta.url));
  assert.equal(b.toString("ascii",0,4),"RIFF",name);
  assert.equal(b.toString("ascii",8,12),"WEBP",name);
  bytes+=b.length;
 }
 assert.ok(bytes<=815*1024,"Artwork budget exceeded: "+bytes);
});

test("Important styling overrides the background but not the recorded result",()=>{
 assert.equal(tloWalki(true,false),"bg-victory.webp");
 assert.equal(tloWalki(false,false),"bg-defeat.webp");
 assert.equal(tloWalki(null,false),"bg-neutral.webp");
 assert.equal(tloWalki(true,true),"bg-important.webp");
 assert.equal(tloWalki(false,true),"bg-important.webp");
});
