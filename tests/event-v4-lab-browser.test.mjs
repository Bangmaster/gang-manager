import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir,readdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
test('Standalone EVENT V4 static package: real worker, version guard, no backend',async()=>{
 const root=resolve('build-event-v4-lab'),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json','.txt':'text/plain'};
 const paths=await readdir(root,{recursive:true,withFileTypes:true});
 for(const p of paths.filter(p=>p.isFile())){
  const name=resolve(p.parentPath??p.path,p.name).slice(root.length+1).replaceAll('\\','/');
  assert.ok(/^(?:index\.html|version\.json|static\/(?:js|css)\/[A-Za-z0-9._-]+\.(?:js|css|txt))$/.test(name),name);
 }
 const original=JSON.parse(await readFile(resolve(root,'version.json'),'utf8')).id;
 let remote=original;
 const server=createServer(async(req,res)=>{try{
  const p=new URL(req.url,'http://localhost').pathname;
  if(p==='/version.json'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify({id:remote}));}
  const f=resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+'/'))throw Error('path');
  const bytes=await readFile(f);res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(bytes);
 }catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{
  browser=await chromium.launch();
  const base='http://127.0.0.1:'+server.address().port;
  await mkdir('test-results',{recursive:true});
  for(const width of [320,360,393,430]){
   const context=await browser.newContext({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'});
   const errors=[],external=[];
   await context.route('**/*',route=>{if(route.request().url().startsWith(base+'/'))return route.continue();external.push(route.request().url());return route.abort()});
   const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
   await page.goto(base);
   await page.getByRole('heading',{name:'🃏 FAMILY EVENT V4'}).waitFor();
   await page.getByRole('button',{name:'Generuj podgląd'}).click();await page.getByText('Podgląd gotowy',{exact:true}).waitFor();
   assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),1);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflow');
   await page.screenshot({path:'test-results/event-v4-lab-'+width+'.png',fullPage:true});
   await page.getByLabel('Ostatnia wymiana eventu').check();assert.equal(await page.getByTestId('ev4-result').count(),0);
   await page.getByRole('button',{name:'Generuj podgląd'}).click();await page.getByText('Podgląd gotowy',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Zmień epokę (fixture)'}).click();assert.equal(await page.getByTestId('ev4-result').count(),0);
   assert.equal(await page.getByRole('button',{name:/Opublikuj/}).count(),0);
   assert.equal(await page.locator('input[type=file]').count(),0);
   assert.equal((await context.request.get(base+'/api/send-notification')).status(),404);
   assert.equal((await context.request.get(base+'/service-worker.js')).status(),404);
   await page.getByRole('button',{name:'Diagnostyka wersji'}).click();
   await page.getByText('Lokalna: '+original,{exact:false}).waitFor();
   await page.getByText('Serwer: '+original,{exact:false}).waitFor();
   if(width===393){
    remote='abcdefab-1234-1234-1234-123456789abc';
    await page.evaluate(()=>window.dispatchEvent(new Event('pageshow')));
    const dialog=page.getByRole('dialog',{name:'Dostępna aktualizacja FAMILY'});await dialog.waitFor();
    remote=original;
    await Promise.all([page.waitForNavigation(),dialog.getByRole('button',{name:'Aktualizuj aplikację'}).click()]);
    await page.getByRole('button',{name:'Generuj podgląd'}).waitFor();
    assert.equal(await dialog.count(),0);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
   console.log('EVENT V4 static lab PASS: '+width+'px');
   await context.close();
  }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
