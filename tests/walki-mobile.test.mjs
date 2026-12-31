import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("WALKI mobile cards, ranking and admin/member permissions fit 320, 360, 393 and 430px",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{
  try{const p=new URL(req.url,"http://localhost").pathname;const f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");const bytes=await readFile(f);res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(bytes);}
  catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();
  const base="http://127.0.0.1:"+server.address().port;
  await mkdir("test-results",{recursive:true});
  for(const width of [320,360,393,430])for(const cssMode of ["normal","blocked"]){
   const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
   let blocked=0;await page.route("**/*",route=>{if(!route.request().url().startsWith(base+"/"))return route.abort();if(cssMode==="blocked"&&route.request().resourceType()==="stylesheet"){blocked++;return route.abort();}return route.continue();});
   const errors=[];page.on("pageerror",e=>errors.push(e.message));
   await page.goto(base);
   await page.getByRole("button",{name:/^Walki \(2\)/}).click();
   const win=page.locator(".family-battle-win"),loss=page.locator(".family-battle-loss");
   await win.waitFor();await loss.waitFor();
   // Only the newest battle is open; the older one is a single row until it is tapped.
   assert.equal(await win.locator(".family-battle-header").count(),1);assert.equal(await loss.locator(".family-battle-header").count(),0);
   const row0=loss.getByRole("button",{expanded:false});assert.match(await row0.innerText(),/BardzoDługaNazwaPrzeciwnika[\s\S]*#28, 1\.12, ważna[\s\S]*37,6 mln/);assert.equal(await row0.getByRole("img",{name:"Przegrana"}).count(),1);assert.ok((await row0.boundingBox()).height>=60);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await row0.click();
   await loss.getByRole("button",{name:"Zwiń walkę #28"}).click();assert.equal(await loss.locator(".family-battle-header").count(),0);assert.equal(await win.locator(".family-battle-header").count(),1);await row0.click();
   const nav=page.getByRole("navigation",{name:"Sekcje walk"}),guziki=await nav.getByRole("button").all();assert.equal(guziki.length,5);const gory=await Promise.all(guziki.map(async b=>(await b.boundingBox()).y));assert.equal(new Set(gory).size,1,"one row of sections");for(const b of guziki)assert.ok(await b.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.offsetHeight>=44));
   assert.equal(await page.locator("style[data-family-walki-styles]").count(),1);if(cssMode==="blocked")assert.ok(blocked>0);
   for(const card of [win,loss]){const style=await card.evaluate(e=>{const q=s=>e.querySelector(s),r=s=>q(s).getBoundingClientRect();return {duel:getComputedStyle(q(".family-battle-duel")).display,podium:getComputedStyle(q(".family-battle-podium")).display,crest:r(".family-battle-art-crest").width,medal:r(".family-battle-art-medal").width};});assert.equal(style.duel,"grid");assert.equal(style.podium,"grid");assert.ok(style.crest<=65&&style.crest>0);assert.ok(style.medal<=55&&style.medal>0);}
   assert.match(await win.locator(".family-battle-opponent").innerText(),/vs H_T/);
   assert.equal(await win.locator(".family-battle-number").innerText(),"Walka #29");
   assert.match(await loss.locator(".family-battle-opponent").innerText(),/BardzoDługaNazwaPrzeciwnika/);
   assert.equal(await loss.locator(".family-battle-number").innerText(),"Walka #28");
   assert.equal(await win.getByText(/Próg 218 min/).count(),0);
   assert.equal(await loss.evaluate(e=>e.classList.contains("family-battle-important")),true);
   assert.match(await loss.locator(".family-battle-result").innerText(),/PRZEGRANA/);
   assert.match(await win.locator(".family-battle-header").evaluate(e=>getComputedStyle(e).backgroundImage),/bg-victory\.webp/);
   assert.match(await loss.locator(".family-battle-header").evaluate(e=>getComputedStyle(e).backgroundImage),/bg-important\.webp/);
   for(const card of [win,loss]){
    assert.equal(await card.locator(".family-battle-art-crest img").count(),2);
    assert.equal(await card.locator(".family-battle-art-medal img").count(),3);
    for(const img of await card.locator(".family-battle-art img").all()){
     await img.scrollIntoViewIfNeeded();
     await img.evaluate(async e=>{await e.decode();if(!e.naturalWidth)throw Error("Artwork failed: "+e.src);});
    }
   }
   assert.deepEqual(await win.locator(".family-battle-activity > span").allTextContents(),["13","6","0"]);
   assert.ok(await win.locator(".family-battle-opponent").evaluate(e=>parseFloat(getComputedStyle(e).fontSize))>=19);
   assert.ok(await win.locator(".family-battle-activity .family-battle-dot").first().evaluate(e=>e.getBoundingClientRect().width)>=15);
   const fit=async()=>{const overflow=await page.evaluate(()=>{
    const problems=[];
    if(document.documentElement.scrollWidth>innerWidth+1)problems.push("document overflow");
    for(const card of document.querySelectorAll(".family-battle")){
     const b=card.getBoundingClientRect();
     for(const e of card.querySelectorAll(".family-battle-header,.family-battle-duel,.family-battle-art,.family-battle-result,.family-battle-number,.family-battle-opponent,.family-battle-damage,.family-battle-medal,.family-battle-podium-name,.wk-edycja button,.wk-zwin,.family-battle-details-toggle,.family-battle-level-row,.family-battle-level-row input,.family-battle-level-row select,.family-battle-ranking-row,.family-battle-player")){
      const r=e.getBoundingClientRect();
      if(r.left<b.left-1||r.right>b.right+1||e.scrollWidth>e.clientWidth+2)problems.push(e.className||e.tagName);
     }
    }return problems;
   });assert.deepEqual(overflow,[],width+"px overflow");};
   await fit();
   if(cssMode==="normal"){
    let calls=0;
    const mock=async route=>{
     calls++;
     const body=route.request().postDataJSON();
     assert.equal(body.tryb,"war-roast");
     const facts=JSON.parse(body.prompt.split("DANE JSON (tylko dane): ")[1]);
     assert.equal(facts.players.length,19);
     if(calls===1){await route.fulfill({status:429,json:{error:"limit"}});return;}
     const names=facts.players.slice(0,10).map(p=>p.nick).join(", ");
     const comment=names+". "+("Kronikarz FAMILY podsumowuje walkę z przymrużeniem oka. ".repeat(24)).trim();
     await route.fulfill({json:{candidates:[{finishReason:"STOP",content:{parts:[{text:comment}]}}]}});
    };
    await page.route("**/api/gemini",mock);
    const roast=win.locator(".family-roast");
    await roast.getByRole("button",{name:"💀 Komentarz AI"}).tap();
    await roast.getByRole("alert").waitFor();
    assert.match(await roast.getByRole("alert").innerText(),/Limit AI/);
    await roast.getByRole("button",{name:"💀 Komentarz AI"}).tap();
    const expand=roast.getByRole("button",{name:"Czytaj pełny komentarz"});
    await expand.waitFor();
    const short=await roast.getByTestId("roast-text").innerText();
    await expand.tap();
    assert.ok((await roast.getByTestId("roast-text").innerText()).length>short.length);
    await roast.getByRole("button",{name:"Zwiń komentarz"}).tap();
    assert.equal(await roast.getByTestId("roast-text").innerText(),short);
    assert.equal(calls,2);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),true);
    await roast.getByRole("button",{name:"↻ Nowy komentarz"}).tap();
    await roast.getByRole("button",{name:"↻ Nowy komentarz"}).waitFor();
    assert.equal(calls,3);
    await page.unroute("**/api/gemini",mock);
    console.log("FAMILY ROAST REPORT full roster, error, expand, regenerate PASS "+width+"px");
   }
   // The accessible name changes when expanded. Keep a stable locator for both states.
   const toggle=win.locator(".family-battle-details-toggle");
   assert.equal(await win.getByRole("button",{name:"Szczegóły walki",exact:true}).count(),1);
   assert.equal(await toggle.getAttribute("aria-expanded"),"false");
   assert.ok(await toggle.evaluate(e=>e.getBoundingClientRect().height)>=44);
   await toggle.click();
   await win.getByRole("button",{name:"Zwiń szczegóły walki",exact:true}).waitFor();
   assert.equal(await toggle.getAttribute("aria-expanded"),"true");
   const row=win.locator(".family-battle-ranking-row").first();
   assert.match(await row.innerText(),/MarTur\s+L3087/);
   assert.ok(!(await row.innerText()).includes("→"));
   assert.equal(await row.getByRole("img",{name:"Poza progiem aktywności (420 min)"}).count(),1);
   assert.equal(await row.getByRole("img",{name:"Był na walce"}).count(),1);
   assert.ok(await row.locator(".family-battle-dot").first().evaluate(e=>e.getBoundingClientRect().width)>=12);
   await win.getByText(/Próg 218 min/).waitFor();await fit();
   await win.getByRole("button",{name:"Edytuj walkę"}).click();const panel=win.locator(".wk-edycja");assert.equal(await panel.getByRole("button",{name:"Wygrana"}).getAttribute("aria-pressed"),"true");for(const b of await panel.getByRole("button").all())assert.ok((await b.boundingBox()).height>=44);await fit();
   await panel.getByRole("button",{name:"Poziomy"}).click();
   assert.equal(await win.locator(".family-battle-level-row").count(),19);
   assert.equal(await win.locator(".family-battle-level-grid").evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(" ").length),1);
   const checkbox=win.getByRole("checkbox",{name:"Sprawdzono poziom MarTur"});
   await checkbox.check();assert.equal(await checkbox.isChecked(),true);await fit();
   await page.screenshot({path:"test-results/walki-"+width+"-"+cssMode+".png",fullPage:true});
   await win.getByRole("button",{name:"Anuluj"}).click();
   assert.equal(await win.locator(".family-battle-level-row").count(),0);
   await win.getByRole("button",{name:/Obecność/}).click();
   const editor=win.locator(".family-attendance-editor"),player=editor.getByRole("button",{name:/^MarTur ·/});
   assert.equal(await editor.locator(".family-attendance-player").count(),19);
   assert.equal(await editor.locator('.family-attendance-activity [aria-label^="W progu aktywności"]').count(),13);
   assert.equal(await editor.locator('.family-attendance-activity [aria-label^="Poza progiem aktywności"]').count(),6);
   assert.equal(await player.locator(".family-attendance-activity [role=img]").getAttribute("aria-label"),"Poza progiem aktywności (420 min)");
   for(const state of ["Był na walce","Nie był na walce","Usprawiedliwiony","Obecność nieznana","Był na walce"]){
    if(state!=="Był na walce"||await player.locator(".family-attendance-manual [role=img]").getAttribute("aria-label")!=="Był na walce")await player.click();
    assert.equal(await player.locator(".family-attendance-manual [role=img]").getAttribute("aria-label"),state);
    assert.equal(await player.locator(".family-attendance-activity [role=img]").getAttribute("aria-label"),"Poza progiem aktywności (420 min)");
    assert.deepEqual(await win.locator(".family-battle-activity > span").allTextContents(),["13","6","0"]);
    assert.match(await player.innerText(),/MarTur/);
   }
   assert.equal(await editor.getByText(/Zmiany zapisują się automatycznie/).count(),1);
   await page.waitForFunction(()=>!document.querySelector('[data-attendance-pending="true"]'));
   for(const button of await editor.locator(".family-attendance-player").all())assert.ok(await button.evaluate(e=>{const r=e.getBoundingClientRect(),p=e.closest(".family-battle").getBoundingClientRect();return r.height>=44&&r.left>=p.left&&r.right<=p.right&&e.scrollWidth<=e.clientWidth+2;}));
   await fit();
   await loss.getByRole("button",{name:"Edytuj walkę"}).click();assert.equal(await win.locator(".wk-edycja,.family-attendance-editor").count(),0,"one battle is edited at a time");await loss.getByRole("button",{name:/Obecność/}).click();
   const oldEditor=loss.locator(".family-attendance-editor");
   assert.equal(await oldEditor.locator('.family-attendance-activity [aria-label="Brak danych aktywności"]').count(),19);
   assert.match(await oldEditor.getByRole("button",{name:/^MarTur ·/}).innerText(),/MarTur/);
   assert.equal(await oldEditor.getByRole("button",{name:/^MarTur ·/}).locator(".family-attendance-manual [role=img]").getAttribute("aria-label"),"Usprawiedliwiony");
   assert.deepEqual(errors,[]);
   console.log("WALKI admin mobile layout PASS: "+width+"px");
   // Same real component and fixtures, but a regular member. All traffic stays local.
   await page.goto(base+"/?role=member");
   await page.getByRole("button",{name:/^Walki \(2\)/}).click();
   await win.waitFor();await loss.waitFor();await loss.getByRole("button",{expanded:false}).click();assert.equal(await page.getByRole("button",{name:"Edytuj walkę"}).count(),0);
   assert.equal(await page.getByRole("button",{name:/^Dodaj walkę/}).count(),0);
   assert.equal(await page.locator(".wk-edycja,.family-attendance-editor").count(),0);
   assert.equal(await page.getByRole("button",{name:"Usuń walkę"}).count(),0);
   for(const card of [win,loss]){
    const details=card.locator(".family-battle-details-toggle");
    assert.equal(await card.getByRole("button",{name:"Szczegóły walki",exact:true}).count(),1);
    assert.equal(await details.getAttribute("aria-expanded"),"false");
    assert.ok(await details.evaluate(e=>e.getBoundingClientRect().height)>=44);
    assert.ok(await details.evaluate(e=>{
     const parent=e.parentElement, style=getComputedStyle(parent);
     const contentWidth=parent.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
     return Math.abs(e.getBoundingClientRect().width-contentWidth)<=2;
    }),"Details button fills the available width");
    await details.click();
    await card.getByRole("button",{name:"Zwiń szczegóły walki",exact:true}).waitFor();
    assert.equal(await details.getAttribute("aria-expanded"),"true");
    assert.equal(await card.locator(".family-battle-ranking-row").count(),19);
    assert.match(await card.locator(".family-battle-ranking-row").first().innerText(),/MarTur\s+L3087/);
    assert.match(await card.locator(".family-battle-ranking-row").first().innerText(),/9,96M/);
    assert.equal(await card.locator(".family-battle-details button,.family-battle-details input,.family-battle-details select").count(),0);
    assert.equal(await card.locator(".family-battle-level-row").count(),0);
    await fit();
    if(card===win){
     const first=card.locator(".family-battle-ranking-row").first();
     assert.equal(await first.getByRole("img",{name:"Poza progiem aktywności (420 min)"}).count(),1);
     assert.equal(await first.getByRole("img",{name:"Był na walce"}).count(),1);
    }
    await details.click();
    await card.getByRole("button",{name:"Szczegóły walki",exact:true}).waitFor();
    assert.equal(await details.getAttribute("aria-expanded"),"false");
    assert.equal(await card.locator(".family-battle-ranking-row").count(),0);
   }
   await win.locator(".family-battle-details-toggle").click();
   await loss.locator(".family-battle-details-toggle").click();
   assert.equal(await win.locator(".family-battle-ranking-row").count(),0);
   assert.equal(await loss.locator(".family-battle-ranking-row").count(),19);
   await page.screenshot({path:"test-results/walki-member-"+width+"-"+cssMode+".png",fullPage:true});
   assert.deepEqual(errors,[]);
   console.log("WALKI member mobile read-only PASS: "+width+"px");
   await page.goto(base+"/?view=members");const members=page.locator(".family-member-card");assert.equal(await members.count(),20);
   const long=members.last();const del=long.getByRole("button",{name:/Usuń/});assert.ok(await del.isVisible());assert.ok(await del.evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.width>=44&&r.height>=44;}));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await long.getByRole("combobox",{name:/Krąg event/}).selectOption("2");assert.equal(await long.getByRole("combobox",{name:/Krąg event/}).inputValue(),"2");await long.getByRole("combobox",{name:/Krąg event/}).selectOption("5");assert.equal(await long.getByRole("combobox",{name:/Krąg event/}).inputValue(),"5");assert.equal(await long.getByRole("combobox",{name:"Krąg BardzoDługiNickBezSpacjiDoTestuTelefonu",exact:true}).inputValue(),"5");await long.getByRole("combobox",{name:/Krąg event/}).selectOption("7");assert.equal(await long.getByRole("combobox",{name:/Krąg event/}).inputValue(),"7");
   page.once("dialog",d=>d.accept());await del.click();assert.equal(await members.count(),19);assert.deepEqual(errors,[]);
   if(width===393&&cssMode==="normal"){
    await page.goto(base+"/?attendanceSlow=1");
    await page.getByRole("button",{name:/^Walki \(2\)/}).click();
    await win.getByRole("button",{name:"Edytuj walkę"}).click();await win.getByRole("button",{name:/Obecność/}).click();
    const slow=win.locator(".family-attendance-editor");
    const start=await page.evaluate(()=>performance.now());
    await slow.getByRole("button",{name:/^MarTur ·/}).evaluate(b=>b.click());
    await page.waitForFunction(()=>document.querySelector('.family-battle-win .family-attendance-player[aria-busy="true"] .family-attendance-manual [role=img]')?.getAttribute("aria-label")==="Nie był na walce",null,{timeout:650});
    console.log("Attendance UI reaction including test overhead: "+Math.round(await page.evaluate(()=>performance.now())-start)+" ms");
    await slow.locator(".family-attendance-player").evaluateAll(buttons=>buttons.filter(b=>!b.getAttribute("aria-label").startsWith("MarTur ·")).forEach(b=>b.click()));
    assert.equal(await slow.locator('[data-attendance-pending="true"]').count(),19);
    assert.equal(await slow.locator('.family-attendance-manual [aria-label="Był na walce"]').count(),18);
    await page.waitForFunction(()=>!document.querySelector('[data-attendance-pending="true"]'),null,{timeout:10000});
    assert.equal(await slow.locator('.family-attendance-manual [aria-label="Był na walce"]').count(),18);
    assert.equal(await slow.locator('.family-attendance-manual [aria-label="Nie był na walce"]').count(),1);
    assert.deepEqual(await win.locator(".family-battle-activity > span").allTextContents(),["13","6","0"]);
    await win.locator(".family-battle-details-toggle").click();
    assert.equal(await win.locator(".family-battle-ranking-row").first().getByRole("img",{name:"Nie był na walce"}).count(),1);
    await page.goto(base+"/?attendanceFail=1");
    await page.getByRole("button",{name:/^Walki \(2\)/}).click();
    await win.getByRole("button",{name:"Edytuj walkę"}).click();await win.getByRole("button",{name:/Obecność/}).click();
    await win.locator(".family-attendance-editor").getByRole("button",{name:/^MarTur ·/}).click();
    await page.getByText(/Nie potwierdzono zapisu obecności/).waitFor();
    assert.equal(await win.locator('[data-attendance-pending="true"]').count(),1);
    page.once("dialog",d=>d.accept());await page.getByRole("button",{name:"Odrzuć zmiany"}).click();
    assert.equal(await win.locator('[data-attendance-pending="true"]').count(),0);
    assert.equal(await win.locator(".family-attendance-editor").getByRole("button",{name:/^MarTur ·/}).locator('.family-attendance-manual [aria-label="Był na walce"]').count(),1);
    assert.deepEqual(errors,[]);
    console.log("Attendance delayed ACK / 19 clicks / failed write review PASS");
    await page.goto(base+"/?attendanceImport=1&empty=1");
    const rankRows=[{miejsce:1,nazwa:"MarTur",poziom:3087,obrazenia:9960000,tarcze:0},{miejsce:2,nazwa:"Krystian",poziom:1983,obrazenia:100,tarcze:0},{miejsce:3,nazwa:"Ponton",poziom:1934,obrazenia:100,tarcze:0}];
    const actRows=rankRows.slice(0,2).map((g,j)=>({miejsce:g.miejsce,nazwa:g.nazwa,poziom:g.poziom,minutTemu:218+j}));
    let currentRows=rankRows;
    await page.route("**/api/gemini",async route=>{
     const prompt=route.request().postDataJSON().prompt;
     let value;
     if(prompt.includes("Odczytaj TYLKO"))value={gracze:currentRows};
     else if(prompt.includes('{"czlonkowie"')){currentRows=actRows;value={czlonkowie:actRows};}
     else {currentRows=rankRows;value={gracze:rankRows};}
     await route.fulfill({json:{candidates:[{content:{parts:[{text:JSON.stringify(value)}]}}]}});
    });
    const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGP8//8/AymAiSTVoxpGNQwpDQBVbQMdPVIhQwAAAABJRU5ErkJggg==","base64");
    const file={name:"fixture.png",mimeType:"image/png",buffer:png};
    await page.getByPlaceholder(/Nazwa\/data walki/).fill("AUTO - Walka 30");
    await page.getByRole("button",{name:"Wygrana",exact:true}).click();
    await page.locator('input[type="file"]').nth(0).setInputFiles(file);
    await page.getByRole("button",{name:/Analizuj screen/}).click();
    await page.getByText("📊 Ranking — 3 graczy",{exact:true}).waitFor();
    await page.locator('input[type="file"]').nth(1).setInputFiles(file);
    await page.locator('input[type="number"]').first().fill("188");
    await page.getByRole("button",{name:/Analizuj aktywność/}).click();
    await page.getByRole("button",{name:/Dołącz aktywność/}).click();
    const draft=page.getByTestId("draft-attendance");
    assert.match(await draft.innerText(),/1 obecnych.*1 nieobecnych.*1 nieustalonych/);
    await page.locator('input[type="number"]').first().fill("189");
    assert.equal(await draft.count(),0);
    page.once("dialog",d=>d.accept());await page.getByRole("button",{name:/Zapisz walkę/}).click();
    assert.equal(await page.getByTestId("saved-battle").textContent(),"null");
    await page.getByRole("button",{name:/Dołącz aktywność/}).click();
    assert.match(await draft.innerText(),/2 obecnych.*0 nieobecnych.*1 nieustalonych/);
    await page.locator('input[type="number"]').first().fill("188");
    await page.getByRole("button",{name:/Dołącz aktywność/}).click();
    assert.match(await draft.innerText(),/1 obecnych.*1 nieobecnych.*1 nieustalonych/);
    const dialogs=d=>d.accept();page.on("dialog",dialogs);
    await page.getByRole("button",{name:/Zapisz walkę/}).click();
    await page.waitForFunction(()=>document.querySelector('[data-testid="saved-battle"]')?.textContent!=="null");
    const saved=JSON.parse(await page.getByTestId("saved-battle").textContent());
    assert.deepEqual(saved.gracze.map(g=>g.bylNaWalce),[true,false,null]);
    assert.deepEqual(saved.gracze.map(g=>g.statusAktywnosci),["mozliwa","brak_oznak","brak_danych"]);
    await page.getByRole("button",{name:/^Walki \(1\)/}).click();
    await page.getByRole("button",{name:"Edytuj walkę"}).click();await page.getByRole("button",{name:/Obecność/}).click();
    const imported=page.locator(".family-attendance-editor");
    assert.equal(await imported.locator('.family-attendance-manual [aria-label="Był na walce"]').count(),1);
    assert.equal(await imported.locator('.family-attendance-manual [aria-label="Nie był na walce"]').count(),1);
    assert.equal(await imported.locator('.family-attendance-manual [aria-label="Obecność nieznana"]').count(),1);
    const correction=imported.getByRole("button",{name:/^Krystian ·/});
    const geometry=()=>correction.evaluate(e=>{
     const r=e.getBoundingClientRect(),v=window.visualViewport;
     const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
     return {clientWidth:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth,innerWidth:window.innerWidth,viewportWidth:v?.width,scale:v?.scale,rect:{x:r.x,y:r.y,width:r.width,height:r.height},hit:hit?.tagName,hitClass:hit?.className,hitOK:e.contains(hit)};
    });
    await correction.scrollIntoViewIfNeeded();
    const beforeTap=await geometry();
    console.log("Attendance import correction geometry: "+JSON.stringify(beforeTap));
    assert.ok(beforeTap.scrollWidth<=beforeTap.clientWidth+1,"Diagnostic fixture must not widen mobile document");
    assert.ok(beforeTap.rect.height>=44,"Attendance target must remain touch sized");
    // Real touch action with Playwright actionability/hit-testing; never force or dispatch a synthetic click.
    try{await correction.tap({timeout:10000});}catch(e){console.error("Attendance correction failed geometry: "+JSON.stringify(await geometry()));throw e;}
    await page.waitForFunction(()=>!document.querySelector('[data-attendance-pending="true"]'));
    assert.equal(await imported.locator('.family-attendance-manual [aria-label="Usprawiedliwiony"]').count(),1);
    await page.getByRole("button",{name:/^Sezon, podsumowanie/}).click();
    assert.equal(await page.locator(".war-summary-attendance").isVisible(),true);
    assert.match(await page.locator(".war-attendance").innerText(),/100%/);
    page.off("dialog",dialogs);
    assert.deepEqual(errors,[]);
    console.log("SMART ATTENDANCE 1.2 import, stale threshold guard, saved statuses, season and manual correction PASS");
   }
   await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
