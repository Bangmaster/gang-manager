import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
test('EVENT V4 isolated mobile worker, final switch and stale epoch',async()=>{
 const root=resolve('build'),mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.json':'application/json'};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname,f=resolve(root,'.'+(p==='/'?'/index.html':p));if(!f.startsWith(root+'/'))throw Error('path');res.writeHead(200,{'Content-Type':mime[extname(f)]||'application/octet-stream'});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
 try{browser=await chromium.launch();const base='http://127.0.0.1:'+server.address().port;await mkdir('test-results',{recursive:true});
 for(const width of [320,360,393,430]){
  const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:'block'}),errors=[],external=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{if(route.request().url().startsWith(base+'/'))return route.continue();external.push(route.request().url());return route.abort()});
  await page.goto(base+'/?view=eventv4');
  await page.getByRole('button',{name:'Generuj podgląd'}).click();await page.getByText('Podgląd gotowy',{exact:true}).waitFor();
  assert.equal(await page.getByTestId('ev4-result').count(),1);
  assert.equal(await page.getByText('👑 Wyjątek — pełny krąg',{exact:true}).count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),width+'px overflow');
  await page.screenshot({path:'test-results/event-v4-'+width+'.png',fullPage:true});
  await page.getByLabel('Ostatnia wymiana eventu').check();assert.equal(await page.getByTestId('ev4-result').count(),0);
  await page.getByText('FINAŁ — bez premii za przygotowanie talii.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Generuj podgląd'}).click();await page.getByText('Podgląd gotowy',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Zmień epokę (fixture)'}).click();assert.equal(await page.getByTestId('ev4-result').count(),0);
  assert.equal(await page.getByRole('button',{name:/Opublikuj/}).count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);await page.close();
 }
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r))}
});
