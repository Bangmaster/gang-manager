import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
test('isolated V4 browser: real V1 and V4, local JSON, mobile viewport',async()=>{
 const root=resolve('build');const server=createServer(async(req,res)=>{
  try{const p=resolve(root,'.'+new URL(req.url,'http://localhost').pathname.replace(/^\/$/,'/index.html'));if(!p.startsWith(root+'/'))throw Error('path');
   const type={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.json':'application/json','.css':'text/css'}[extname(p)]||'application/octet-stream';const bytes=await readFile(p);res.writeHead(200,{'Content-Type':type});res.end(bytes);
  }catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;let browser;
 try{browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});const page=await context.newPage();const external=[],errors=[];await context.route('**/*',r=>{if(!r.request().url().startsWith(url+'/')){external.push(r.request().url());return r.abort();}return r.continue();});page.on('pageerror',e=>errors.push(e.message));
 await page.goto(url);await page.getByText('FAMILY · V4 PREVIEW',{exact:true}).waitFor();const talie=Array.from({length:15},(_,i)=>({id:'t'+i,numer:i+1,nazwa:'T'+(i+1),nagroda_amunicja:500,karty:Array.from({length:9},(_,j)=>({nazwa:'C'+(j+1),typ:j===8?'diamentowa':'złota'}))}));const czlonkowie=[{id:'a',nazwa:'A',krag:1},{id:'b',nazwa:'B',krag:1}];const posiadane={'a_t0_C1':true,'a_t0_C9':true},duplikaty={...posiadane};const file={wersja:'2.0',main:{talie,czlonkowie,posiadane,duplikaty}};await page.locator('input[type=file]').setInputFiles({name:'synthetic.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
 for(const type of ['⭐ Złote','💎 Diamentowe']){await page.getByRole('button',{name:type,exact:true}).click();await page.getByRole('button',{name:'Porównaj V1 i V4'}).click();await page.getByText('Obliczenia zakończone',{exact:true}).waitFor({timeout:55000});await page.getByRole('button',{name:'Rozpiski',exact:true}).click();assert.equal(await page.getByText('A → B:',{exact:false}).count(),2);await page.getByRole('button',{name:'Gracze',exact:true}).click();assert.equal(await page.getByRole('row').count(),3);await page.getByRole('button',{name:/^V4 •/}).click();await page.getByText('Wybrano V4',{exact:false}).waitFor();assert.equal(await page.getByRole('button',{name:'Opublikuj wybraną rozpiskę'}).count(),0);await page.getByRole('button',{name:'Wyniki',exact:true}).click();assert.equal(await page.locator('.fgm-v4 td').first().evaluate(e=>getComputedStyle(e).whiteSpace),'nowrap');}
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);assert.deepEqual(external.filter(x=>/firestore|firebase|googleapis|\/api\//i.test(x)),[]);await page.getByRole('button',{name:'Wyczyść dane'}).click();assert.equal(await page.getByRole('button',{name:'Porównaj V1 i V4'}).count(),0);
 }finally{await browser?.close();await new Promise(r=>server.close(r));}
});
