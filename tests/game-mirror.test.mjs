import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
async function verifyMissing(deck){
 const tiles=await deck.locator(".gm-missing").evaluateAll(cards=>cards.map(e=>{
  const s=getComputedStyle(e),o=e.querySelector(".gm-ownership"),status=e.querySelector(".gm-card-status"),dup=e.querySelector(".gm-dup");
  const marker=e.querySelector(".gm-card-state");
  return {border:s.borderTopColor,bg:s.backgroundColor,image:s.backgroundImage,shadow:s.boxShadow,laurel:getComputedStyle(o,"::before").content,pressed:o.getAttribute("aria-pressed"),label:status?.textContent,statusColor:status&&getComputedStyle(status).color,available:e.classList.contains("gm-available"),rarity:e.classList.contains("gm-diamond")?"diamond":"gold",marker:marker.textContent,dupDisabled:dup?dup.disabled:null};
 }));
 assert.ok(tiles.length>0);
 for(const tile of tiles){
  assert.equal(tile.border,"rgb(53, 54, 58)");
  assert.equal(tile.bg,"rgb(17, 18, 20)");
  assert.equal(tile.image,"none");assert.equal(tile.shadow,"none");
  assert.equal(tile.laurel,"none");assert.equal(tile.pressed,"false");
  assert.equal(tile.marker,"×");
  assert.equal(tile.label,tile.available?"Dostępna":"Brak");
  assert.equal(tile.statusColor,tile.available?"rgb(159, 224, 187)":"rgb(167, 168, 174)");
  if(tile.dupDisabled!==null)assert.equal(tile.dupDisabled,true);
 }
 assert.ok(tiles.some(t=>t.available)&&tiles.some(t=>!t.available),"fixture covers available and unavailable");
 assert.ok(tiles.some(t=>t.rarity==="gold")&&tiles.some(t=>t.rarity==="diamond"),"fixture covers both rarities");
}
async function verifyOwned(tile,diamond){
 const s=await tile.evaluate(e=>{const c=getComputedStyle(e);return {border:c.borderTopColor,image:c.backgroundImage,shadow:c.boxShadow};});
 assert.equal(s.border,diamond?"rgb(131, 214, 255)":"rgb(237, 197, 93)");
 assert.match(s.image,/radial-gradient/);assert.notEqual(s.shadow,"none");
 assert.equal(await tile.locator(".gm-ownership").getAttribute("aria-pressed"),"true");
 assert.equal(await tile.locator(".gm-card-status:not(.gm-dup-label)").count(),0);
}
test("GAME MIRROR: order, stable controls, filters, roles and responsive grid",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{
  try{const p=new URL(req.url,"http://localhost").pathname;const f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}
  catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{
  browser=await chromium.launch();
  const base="http://127.0.0.1:"+server.address().port;
  await mkdir("test-results",{recursive:true});
  for(const width of [320,360,393,430,900,1440]){
   const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,serviceWorkers:"block"});
   await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   const errors=[];page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
   await page.goto(base+"/?view=mirror");
   const deck=page.locator(".gm-deck").first();
   const card=deck.getByRole("button",{name:"Karta Karta 1",exact:true});
   const dup=deck.getByRole("button",{name:"Duplikat Karta 1",exact:true});
   await card.waitFor();
   const artwork=await page.evaluate(async()=>{const image=new Image();image.src="/static/game-mirror/header-family-friend.webp";await image.decode();return [image.naturalWidth,image.naturalHeight];});
   assert.deepEqual(artwork,[1774,887]);
   const layers=await page.locator(".gm-header").evaluate(e=>{
    const layer=getComputedStyle(e,"::before"),parent=getComputedStyle(e);
    return {image:layer.backgroundImage,position:layer.position,pointerEvents:layer.pointerEvents,backgroundSize:layer.backgroundSize,height:parseFloat(layer.height),headerHeight:e.clientHeight,isolation:parent.isolation,background:parent.backgroundColor};
   });
   assert.match(layers.image,/header-family-friend\.webp/);
   assert.equal((layers.image.match(/linear-gradient\(/g)||[]).length,2,"soft horizontal and vertical edges");
   assert.equal(layers.position,"absolute");
   assert.equal(layers.pointerEvents,"none");
   assert.equal(layers.isolation,"isolate");
   assert.equal(layers.background,"rgb(8, 8, 8)");
   assert.match(layers.backgroundSize,/cover/);
   assert.ok(Math.abs(layers.height-layers.headerHeight)<=1,"artwork fills header height");
   const header=await page.locator(".gm-header").evaluate(e=>{
    const title=e.querySelector(".gm-app-title"),copy=e.querySelector(".gm-header-copy"),actions=e.querySelector(".gm-header-actions");
    const h=e.getBoundingClientRect(),t=title.getBoundingClientRect(),c=copy.getBoundingClientRect(),a=actions.getBoundingClientRect();
    const st=getComputedStyle(title),hs=getComputedStyle(e);
    return {color:st.color,fontSize:parseFloat(st.fontSize),letterSpacing:parseFloat(st.letterSpacing),titleFits:title.scrollWidth<=title.clientWidth+1,copyRight:c.right,actionsRight:a.right,titleRight:t.right,headerRight:h.right,reserve:parseFloat(hs.paddingRight)};
   });
   assert.equal(header.color,"rgb(255, 228, 154)");
   assert.ok(header.titleFits&&header.letterSpacing<=.65,width+"px compact title");
   assert.equal(await page.locator(".gm-brand-word").textContent(),"FAMILY");
   assert.equal(await page.locator(".gm-brand-subtitle").textContent(),"GANG MANAGER");
   assert.ok(await page.locator(".gm-brand-row").evaluate(e=>e.scrollWidth<=e.clientWidth+1),width+"px wordmark fits");
   if(width<800){
    assert.ok(header.fontSize<=16&&header.reserve>=96,width+"px portrait lane");
    assert.ok(Math.max(header.titleRight,header.copyRight,header.actionsRight)<=header.headerRight-header.reserve+1,width+"px header overlap");
   }
   assert.deepEqual(await deck.locator(".gm-card-name").allTextContents(),["Karta 1","Karta 2","Karta 3","Bardzo długa nazwa karty","Karta 5","Karta 6","Karta 7","Karta 8","Karta 9"]);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px overflow");
   const columns=await page.locator(".gm-decks").evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(" ").length);
   assert.equal(columns,width>=1200?3:width>=760?2:1);
   const size=await dup.boundingBox();assert.ok(size.width>=44&&size.height>=44);
   assert.equal(await dup.isEnabled(),false);
   await verifyMissing(deck);
   await card.click();assert.equal(await card.getAttribute("aria-pressed"),"true");
   const goldTile=deck.locator(".gm-card").first();
   const diamondTile=deck.locator(".gm-card").nth(1);
   const diamondCard=diamondTile.locator(".gm-ownership");
   const diamondDup=diamondTile.locator(".gm-dup");
   await diamondCard.click();
   await verifyOwned(goldTile,false);await verifyOwned(diamondTile,true);
   for(const [tile,control] of [[goldTile,dup],[diamondTile,diamondDup]]){
    const read=()=>control.evaluate(e=>{const s=getComputedStyle(e),b=e.getBoundingClientRect();return {bg:s.backgroundColor,fg:s.color,width:b.width,height:b.height};});
    const inactive=await read();
    assert.equal(inactive.bg,"rgb(23, 25, 28)");
    assert.equal(await control.getAttribute("aria-pressed"),"false");
    assert.equal(await tile.locator(".gm-dup-mark").count(),0);
    await control.click();
    assert.equal(await control.getAttribute("aria-pressed"),"true");
    const active=await read();
    assert.equal(active.bg,"rgb(19, 117, 74)");
    assert.equal(active.fg,"rgb(255, 255, 255)");
    assert.equal(active.width,inactive.width);assert.equal(active.height,inactive.height);
    assert.ok(active.width>=44&&active.height>=44);
    assert.equal(await tile.locator(".gm-dup-mark").textContent(),"✓ DUP");
    const description=await tile.locator(".gm-ownership").evaluate(e=>document.getElementById(e.getAttribute("aria-describedby"))?.textContent);
    assert.equal(description,"✓ DUP");
    await control.click();
    assert.equal(await control.getAttribute("aria-pressed"),"false");
    assert.equal((await read()).bg,inactive.bg);
    assert.equal(await tile.locator(".gm-dup-mark").count(),0);
   }
   await dup.click();
   await card.click();assert.equal(await dup.getAttribute("aria-pressed"),"false");assert.equal(await dup.isEnabled(),false);
   assert.equal(await goldTile.locator(".gm-dup-mark").count(),0);
   await diamondCard.click();
   await verifyMissing(deck);
   await page.getByRole("button",{name:"⭐ Złote",exact:true}).click();assert.equal(await deck.locator(".gm-card").count(),5);
   await page.getByRole("button",{name:"💎 Diamentowe",exact:true}).click();assert.equal(await deck.locator(".gm-card").count(),4);
   await page.getByRole("button",{name:"🃏 Wszystkie",exact:true}).click();
   await deck.getByRole("button",{name:"⚡ Uzupełnij",exact:true}).click();assert.equal(await deck.locator(".gm-ownership[aria-pressed=true]").count(),9);
   await deck.getByRole("button",{name:"🗑 Usuń",exact:true}).click();assert.equal(await deck.locator(".gm-ownership[aria-pressed=true]").count(),0);
   await card.click();await dup.click();await deck.getByRole("button",{name:"Karta Karta 2",exact:true}).click();
   await page.locator(".gm-header").screenshot({path:"test-results/family-header-"+width+".png"});
   await page.screenshot({path:"test-results/game-mirror-"+width+".png",fullPage:true});
   assert.deepEqual(errors,[]);await page.close();
  }
  for(const [role,width] of [["czlonek",320],["czlonek",393],["czlonek",1440],["zastepca",393]]){
   const page=await browser.newPage({viewport:{width,height:800},serviceWorkers:"block"});
   await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
   await page.goto(base+"/?view=mirror&role="+role);
   const card=page.locator(".gm-ownership").first();await card.waitFor();
   if(role==="czlonek"){
    assert.equal(await card.getAttribute("aria-disabled"),"true");
    assert.equal(await page.locator(".gm-deck-action,.gm-dup").count(),0);
    const deck=page.locator(".gm-deck").first();
    assert.equal(await deck.locator(".gm-owned.gm-gold").count(),1);
    assert.equal(await deck.locator(".gm-owned.gm-diamond").count(),1);
    assert.equal(await deck.locator(".gm-dup-label").textContent(),"✓ DUP");
    assert.equal(await deck.locator(".gm-dup-mark").textContent(),"✓ DUP");
    assert.equal(await deck.locator(".gm-dup-mark").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(19, 117, 74)");
    assert.equal(await deck.locator(".gm-available .gm-card-status").textContent(),"Dostępna");
    await verifyMissing(deck);
    await verifyOwned(deck.locator(".gm-owned.gm-gold"),false);
    await verifyOwned(deck.locator(".gm-owned.gm-diamond"),true);
    const dimensions=await deck.locator(".gm-card").first().evaluate(e=>({height:e.getBoundingClientRect().height,rows:getComputedStyle(e).gridTemplateRows.split(" ").length}));
    assert.equal(dimensions.rows,1,"no empty duplicate row for members");
    assert.ok(dimensions.height<120,width+"px compact member cards");
    await card.dispatchEvent("click");
    assert.equal(await page.getByTestId("writes").textContent(),"0");
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+"px member overflow");
    await page.screenshot({path:"test-results/game-mirror-member-"+width+".png",fullPage:true});
   }
   else{await card.click();assert.equal(await card.getAttribute("aria-pressed"),"true");}
   await page.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
