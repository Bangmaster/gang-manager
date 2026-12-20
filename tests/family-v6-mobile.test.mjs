import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {RESEARCH_KEY} from "../src/familyV6.mjs";
const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp",".png":"image/png"};
async function withBrowser(fn){
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();await mkdir("test-results",{recursive:true});await fn(browser,"http://127.0.0.1:"+server.address().port);}
 finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
async function fixture(browser,base,width){
 const page=await browser.newPage({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,serviceWorkers:"block"}),errors=[],external=[];
 page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
 await page.goto(base+"/?view=family-v6");return {page,errors,external};
}
const digits=s=>s.replace(/[^0-9]/g,"");
const fits=locator=>locator.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1);
test("V6 real mobile components: simple home, profile, damage/event, mode restrictions and privacy",async()=>withBrowser(async(browser,base)=>{
 for(const width of [320,393,430,900]){
  const {page,errors,external}=await fixture(browser,base,width);
  assert.equal(await page.getByRole("region",{name:"RESEARCH LAB",exact:true}).count(),0);
  await page.getByRole("button",{name:/FAMILY INTELLIGENCE/}).click();let dlg=page.getByRole("dialog",{name:"FAMILY INTELLIGENCE"});
  await dlg.getByRole("heading",{name:"Witaj w FAMILY"}).waitFor();
  assert.equal(await dlg.getByRole("button",{name:/Laboratorium/}).count(),0);
  assert.ok(await fits(dlg));
  await page.screenshot({path:"test-results/family-v6-home-"+width+".png"});
  await dlg.getByRole("button",{name:/Kalkulator obrażeń/}).click();
  assert.equal(await dlg.getByTestId("f6-critical").innerText(),"—");
  await dlg.getByLabel("Zwykły atak",{exact:true}).fill("4200");await dlg.getByLabel("Krytyk",{exact:true}).fill("8350");
  assert.equal(digits(await dlg.getByTestId("f6-critical").innerText()),"835000");
  await dlg.getByLabel("Tryb gry").selectOption("kartel");await dlg.getByLabel("Mnożnik").selectOption("500");
  assert.equal(digits(await dlg.getByTestId("f6-critical").innerText()),"4175000");
  await dlg.getByLabel("Tryb gry").selectOption("walki");assert.equal(await dlg.getByLabel("Mnożnik").inputValue(),"100");
  assert.equal(await dlg.getByLabel("Mnożnik").locator('option[value="500"]').count(),0);
  await dlg.getByText("Więcej ustawień",{exact:true}).click();
  await dlg.getByLabel("Warunki celu").selectOption("unknown");assert.equal(await dlg.getByTestId("f6-critical").innerText(),"—");
  await dlg.getByLabel("Warunki celu").selectOption("clear");
  await dlg.getByLabel("Krytyk",{exact:true}).fill("0");assert.equal(await dlg.getByTestId("f6-critical").innerText(),"0");
  await dlg.getByLabel("Krytyk",{exact:true}).fill("8350");assert.ok(await fits(dlg));
  await page.screenshot({path:"test-results/family-v6-damage-"+width+".png"});
  await dlg.getByRole("button",{name:"Powrót do Intelligence"}).click();
  await dlg.getByRole("button",{name:/Kalkulator eventu/}).click();
  await dlg.getByLabel("Masz punktów").fill("7200");await dlg.getByLabel("Potrzebujesz").fill("10000");assert.equal(digits(await dlg.getByTestId("f6-missing").innerText()),"2800");
  await dlg.getByLabel("Potrzebujesz").fill("100");assert.equal(await dlg.getByTestId("f6-missing").innerText(),"0");
  await dlg.getByLabel("Tryb gry").selectOption("kartel");await dlg.getByLabel("Mnożnik").selectOption("250");
  await dlg.getByText("500 pkt",{exact:true}).waitFor();await dlg.getByText("2500 pkt",{exact:true}).waitFor();
  assert.ok(await fits(dlg));
  await dlg.getByRole("button",{name:"Powrót do Intelligence"}).click();
  await dlg.getByRole("button",{name:/Mój profil/}).click();const profile=page.getByRole("dialog",{name:"Kartoteka gracza ALFA"});
  await profile.getByRole("region",{name:"DOSSIER"}).getByText("DOSSIER · karta gracza",{exact:false}).click();
  await profile.getByText("Nieudokumentowane",{exact:true}).waitFor();
  await profile.getByRole("button",{name:"Sprawdź obrażenia ›"}).click();
  await dlg.getByRole("heading",{name:"Kalkulator obrażeń"}).waitFor();
  await dlg.getByRole("button",{name:"Powrót do Intelligence"}).click();
  await dlg.getByRole("button",{name:"Zamknij Intelligence"}).click();
  await page.getByRole("button",{name:"Zmień gotowość V6"}).click();await page.getByRole("button",{name:/FAMILY INTELLIGENCE/}).click();
  assert.equal(await dlg.getByRole("button",{name:/Mój profil/}).isDisabled(),true);
  await dlg.getByRole("button",{name:"Zamknij Intelligence"}).click();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }
}));
test("V6 actual admin panel: strict role, local research persistence, unknown versus zero, history and stale read guard",async()=>withBrowser(async(browser,base)=>{
 const {page,errors,external}=await fixture(browser,base,393);
 await page.getByLabel("Rola V6").selectOption("zastepca");assert.equal(await page.getByRole("button",{name:/Laboratorium badań/}).count(),0);assert.equal(await page.getByRole("region",{name:"RESEARCH LAB",exact:true}).count(),0);
 await page.getByLabel("Rola V6").selectOption("admin");const lab=page.getByRole("region",{name:"RESEARCH LAB",exact:true});
 await lab.getByRole("button",{name:"Rozpocznij próbę"}).click();
 await lab.getByLabel("Symbol 1").selectOption("attack");await lab.getByLabel("Symbol 2").selectOption("ammo");await lab.getByLabel("Faktyczne obrażenia").fill("0");
 await lab.getByRole("button",{name:"Zapisz losowanie"}).click();assert.equal(await lab.getByTestId("research-count").innerText(),"1");
 const stored=await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),RESEARCH_KEY);
 assert.equal(stored.active.rows[0].damage,0);assert.equal(stored.active.rows[0].points,null);assert.deepEqual(stored.active.rows[0].symbols,["attack","ammo","unknown"]);
 await lab.getByRole("button",{name:"Wstrzymaj"}).click();await lab.getByRole("button",{name:"Wznów"}).waitFor();
 await page.reload();await page.getByLabel("Rola V6").selectOption("admin");await lab.getByRole("button",{name:"Wznów"}).click();
 assert.equal(await lab.getByTestId("research-count").innerText(),"1");
 await lab.getByRole("button",{name:"Zapisz losowanie"}).click();assert.equal(await lab.getByTestId("research-count").innerText(),"2");
 await lab.getByRole("button",{name:"Cofnij ostatnie"}).click();assert.equal(await lab.getByTestId("research-count").innerText(),"1");
 await page.screenshot({path:"test-results/family-v6-research.png",fullPage:true});
 // Another tab changed local state; simulate storage notification and ensure UI blocks writes.
 await page.evaluate(k=>window.dispatchEvent(new StorageEvent("storage",{key:k})),RESEARCH_KEY);
 assert.equal(await lab.getByRole("button",{name:"Zapisz losowanie"}).isDisabled(),true);
 await lab.getByRole("button",{name:"Wczytaj dane ponownie"}).click();
 await lab.getByRole("button",{name:"Zakończ próbę"}).click();
 await lab.getByRole("button",{name:/Próba 1 · Walki ×100/}).click();
 await lab.getByRole("heading",{name:"Wpisy próby 1"}).waitFor();
 await lab.getByText(/#1 ·/).click();await lab.getByText("Faktyczne obrażenia",{exact:true}).waitFor();
 assert.ok(await fits(lab));
 await page.getByLabel("Rola V6").selectOption("czlonek");assert.equal(await page.getByRole("region",{name:"RESEARCH LAB",exact:true}).count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
}));
