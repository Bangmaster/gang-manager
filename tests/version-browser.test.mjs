import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
test("Compiled FAMILY in Chromium without process detects next version and reloads",async()=>{
  const root=resolve("build");
  const original=JSON.parse(await readFile(resolve(root,"version.json"),"utf8")).id;
  const next="abcdefab-1234-1234-1234-123456789abc";
  let remote=original,requests=0;
  const mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json"};
  const server=createServer(async(req,res)=>{
    const path=new URL(req.url,"http://localhost").pathname;
    if(path==="/version.json"){requests++;res.writeHead(200,{"Content-Type":"application/json","Cache-Control":"no-store"});return res.end(JSON.stringify({id:remote}));}
    try{const file=resolve(root,"."+ (path==="/"?"/index.html":path));if(!file.startsWith(root+"/"))throw Error("path");const bytes=await readFile(file);res.writeHead(200,{"Content-Type":mime[extname(file)]||"application/octet-stream"});res.end(bytes);}
    catch{res.writeHead(404);res.end();}
  });
  await new Promise(r=>server.listen(0,"127.0.0.1",r));
  let browser;
  try{
    browser=await chromium.launch({headless:true});
    const page=await browser.newPage({serviceWorkers:"block"});
    const base="http://127.0.0.1:"+server.address().port;
    // Never let this test contact production Firebase or any external service.
    await page.route("**/*",route=>route.request().url().startsWith(base+"/")?route.continue():route.abort());
    await page.goto(base);
    assert.equal(await page.evaluate(()=>typeof window.process),"undefined");
    await page.getByRole("button",{name:"Diagnostyka wersji"}).click();
    await page.getByText("Lokalna: "+original,{exact:false}).waitFor();
    await page.getByText("Serwer: "+original,{exact:false}).waitFor();
    assert.ok(requests>0);
    assert.equal(await page.getByRole("dialog",{name:"Dostępna aktualizacja FAMILY"}).count(),0);
    remote=next;
    await page.evaluate(()=>window.dispatchEvent(new Event("pageshow")));
    const dialog=page.getByRole("dialog",{name:"Dostępna aktualizacja FAMILY"});
    await dialog.waitFor();
    assert.equal(await dialog.getByRole("button",{name:"Aktualizuj aplikację"}).isEnabled(),true);
    remote=original;
    await Promise.all([page.waitForNavigation(),dialog.getByRole("button",{name:"Aktualizuj aplikację"}).click()]);
    await page.getByRole("button",{name:"Diagnostyka wersji"}).waitFor();
    assert.equal(await dialog.count(),0);
  }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
