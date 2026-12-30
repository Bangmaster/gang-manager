import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {warsawDay,shiftDay} from "../src/calendarEvents.mjs";
import {dataPl,etykietaDnia} from "../src/liga.mjs";
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGP8//8/AymAiSTVoxpGNQwpDQBVbQMdPVIhQwAAAABJRU5ErkJggg==","base64");
const file=name=>({name,mimeType:"image/png",buffer:png});
const T=[["✗13♥asian HEROES✗",26,442],["Spa®tans",24,404],["Blood☆Ravens",23,391],["P⭕rnZoo",21,358],["Family ❤️❤️",19,324],["©CosaNostra",17,289],["Trudnee Sprawy",15,254],["Два ствола",15,247],["GoodJob",11,189],["Синяки⚔️UA⚔️",10,179],["Happy☆Trip",8,134],["Ӈ Ƭ",5,82],["ROZTENTEGOWANI",5,72],["TeBo Team",4,89],["Polo",3,48],["koszmarnesprawy",2,33]];
const base={sezon:57,nazwaSezonu:"New Valhalla",dywizja:1,koniec:"3d 14g"};
const rank=(t,a,b)=>({typ:"ranking",...base,gangi:t.map(([nazwa,korony,punkty],i)=>({pozycja:i+1,nazwa,korony,punkty,nasz:i===4})).slice(a,b)});
const bitwy=(dzien,walki)=>({typ:"bitwy",...base,dzien,walki:walki.map(([lewy,prawy,srodek,ucieta])=>({lewy,prawy,srodek,nasza:/Family/.test(lewy+prawy),ucieta:!!ucieta}))});
const JUTRO=[["P⭕rnZoo","✗13♥asian HEROES✗","11:00"],["Polo","koszmarnesprawy","11:00"],["GoodJob","Ӈ Ƭ","11:00"],["Spa®☐tans","©☐CosaNostra","11:00"],["Два ствола","ROZTENTEGOWANI","11:00"],["Happy☆Trip","Blood☆Ravens","11:00"],["Синяки⚔️☐UA⚔️☐","TeBo Team","11:00"],["Trud","Fam",null,true]];
async function harness(run){
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");const b=await readFile(f);res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(b);}catch{res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{await mkdir("test-results",{recursive:true});browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{});await run(browser,"http://127.0.0.1:"+server.address().port);}
 finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
async function open(browser,url,width,query,queue){
 const page=await browser.newPage({viewport:{width,height:800},deviceScaleFactor:1,isMobile:true,hasTouch:true,serviceWorkers:"block"}),errors=[],calls=[];
 page.on("pageerror",e=>errors.push(e.message));page.on("dialog",d=>d.accept());
 await page.route("**/*",r=>r.request().url().startsWith(url+"/")?r.continue():r.abort());
 await page.route("**/api/gemini",r=>{const b=r.request().postDataJSON();calls.push(b);
  const v=/RANKING ligi/.test(b.prompt)?queue.shift():{gracze:[{miejsce:1,nazwa:"MarTur",poziom:3090,obrazenia:5000000,tarcze:1}]};
  return v===500?r.fulfill({status:500,json:{}}):r.fulfill({json:{candidates:[{content:{parts:[{text:"```json\n"+JSON.stringify(v)+"\n```"}]}}]}});});
 await page.goto(url+"/?view=liga"+query);
 const fits=async w=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1),w+" overflows at "+width);
 return {page,errors,calls,fits,doc:async()=>JSON.parse(await page.getByTestId("liga-doc").textContent())};
}
test("LIGA import, table, opponent card, gangus, battle form and COMMAND shortcut on 320, 360, 393 and 430px",()=>harness(async(browser,url)=>{
 for(const width of [320,360,393,430]){
  const dzis=warsawDay(),poj=shiftDay(dzis,2);
  const {page,errors,fits,doc}=await open(browser,url,width,"",[rank(T,0,9),rank(T,7,16),bitwy("Jutro",JUTRO),bitwy("Wczoraj",[["GoodJob","Family ❤️☐❤️☐","2 - 15"]]),bitwy(poj.slice(8)+"."+poj.slice(5,7)+"."+poj.slice(0,4),[["P⭕rnZoo","Family ❤️☐❤️☐","09:00"]])]);
  await page.getByRole("button",{name:"⚔️ Liga"}).click();
  await page.getByText("Nie ma jeszcze tabeli").waitFor();
  await page.getByLabel("Screeny ligi").setInputFiles(["a","b","c","d","e"].map(n=>file(n+".png")));
  const review=page.getByRole("region",{name:"Sprawdź odczyt"});await review.waitFor();
  assert.match(await review.innerText(),/Ranking, 16 gangów/);assert.match(await review.innerText(),/wyliczony z pozostałych par/);
  assert.equal(await review.getByLabel("Do uzupełnienia").count(),0);
  await fits("review");if(width===393)await page.screenshot({path:"test-results/liga-import-393.png",fullPage:true});
  assert.equal(await page.getByTestId("liga-doc").textContent(),"null","nothing is saved before the review");
  await review.getByRole("button",{name:"Zapisz"}).click();await page.getByText("Liga zapisana.").waitFor();
  const d=await doc(),s=d.sezony["57"];
  assert.equal(Object.keys(s.gangi).length,16);assert.equal(Object.keys(s.mecze).length,3);
  const next=page.getByRole("region",{name:"Następna walka"});
  assert.match(await next.innerText(),/Trudnee Sprawy/);assert.match(await next.innerText(),/#7, 15 koron, 254 pkt/);assert.match(await next.innerText(),/Jutro, 11:00/);assert.match(await next.innerText(),/wygrana, /);
  assert.equal(await page.locator(".liga-tabela tbody tr").count(),16);assert.match(await page.locator(".liga-stopka").innerText(),/Do #4: 2 korony\. Nad #6: 2 korony/);
  const tip=page.getByRole("region",{name:"Gangus radzi"}),first=await tip.locator("p").innerText();
  await tip.getByRole("button",{name:"Gadaj dalej"}).click();assert.notEqual(await tip.locator("p").innerText(),first);
  // The short name typed long ago is joined once.
  const names=page.getByRole("region",{name:"Nazwy gangów"});assert.match(await names.innerText(),/13 \(walka 19\)/);
  await names.getByRole("button",{name:/^To ✗13/}).click();await names.getByRole("button",{name:/Połączone nazwy/}).waitFor();
  assert.equal(await names.locator(".liga-pytanie").count(),0);
  await names.getByRole("button",{name:/Zmień nazwy gangów \(16\)/}).click();await names.getByRole("button",{name:"Zmień nazwę P⭕rnZoo"}).click();
  await names.getByLabel("Nowa nazwa").fill("Polo");await names.getByRole("button",{name:"Zapisz nazwę"}).click();await names.getByText(/inny gang/).waitFor();
  await names.getByLabel("Nowa nazwa").fill("Zoo");assert.equal(await names.getByRole("alert").count(),0);await fits("rename");if(width===393)await names.screenshot({path:"test-results/liga-nazwy-393.png"});
  await names.getByRole("button",{name:"Zapisz nazwę"}).click();await names.getByRole("button",{name:"Zmień nazwę Zoo"}).waitFor();
  assert.match(await page.locator(".liga-tabela").innerText(),/Zoo/);await names.getByRole("button",{name:"Zwiń nazwy gangów"}).click();
  for(const b of await page.locator(".liga button:visible").all())assert.ok((await b.boundingBox()).height>=36);
  const pod=page.getByRole("region",{name:"Podsumowanie sezonu"}),tresc=await pod.innerText();
  assert.match(tresc,/Sezon 57 na razie/);assert.match(tresc,/19 W, 7 P/);assert.match(tresc,/324 z 442 \(73%\)/);assert.match(tresc,/15:2 z GoodJob/);assert.match(tresc,/Znane wyniki walk: 1 z 26/);
  await page.evaluate(()=>{Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async t=>{window.__t=t;}}});});
  await pod.getByRole("button",{name:"Kopiuj na czat"}).click();await pod.getByText("Skopiowano.").waitFor();
  assert.match(await page.evaluate(()=>window.__t),/Miejsce: #5 z 16\nBilans: 19 wygranych, 7 porażek\nDzielnice: 324 z 442[\s\S]*\n\nGangus: /);
  if(width===393)await pod.screenshot({path:"test-results/liga-podsumowanie-393.png"});
  await fits("league");if(width===393||width===320)await page.screenshot({path:"test-results/liga-"+width+".png",fullPage:true});
  // Battle form: opponent list, number and free text stay in sync.
  await page.getByRole("button",{name:"📤 Wgraj walkę"}).click();
  await page.getByRole("region",{name:"Następna walka"}).waitFor();await fits("form");
  const text=page.getByPlaceholder(/Nazwa\/data walki/);
  assert.equal(await text.inputValue(),"");
  await page.locator('input[type="file"]').first().setInputFiles(file("w.png"));
  assert.equal(await text.inputValue(),"","yesterday is saved, tomorrow has not started");
  await page.getByLabel("Rywal",{exact:true}).selectOption({label:"#4 Zoo"});assert.equal(await text.inputValue(),"Zoo - Walka 30");
  await page.getByLabel("Numer walki").fill("31");assert.equal(await text.inputValue(),"Zoo - Walka 31");
  await text.fill("Sparing bez ligi");assert.equal(await page.getByLabel("Rywal",{exact:true}).inputValue(),"");
  await fits("form with league");if(width===393)await page.screenshot({path:"test-results/liga-formularz-393.png",fullPage:true});
  await page.getByRole("button",{name:/Odrzuć niezapisany szkic/}).click();
  // COMMAND shortcut leads back to the league.
  await page.getByRole("button",{name:"Przełącz COMMAND"}).click();
  const card=page.getByRole("region",{name:"Następna walka"});assert.match(await card.innerText(),/Trudnee Sprawy/);await fits("command");
  if(width===393)await card.screenshot({path:"test-results/liga-command-393.png"});
  await card.getByRole("button",{name:/Otwórz Ligę/}).click();await page.getByRole("region",{name:"Tabela ligi"}).waitFor();
  assert.deepEqual(errors,[]);await page.close();
 }
}));
test("LIGA today's played battle fills the form and saving it needs no league",()=>harness(async(browser,url)=>{
 const {page,errors,fits}=await open(browser,url,360,"",[rank(T,0,16),bitwy("Dzisiaj",[["Trudnee Sprawy","Family ❤️❤️","5 - 12"]])]);
 await page.getByRole("button",{name:"⚔️ Liga"}).click();await page.getByLabel("Screeny ligi").setInputFiles([file("a.png"),file("b.png")]);
 await page.getByRole("button",{name:"Zapisz",exact:true}).click();await page.getByText("Liga zapisana.").waitFor();
 await page.getByRole("button",{name:"📤 Wgraj walkę"}).click();
 assert.match(await page.locator(".liga-formularz").innerText(),/Do dodania: Trudnee Sprawy, walka 30/);
 await page.locator('input[type="file"]').first().setInputFiles(file("w.png"));
 assert.equal(await page.getByPlaceholder(/Nazwa\/data walki/).inputValue(),"Trudnee Sprawy - Walka 30");
 await page.getByRole("button",{name:/Analizuj screen/}).click();await page.getByText(/📊 Ranking — 1/).waitFor();
 await page.getByRole("button",{name:/Zapisz walkę/}).click();
 await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="liga-walki"]').textContent).length===4);
 assert.deepEqual(JSON.parse(await page.getByTestId("liga-walki").textContent()).at(-1),["Trudnee Sprawy - Walka 30",true]);
 assert.equal(await page.locator(".liga-formularz small").count(),0,"nothing more to add");
 // Tournament battle on the same day: own name, no league result, no later question.
 const nazwa=page.getByPlaceholder(/Nazwa\/data walki/),rywal=page.getByLabel("Rywal",{exact:true}),tur=page.getByLabel("Walka turniejowa");
 const zapisz=async ile=>{await page.getByRole("button",{name:/Analizuj screen/}).click();await page.getByText(/📊 Ranking — 1/).waitFor();await page.getByRole("button",{name:/Zapisz walkę/}).click();
  await page.waitForFunction(n=>JSON.parse(document.querySelector('[data-testid="liga-walki"]').textContent).length===n,ile);};
 await tur.check();await page.locator('input[type="file"]').first().setInputFiles(file("t.png"));
 assert.equal(await nazwa.inputValue(),"");
 // Typing passes through a league name ("Polo") and must stay a free text.
 await page.getByLabel("Nazwa gangu z turnieju").pressSequentially("Polo Obcy ");assert.equal(await nazwa.inputValue(),"Polo Obcy - Walka 31");
 await fits("tournament");await page.screenshot({path:"test-results/liga-turniej-360.png"});await zapisz(5);
 await page.waitForFunction(()=>/turniejWalki":\["/.test(document.querySelector('[data-testid="liga-doc"]').textContent));
 assert.equal(await tur.isChecked(),false,"the next battle starts as a league one");
 // The same league gang comes up in a tournament.
 await tur.check();await rywal.selectOption({label:"#7 Trudnee Sprawy"});assert.equal(await nazwa.inputValue(),"Trudnee Sprawy - Walka 32");assert.equal(await tur.isChecked(),true);
 await page.screenshot({path:"test-results/liga-turniej-liga-360.png"});
 await page.locator('input[type="file"]').first().setInputFiles(file("u.png"));await zapisz(6);
 await page.waitForFunction(()=>{const d=JSON.parse(document.querySelector('[data-testid="liga-doc"]').textContent);return d.sezony["57"].turniejWalki.length===2;});
 await page.getByRole("button",{name:/Historia \(6\)/}).click();const badge=page.getByText("Turniej",{exact:true});assert.equal(await badge.count(),2);await fits("history");
 await page.screenshot({path:"test-results/liga-historia-360.png",fullPage:true});
 const kosz=await page.getByRole("button",{name:"Usuń walkę"}).first().boundingBox();assert.ok(kosz.width<130,"the delete button never grows to a full row");
 const znak=page.getByRole("button",{name:"🏆 Turniej"});assert.equal(await znak.count(),6);await page.locator('button[aria-pressed="true"]',{hasText:"Turniej"}).first().click();
 await page.waitForFunction(()=>JSON.parse(document.querySelector('[data-testid="liga-doc"]').textContent).sezony["57"].turniejWalki.length===1);assert.equal(await badge.count(),1);
 await page.getByRole("button",{name:"⚔️ Liga"}).click();const nazwy=page.getByRole("region",{name:"Nazwy gangów"});assert.ok(await nazwy.count());
 assert.deepEqual(errors,[]);await page.close();
}));
test("LIGA earlier season stays readable after the next one starts",()=>harness(async(browser,url)=>{
 const nowy={...rank(T.map(([n],i)=>[n,i<8?1:0,i<8?10:7]),0,16),sezon:58};
 const {page,errors,fits}=await open(browser,url,320,"",[rank(T,0,16),nowy]);
 await page.getByRole("button",{name:"⚔️ Liga"}).click();
 for(const n of ["a","b"]){await page.getByLabel("Screeny ligi").setInputFiles(file(n+".png"));await page.getByRole("region",{name:"Sprawdź odczyt"}).getByRole("button",{name:/apisz/}).click();await page.getByText("Liga zapisana.").waitFor();}
 const pod=page.getByRole("region",{name:"Podsumowanie sezonu"});assert.match(await pod.innerText(),/Sezon 58 na razie/);
 await pod.getByLabel("Sezon podsumowania").selectOption("57");assert.match(await pod.innerText(),/Koniec sezonu 57/);assert.match(await pod.innerText(),/Nie znam wyników pojedynczych walk/);assert.match(await pod.innerText(),/19 W, 7 P/);
 await pod.getByRole("button",{name:"Pokaż tabelę sezonu 57"}).click();assert.equal(await pod.locator(".liga-archiwum li").count(),16);await fits("archive");
 await pod.screenshot({path:"test-results/liga-archiwum-320.png"});
 assert.deepEqual(errors,[]);await page.close();
}));
test("LIGA renamed gang, unreadable value, failed save, unreadable screen and member view",()=>harness(async(browser,url)=>{
 const t=T.map(r=>[...r]);t[14]=["Bez Litości",3,50];t[1]=["Spa®tans",null,404];
 const {page,errors,fits,doc}=await open(browser,url,320,"",[rank(T,0,16),{typ:"inny"},rank(t,0,16),500,500,500]);
 await page.getByRole("button",{name:"⚔️ Liga"}).click();const input=page.getByLabel("Screeny ligi");
 await input.setInputFiles(file("a.png"));await page.getByRole("button",{name:"Zapisz",exact:true}).click();await page.getByText("Liga zapisana.").waitFor();
 await input.setInputFiles(file("b.png"));await page.getByText(/nie pokazuje RANKINGU ani BITEW/).waitFor();
 await input.setInputFiles(file("c.png"));const review=page.getByRole("region",{name:"Sprawdź odczyt"});await review.waitFor();
 const save=review.getByRole("button",{name:/apisz/});assert.equal(await save.isDisabled(),true);
 assert.match(await review.getByLabel("Do uzupełnienia").innerText(),/#2 Spa®tans/);
 assert.match(await review.innerText(),/Nowa nazwa\. Czy to dawne Polo\?/);await fits("questions");
 await review.locator(".liga-pytanie").scrollIntoViewIfNeeded();await page.screenshot({path:"test-results/liga-zmiana-nazwy-320.png"});
 await review.getByRole("button",{name:"Tak, to ten gang"}).click();
 await review.getByRole("button",{name:"Popraw Spa®tans"}).click();await fits("editing");await review.getByLabel("Korony").fill("24");
 assert.equal(await save.isDisabled(),false);await save.click();await page.getByText("Liga zapisana.").waitFor();
 const s=(await doc()).sezony["57"],polo=Object.values(s.gangi).find(g=>g.nazwa==="Bez Litości");assert.deepEqual(polo.dawne,["Polo"]);assert.equal(Object.keys(s.gangi).length,16);
 assert.match(await page.locator(".liga-tabela").innerText(),/dawniej Polo/);
 await input.setInputFiles(file("d.png"));await page.getByText(/błąd odczytu 500/).waitFor({timeout:15000});
 assert.deepEqual(errors,[]);await page.close();
 const zly=await open(browser,url,360,"&fail=1",[rank(T,0,16)]);await zly.page.getByRole("button",{name:"⚔️ Liga"}).click();
 await zly.page.getByLabel("Screeny ligi").setInputFiles(file("a.png"));await zly.page.getByRole("button",{name:"Zapisz",exact:true}).click();
 await zly.page.getByText(/Nie zapisano\. Symulowana awaria/).waitFor();assert.equal(await zly.page.getByRole("region",{name:"Sprawdź odczyt"}).count(),1,"the review stays after a failure");await zly.page.close();
 const m=await open(browser,url,360,"&role=member",[]);await m.page.getByRole("button",{name:"⚔️ Liga"}).click();
 await m.page.getByText(/Zastępca lub admin musi wgrać/).waitFor();assert.equal(await m.page.getByRole("button",{name:"Wgraj screeny"}).count(),0);assert.equal(await m.page.locator(".liga input").count(),0);
 assert.deepEqual(m.errors,[]);await m.page.close();
}));
