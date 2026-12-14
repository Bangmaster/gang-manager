import {test} from "node:test";
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {chromium} from "playwright";
const file=pathToFileURL(resolve("build-smart-import-repair-acceptance/FAMILY-SMART-REPORT-1-1.html")).href;
test("GUARD REPAIR standalone acceptance: both real panels, two missing gains, partial repair, conflict, offline, restore, mobile",async()=>{
 const browser=await chromium.launch();
 try{for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"}),errors=[],requests=[];
  page.on("pageerror",e=>{errors.push(e.message);console.error("PAGE ERROR:",e.message)});page.on("console",m=>{if(m.type()==="error")console.error("BROWSER:",m.text())});page.on("dialog",d=>d.accept());page.on("request",r=>{if(/^https?:/.test(r.url()))requests.push(r.url());});
  await page.route("http**://**/*",route=>route.abort());await page.goto(file);await page.getByRole("heading",{name:/SMART REPORT 1.1/}).waitFor({timeout:10000});assert.deepEqual(errors,[]);
  const click=name=>page.getByRole("button",{name,exact:true}).click();
  const select=async(kind,mode)=>{await page.getByLabel("Kolekcja",{exact:true}).selectOption(kind);await page.getByLabel("Scenariusz",{exact:true}).selectOption(mode);await click("Resetuj scenariusz");};
  const importScan=async()=>{await click("Wczytaj fikcyjny skan");await page.getByRole("button",{name:/^(✅ )?Zapisz \d+ zmian/}).click();};
  const status=s=>page.getByText(s,{exact:true}).waitFor();
  const counts=async(i,r,b)=>{assert.equal(await page.getByTestId("imports").textContent(),String(i));assert.equal(await page.getByTestId("repairs").textContent(),String(r));assert.equal(await page.getByTestId("backups").textContent(),String(b));};
  const fix=async(label)=>{await page.getByLabel(label,{exact:true}).check();assert.equal(await page.getByRole("button",{name:"NAPRAW ZAZNACZONE (1)",exact:true}).isDisabled(),true);await page.getByLabel(/Sprawdziłem w grze/).check();await click("NAPRAW ZAZNACZONE (1)");};
  for(const kind of ["event","main"]){
   await select(kind,"missing");await importScan();await status("ROZBIEŻNOŚĆ PO ZAPISIE");await counts(1,0,1);
   await status("97/99");await status(kind==="event"?"1258/1260":"2698/2700");assert.equal(await page.getByTestId("guard-discrepancy").count(),2);
   const names=kind==="event"?["Napraw: Card 0","Napraw: Card 1"]:["Napraw: Karta 0","Napraw: Karta 1"];
   await fix(names[0]);await page.waitForFunction(()=>document.querySelector('[data-testid="repairs"]').textContent==="1");await status("ROZBIEŻNOŚĆ PO ZAPISIE");await counts(1,1,2);
   await fix(names[1]);await status("IMPORT ZWERYFIKOWANY PO NAPRAWIE");await counts(1,2,3);await status("99/99");assert.equal(await page.getByTestId("guard-discrepancy").count(),0);
   await click("Sprawdź ponownie (bez zapisu)");await counts(1,2,3);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px overflow");
   await select(kind,"conflict");await importScan();await status("ROZBIEŻNOŚĆ PO ZAPISIE");await fix(names[0]);await page.getByRole("alert").waitFor();await counts(1,0,1);assert.equal(await page.getByRole("button",{name:/NAPRAW ZAZNACZONE/}).count(),0);
   await select(kind,"offline");await importScan();await status("BRAK POTWIERDZENIA SERWERA");await counts(1,0,1);
   await click("Przywróć połączenie testowe");await click("Sprawdź ponownie (bez zapisu)");await status("STAN DANYCH ZGODNY");await counts(1,0,1);
   await select(kind,"restore");await importScan();await status("IMPORT ZWERYFIKOWANY");await click("Symuluj przywrócenie backupu");await click("Sprawdź ponownie (bez zapisu)");await status("KONTEKST KOLEKCJI ZMIENIONY");await counts(1,0,1);
   await select(kind,"normal");await importScan();await status("IMPORT ZWERYFIKOWANY");await status("99/99");await counts(1,0,1);
   await select(kind,"advances");await importScan();await status("IMPORT ZWERYFIKOWANY");await counts(1,0,1);await status(kind==="event"?"339/339":"611/611");assert.equal(await page.getByTestId("guard-discrepancy").count(),0);const adv=page.getByTestId("guard-advances");assert.match(await adv.textContent(),/Test 1 · K1 → K2 · zgodny/);assert.match(await adv.textContent(),/Test 2 · K1 → K2 · zgodny/);await click("Sprawdź ponownie (bez zapisu)");await status("STAN DANYCH ZGODNY");await counts(1,0,1);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px advances overflow");
  }
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);await page.close();
 }}finally{await browser.close();}
});
