import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("WAR ROOM current and archived season role controls and mobile layout",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname;const f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
 for(const width of [320,360,393,430])for(const role of ["admin","member"])for(const cssMode of ["normal","blocked"]){
  const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"});
  let blockedStyles=0;
  await page.route("**/*",route=>{
   if(!route.request().url().startsWith(base+"/"))return route.abort();
   if(cssMode==="blocked"&&route.request().resourceType()==="stylesheet"){blockedStyles++;return route.abort();}
   return route.continue();
  });
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base+"/?reportTest=1&role="+role);await page.getByRole("button",{name:/Podsumowanie sezonu/}).click();
  const war=page.locator(".family-war-room");await war.waitFor();
  assert.equal(await war.locator(".war-kpi").count(),4);assert.equal(await war.locator(".war-podium-card").count(),3);
  assert.match(await war.locator(".war-kpi").nth(1).innerText(),/1 \/ 1/);
  const context=width+"px "+role+" "+cssMode;
  const fit=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),context+" overflow");
  const styled=async(empty=false)=>{
   const actual=await war.evaluate(el=>{
    const q=s=>el.querySelector(s),rect=e=>e.getBoundingClientRect(),display=e=>getComputedStyle(e).display;
    const k=q(".war-kpis"),cards=[...k.children],a=rect(cards[0]),b=rect(cards[1]),c=rect(cards[2]);
    const hero=q(".war-hero"),crest=q(".war-hero .family-battle-art img"),p=q(".war-podium"),summary=q("summary"),bar=q(".war-bar");
    const podium=p?[...p.children].map(e=>({rank:Number(e.dataset.rank),x:rect(e).x,bottom:rect(e).bottom,height:rect(e).height,display:display(e),image:rect(e.querySelector("img")).width})):null;
    return {root:display(el),kpis:display(k),card:display(cards[0]),twoColumns:b.x>a.x&&Math.abs(a.y-b.y)<2&&c.y>a.y,
     border:parseFloat(getComputedStyle(cards[0]).borderTopWidth),heroAlign:getComputedStyle(hero).textAlign,heroArt:getComputedStyle(hero).backgroundImage,
     crest:rect(crest).width,summary:summary?display(summary):null,summaryHeight:summary?rect(summary).height:null,
     bar:bar?rect(bar).height:null,podiumDisplay:p?display(p):null,podium};
   });
   assert.equal(actual.root,"grid",context);
   assert.equal(actual.kpis,"grid",context);assert.equal(actual.card,"grid",context);assert.equal(actual.twoColumns,true,context);
   assert.ok(actual.border>=1,context);assert.equal(actual.heroAlign,"center",context);
   assert.match(actual.heroArt,/bg-important\.webp/,context);assert.ok(actual.crest>0&&actual.crest<=89,context);
   if(!empty){
    assert.equal(actual.summary,"flex",context);assert.ok(actual.summaryHeight>=48,context);assert.ok(actual.bar>=7,context);
    assert.equal(actual.podiumDisplay,"grid",context);const [one,two,three]=actual.podium;
    assert.ok(two.x<one.x&&one.x<three.x,context);
    assert.ok(one.height>two.height&&one.height>three.height,context);
    assert.ok(Math.abs(one.bottom-two.bottom)<2&&Math.abs(one.bottom-three.bottom)<2,context);
    for(const card of actual.podium){assert.equal(card.display,"flex",context);assert.ok(card.image>0&&card.image<=69,context);}
   }
  };
  if(cssMode==="blocked")assert.ok(blockedStyles>0,"A real CSS request must be blocked");
  const damage=war.locator(".war-summary-damage"),attendance=war.locator(".war-summary-attendance");
  const checkTables=async()=>{
   assert.equal(await damage.locator("tbody tr").count(),19);assert.equal(await attendance.locator(".war-attendance tbody tr").count(),19);
   assert.ok(await damage.isVisible()&&await attendance.isVisible());
   const layout=await war.evaluate(e=>[".war-summary-damage",".war-summary-attendance",".war-podium",".war-social"].map(s=>e.querySelector(s).getBoundingClientRect().top));
   assert.ok(layout.every((v,i)=>!i||v>layout[i-1]),"tables before podium and export");
   assert.deepEqual(await damage.locator('tbody tr[data-player="MarTur"] td').allTextContents(),["1","19,92M","9,96M","+5*"]);
   assert.match(await damage.innerText(),/przyrost wstępny/);
   assert.deepEqual(await attendance.locator('.war-attendance tbody tr[data-player="MarTur"] td').allTextContents(),["1","0","1","0","100%"]);
   assert.deepEqual(await attendance.locator('.war-attendance tbody tr[data-player="Krystian"] td').allTextContents(),["0","1","0","1","0%"]);
   assert.deepEqual(await attendance.locator('.war-attendance tbody tr[data-player="Ponton"] td').allTextContents(),["1","0","0","1","100%"]);
   assert.ok(await attendance.locator(".war-attendance tbody tr").first().innerText().then(s=>s.includes("100%")));
   assert.deepEqual(await attendance.locator('.war-attendance tbody tr[data-player="Fallven"] td').allTextContents(),["0","0","0","2","—"]);
   assert.equal(await damage.locator('tbody tr[data-player="Fallven"] td').last().textContent(),"—");
   assert.equal(await attendance.locator(".war-attendance tbody tr").last().getAttribute("data-player"),"Fallven");
   await damage.getByRole("button",{name:"Przyrost lvl"}).click();
   assert.equal(await damage.locator("tbody tr").first().getAttribute("data-player"),"Krystian");
   assert.equal(await damage.getByRole("button",{name:"Przyrost lvl"}).getAttribute("aria-pressed"),"true");
   assert.equal(await damage.locator('thead th').last().getAttribute("aria-sort"),"descending");
   await damage.getByRole("button",{name:"Obrażenia",exact:true}).click();
   assert.equal(await damage.locator("tbody tr").first().getAttribute("data-player"),"MarTur");
   const geometry=await war.locator(".war-overview-table:visible").evaluateAll(els=>els.map(e=>({w:e.clientWidth,scroll:e.scrollWidth,font:parseFloat(getComputedStyle(e).fontSize)})));
   assert.ok(geometry.every(x=>x.scroll<=x.w+1&&x.font>=11),"readable tables fit");
   await fit();
  };
  await checkTables();
  await attendance.locator("summary").click();assert.equal(await attendance.locator(".war-threshold-table tbody tr").count(),19);await fit();await attendance.locator("summary").click();
  await fit();await styled();await page.screenshot({path:"test-results/war-room-"+role+"-"+width+"-"+cssMode+".png",fullPage:true});
  for(const name of ["Walki priorytetowe","Wyróżnienia sezonu","Odznaki sezonu","Akta członków","Ranking sezonu"]){const summary=war.locator("summary").filter({hasText:name});if(await summary.count()){await summary.click();await fit();await summary.click();}}
  await war.locator(".war-social summary").click();
  const social=war.locator(".war-social");assert.equal(await social.locator("tbody tr").count(),12);
  await social.getByRole("button",{name:"Pełny · wszyscy"}).click();assert.equal(await social.locator("tbody tr").count(),19);
  for(const mode of ["damage","priority","attendance","level","general"]){await social.getByRole("combobox",{name:"Rodzaj raportu"}).selectOption(mode);await fit();assert.equal(await social.locator("tbody tr").count(),19);}
  if(width===393&&role==="admin"&&cssMode==="normal"){const downloadPromise=page.waitForEvent("download");await social.getByRole("button",{name:"Zapisz raport PNG"}).click();const download=await downloadPromise;const png=await readFile(await download.path());assert.equal(png.subarray(1,4).toString(),"PNG");assert.equal(png.readUInt32BE(16),1080);assert.equal(png.readUInt32BE(20),266+19*58+96);}
  await social.getByRole("button",{name:"Kompakt · TOP 12"}).click();await page.screenshot({path:"test-results/war-room-social-"+role+"-"+width+"-"+cssMode+".png"});await social.locator("summary").click();
  await war.locator(".war-badge-gallery summary").click();assert.equal(await war.locator(".war-badge-card svg").count(),20);assert.equal(new Set(await war.locator(".war-badge-card svg").evaluateAll(els=>els.map(e=>e.dataset.badge))).size,20);await fit();await war.locator(".war-badge-gallery summary").click();
  await war.locator("summary").filter({hasText:"Ranking sezonu"}).click();
  assert.equal(await war.getByRole("button",{name:/Zmień nick/}).count(),role==="admin"?19:0);
  assert.equal(await war.locator(".war-command").count(),role==="admin"?1:0);
  const criterion=war.getByRole("combobox",{name:"Kryterium rankingu"});assert.equal(await criterion.locator("option").count(),6);
  const aligned=async()=>{
   const geometry=await war.locator(".war-ranked-player").evaluateAll(cards=>cards.map(card=>{
    const grid=card.querySelector(".war-rank-grid"),box=grid.getBoundingClientRect(),cells=[...grid.children].map(e=>{const r=e.getBoundingClientRect();return {x:r.x-box.x,y:r.y-box.y,w:r.width,h:r.height};});
    return {display:getComputedStyle(grid).display,cells,overflow:grid.scrollWidth>grid.clientWidth+1};
   }));
   for(const g of geometry){assert.equal(g.display,"grid");assert.equal(g.cells.length,5);assert.equal(g.overflow,false);const [a,b,c,d,e]=g.cells;assert.ok(b.x>a.x&&Math.abs(a.y-b.y)<1);assert.ok(Math.abs(c.x-a.x)<1&&Math.abs(d.x-b.x)<1&&Math.abs(c.y-d.y)<1);assert.ok(Math.abs(e.x-a.x)<1&&e.w>a.w);assert.ok(Math.abs(a.w-b.w)<1);for(let i=0;i<5;i++){assert.ok(Math.abs(g.cells[i].x-geometry[0].cells[i].x)<1);assert.ok(Math.abs(g.cells[i].y-geometry[0].cells[i].y)<1);}}
  };
  for(const id of ["average","priority","attendance","level","shields","damage"]){await criterion.selectOption(id);assert.equal(await war.locator(".war-ranked-player").count(),19);await fit();await aligned();}
  await war.locator(".war-ranked-player").first().scrollIntoViewIfNeeded();
  await page.screenshot({path:"test-results/war-room-ranking-"+role+"-"+width+"-"+cssMode+".png"});
  await war.locator(".war-comparison summary").click();assert.equal(await war.locator(".war-comparison-row").count(),4);await fit();
  assert.equal(await war.locator("summary").filter({hasText:"Raport wywiadu AI"}).count(),role==="admin"?1:0);
  await page.getByRole("button",{name:/Poprzednie sezony/}).click();await war.waitFor();await styled();await checkTables();
  await war.locator("summary").filter({hasText:"Ranking sezonu"}).click();
  assert.equal(await war.getByRole("button",{name:/Zmień nick/}).count(),0);
  assert.equal(await war.locator(".war-command").count(),0);
  assert.equal(await war.locator("summary").filter({hasText:"Raport wywiadu AI"}).count(),0);await fit();
  await page.goto(base+"/?role="+role+"&empty=1");await page.getByRole("button",{name:/Podsumowanie sezonu/}).click();await war.waitFor();assert.equal(await war.locator(".war-kpi").count(),4);assert.equal(await war.locator(".war-podium-card").count(),0);assert.equal(await war.locator(".war-summary-damage,.war-summary-attendance").count(),0);assert.match(await war.locator(".war-empty").innerText(),/Brak zapisanych walk/);await fit();await styled(true);assert.deepEqual(errors,[]);await page.close();console.log("WAR ROOM "+role+" "+width+"px CSS "+cssMode+" PASS");
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
