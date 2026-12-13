import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
import {assertReplacementLayout} from './replacement-layout-check.mjs';
test('real legacy active UI: all 9 published-type / selector combinations, closure and changed-card save',async()=>{
 const root=resolve('build'),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+'/'))throw Error('path');res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;let browser;
 try{browser=await chromium.launch();const page=await browser.newPage({viewport:{width:360,height:800},isMobile:true,hasTouch:true,serviceWorkers:'block'}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(base+'/')?r.continue():r.abort());
 await page.goto(base+'/?view=replacement');
 for(const width of [320,360,393,430])for(const kind of ['złote','diamentowe','event'])for(const selector of ['złote','diamentowe','event']){
  await page.setViewportSize({width,height:800});
  await page.getByLabel('Typ rozpiski',{exact:true}).selectOption(kind);
  await page.getByRole('button',{name:'Otwórz testową rozpiskę'}).click();
  await page.getByLabel('Górny przełącznik',{exact:true}).selectOption(selector);
  await page.getByRole('button',{name:'🔄 Podmień',exact:true}).click();
  await page.getByText(/ZAMKNIE TALIĘ/).first().waitFor();
  await assertReplacementLayout(page,width);
  await page.getByRole('button',{name:'✓ Wybierz',exact:true}).first().click();
  await page.waitForFunction(()=>document.querySelector('[data-testid="replacement-result"]').textContent==='podmieniono');
  assert.ok(await page.getByText((kind==='event'?'E':'O')+' karta 0',{exact:true}).count()>0);
  await page.getByRole('button',{name:'⏳',exact:true}).click();
  const expected=(kind==='event'?'event:B_E_E karta 0':'ordinary:B_O_O karta 0');
  await page.waitForFunction(v=>document.querySelector('[data-testid="replacement-result"]').textContent===v,expected);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
 assert.deepEqual(errors,[]);
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
});
