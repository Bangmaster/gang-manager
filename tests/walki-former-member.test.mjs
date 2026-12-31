import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGP8//8/AymAiSTVoxpGNQwpDQBVbQMdPVIhQwAAAABJRU5ErkJggg==","base64");
const file={name:"fixture.png",mimeType:"image/png",buffer:png};
const rank=(list)=>list.map(([nazwa,obrazenia,poziom],i)=>({miejsce:i+1,nazwa,obrazenia,poziom,tarcze:1}));
const ROWS=rank([["™FAM™B4stek",4000000,2650],["™FAM™Kasia",2000000,1430],["™FAM™S0NNY",900000,2640]]);
test("FORMER MEMBERS: Sonny's result stays his own, on 320, 360, 393 and 430px for admin and deputy",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{
  try{const p=new URL(req.url,"http://localhost").pathname;const f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");const bytes=await readFile(f);res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(bytes);}
  catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});
  const base="http://127.0.0.1:"+server.address().port;
  await mkdir("test-results",{recursive:true});
  for(const width of [320,360,393,430])for(const role of ["admin","zastepca"]){
   const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   let rows=ROWS.map(g=>g.nazwa==="™FAM™S0NNY"?{...g,nazwa:"FAM Sonny"}:g);
   await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   await page.route("**/api/gemini",route=>{
    const prompt=route.request().postDataJSON().prompt;
    const value=prompt.includes("Odczytaj TYLKO")?{gracze:rows}:prompt.includes('{"czlonkowie"')?{czlonkowie:rows.map(g=>({miejsce:g.miejsce,nazwa:g.nazwa,poziom:g.poziom,minutTemu:5}))}:{gracze:rows};
    return route.fulfill({json:{candidates:[{content:{parts:[{text:JSON.stringify(value)}]}}]}});
   });
   const errors=[],dialogs=[];page.on("pageerror",e=>errors.push(e.message));
   let answer=true;page.on("dialog",d=>{dialogs.push(d.message());return answer?d.accept():d.dismiss();});
   const noOverflow=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),"overflow "+width);
   const upload=async name=>{
    await page.getByPlaceholder(/Nazwa\/data walki/).fill(name);
    await page.locator('input[type="file"]').nth(0).setInputFiles(file);
    await page.getByRole("button",{name:/Analizuj screen/}).click();
    await page.getByText(/📊 Ranking — 3 graczy/).waitFor();
   };
   await page.goto(base+"/?view=identity-lab&former=1&role="+role);
   // The wrong merge is no longer offered.
   await page.getByRole("button",{name:/^Dodaj walkę/}).waitFor();
   assert.equal(await page.getByRole("button",{name:"Napraw i scal"}).count(),0);
   await upload("Rywal - Walka 29");
   const unknown=page.getByTestId("unknown-player");
   assert.equal(await unknown.count(),1);
   assert.match(await unknown.innerText(),/Sonny: nie ma go w składzie/);
   await noOverflow();
   const keep=unknown.getByRole("button",{name:/Były członek/});
   assert.ok((await keep.boundingBox()).height>=44);
   await unknown.scrollIntoViewIfNeeded();
   if(role==="admin")await page.screenshot({path:"test-results/former-unknown-"+width+".png"});
   // Saving is still blocked until somebody decides.
   await page.getByRole("button",{name:/Zapisz walkę/}).click();
   assert.match(dialogs.at(-1),/Popraw nierozpoznane nicki/);
   await keep.click();
   const former=page.getByTestId("former-player");
   assert.equal(await former.count(),1);assert.equal(await unknown.count(),0);
   // Undo returns to the open question, then the choice is made again.
   await former.getByRole("button",{name:"Cofnij"}).click();
   assert.equal(await unknown.count(),1);
   await unknown.getByRole("button",{name:/Były członek/}).click();
   await noOverflow();
   if(role==="admin"){await former.scrollIntoViewIfNeeded();await page.screenshot({path:"test-results/former-kept-"+width+".png"});}
   // His older activity screen may still list him; it must join the same row.
   await page.locator('input[type="file"]').nth(1).setInputFiles(file);
   await page.getByRole("button",{name:/Analizuj aktywność/}).click();
   await page.getByRole("button",{name:/Dołącz aktywność/}).click();
   await page.getByTestId("draft-attendance").waitFor();
   await page.getByRole("button",{name:/Zapisz walkę/}).click();
   await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="lab-saved"]').textContent).length===2);
   const saved=JSON.parse(await page.getByTestId("lab-saved").textContent()).at(-1);
   assert.deepEqual(saved.gracze.map(g=>[g.nazwa,g.obrazenia,!!g.bylyCzlonek]),[["™FAM™B4stek",4000000,false],["™FAM™Kasia",2000000,false],["™FAM™Sonny",900000,true]]);
   assert.equal(Object.hasOwn(saved.gracze[2],"memberId"),false);
   assert.deepEqual(JSON.parse(await page.getByTestId("lab-aliases").textContent()),{sonny:{id:"830001",nazwa:"™FAM™B4stek"}},"no database correction is made silently");
   // A nick absent from this season asks first; declining changes nothing.
   rows=ROWS.map(g=>g.nazwa==="™FAM™S0NNY"?{...g,nazwa:"Duch"}:g);
   await upload("Rywal - Walka 30");
   answer=false;await unknown.getByRole("button",{name:/Były członek/}).click();
   assert.match(dialogs.at(-1),/Nie ma gracza Duch w walkach tego sezonu/);
   assert.equal(await unknown.count(),1);answer=true;
   // The original mistake: B4stek missed the battle and Sonny's row is about to become his.
   rows=[ROWS[1],{...ROWS[2],miejsce:2,nazwa:"FAM Sonny"},{miejsce:3,nazwa:"™FAM™Krystian",obrazenia:100,poziom:1983,tarcze:0}];
   await page.locator('input[type="file"]').nth(0).setInputFiles(file);
   await page.getByRole("button",{name:/Analizuj screen/}).click();
   await page.getByText("FAM Sonny: nie ma go w składzie").waitFor();
   if(role==="admin"){
    answer=false;await page.getByLabel("Wybierz gracza dla FAM Sonny").selectOption("830001");
    assert.match(dialogs.at(-1),/dwie różne osoby/);
    assert.equal(await unknown.count(),1);answer=true;
   }
   assert.deepEqual(errors,[]);
   await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
