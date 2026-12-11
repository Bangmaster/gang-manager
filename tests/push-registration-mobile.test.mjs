import test from "node:test";import assert from "node:assert/strict";import {createServer} from "node:http";import {readFile,mkdir} from "node:fs/promises";import {resolve,extname} from "node:path";import {chromium} from "playwright";
test("PUSH registration panel: explicit consent, durable opt-out, account switching and offline recovery",async()=>{
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();const base="http://127.0.0.1:"+server.address().port;await mkdir("test-results",{recursive:true});
 for(const width of [320,393,430,900]){
  const page=await browser.newPage({viewport:{width,height:800},serviceWorkers:"block"}),external=[],errors=[];
  page.on("pageerror",e=>errors.push(e.message));await page.route("**/*",route=>{if(route.request().url().startsWith(base+"/"))return route.continue();external.push(route.request().url());return route.abort();});
  await page.goto(base+"/?view=push-registration");const panel=page.getByRole("region",{name:"Twoje powiadomienia"});const stats=async()=>JSON.parse(await page.getByTestId("push-fixture-stats").innerText());
  await panel.getByText("Nie aktywowano rejestracji",{exact:false}).waitFor();assert.equal((await stats()).ask,0);
  await panel.getByRole("button",{name:"Włącz powiadomienia"}).click();await panel.getByText("Urządzenie zarejestrowane.",{exact:false}).waitFor();assert.equal((await stats()).ask,1);assert.equal((await stats()).save,1);
  assert.ok(await panel.evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth+1));
  await page.screenshot({path:"test-results/push-registration-"+width+".png",fullPage:true});
  await page.getByRole("button",{name:"Zmień sieć demo"}).click();await panel.getByRole("button",{name:"Wyłącz powiadomienia"}).click();await panel.getByText("Wyłączenie zapisane lokalnie",{exact:false}).waitFor();assert.equal((await stats()).revoke,0);
  await page.getByRole("button",{name:"Zmień sieć demo"}).click();await panel.getByRole("button",{name:"Ponów wyłączenie"}).click();await panel.getByText("Powiadomienia wyłączone w FAMILY.",{exact:true}).waitFor();
  const saved=(await stats()).save;await page.getByRole("button",{name:"Otwórz / zamknij panel demo"}).click();await page.getByRole("button",{name:"Otwórz / zamknij panel demo"}).click();await panel.getByText("Powiadomienia wyłączone w FAMILY.",{exact:true}).waitFor();assert.equal((await stats()).save,saved);
  await panel.getByRole("button",{name:"Włącz powiadomienia"}).click();await panel.getByText("Urządzenie zarejestrowane.",{exact:false}).waitFor();
  await page.getByRole("combobox",{name:"Rola demo"}).selectOption("zastepca");await panel.getByText("Nie aktywowano rejestracji",{exact:false}).waitFor();assert.equal((await stats()).revoke,2);
  assert.deepEqual(errors,[]);assert.ok(!external.some(u=>/firebase|firestore|googleapis/i.test(u)));await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
