import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir} from "node:fs/promises";
import {resolve,extname} from "node:path";
import {chromium} from "playwright";
import {initializeApp,deleteApp} from "firebase/app";
import {getFirestore,connectFirestoreEmulator,doc,setDoc,getDocFromServer,terminate} from "firebase/firestore";
if(process.env.FIRESTORE_EMULATOR_HOST!=="127.0.0.1:8080")throw Error("Local emulator required.");
const project="demo-family-scanner",firebase=initializeApp({projectId:project,apiKey:"fake-key",appId:"1:123:web:test"},"identities-app-test"),db=getFirestore(firebase);
connectFirestoreEmulator(db,"127.0.0.1",8080);
const main=doc(db,"gang","main"),read=async()=> (await getDocFromServer(main)).data();
const members=[{id:101,nazwa:"Fixture A"},{id:102,nazwa:"Fixture B"}];
const battle={id:"app-history",nazwa:"Fixture history",data:"2026-12-01T10:00:00Z",wygrana:true,wazna:false,gracze:[{nazwa:"Fixture A",obrazenia:100,tarcze:0,poziom:100,bylNaWalce:null},{nazwa:"Fixture B",obrazenia:10,tarcze:0,poziom:50,bylNaWalce:null}]};
const seed={czlonkowie:members,talie:[{id:"t",numer:1,nazwa:"Test deck",karty:[{nazwa:"Card"}]}],posiadane:{},duplikaty:{},walki:[battle],eventImportRestoreRevision:"restored_fixture",fixturePadding:"x".repeat(760*1024)};
const panel=p=>p.getByRole("region",{name:"FAMILY IDENTITIES — zarządzanie"});
const fixtureFile={name:"fixture.png",mimeType:"image/png",buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAGUlEQVR4nGP8//8/AymAiSTVoxpGNQwpDQBVbQMdPVIhQwAAAABJRU5ErkJggg==","base64")};
const tab=(p,name)=>p.getByRole("button",{name,exact:true}).first();
async function until(fn){for(let i=0;i<80;i++){if(await fn())return;await new Promise(r=>setTimeout(r,150));}throw Error("Brak potwierdzonego odczytu po zapisie.");}
async function localBrowser(run){
 const root=resolve("build"),mime={".html":"text/html",".js":"application/javascript",".css":"text/css",".json":"application/json",".webp":"image/webp"};
 const server=createServer(async(req,res)=>{try{const p=new URL(req.url,"http://localhost").pathname,f=resolve(root,"."+(p==="/"?"/index.html":p));if(!f.startsWith(root+"/"))throw Error("path");res.writeHead(200,{"Content-Type":mime[extname(f)]||"application/octet-stream"});res.end(await readFile(f));}catch{if(!res.headersSent)res.writeHead(404);res.end();}});
 await new Promise(r=>server.listen(0,"127.0.0.1",r));let browser;
 try{browser=await chromium.launch();await run(browser,"http://127.0.0.1:"+server.address().port);}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
async function open(browser,base,role){
 const page=await browser.newPage({viewport:{width:393,height:900},deviceScaleFactor:1,serviceWorkers:"block"}),external=[],errors=[];
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",route=>{const u=route.request().url();if(u.startsWith(base+"/")||u.startsWith("http://127.0.0.1:8080/"))return route.continue();external.push(u);return route.abort();});
 // Synthetic remembered session exercises the current App's role contract, not password authentication.
 await page.addInitScript(({role})=>{sessionStorage.setItem("gang_user",JSON.stringify({rola:role,login:role==="czlonek"?"Fixture A":role}));},{role});
 await page.goto(base+"/");await tab(page,"🎯 Walki").waitFor({timeout:30000});return {page,external,errors};
}
test("Real App IDENTITIES: owner writes to emulator, reload and deputy/member see existing art",async()=>{
 try{
  assert.ok(Buffer.byteLength(JSON.stringify(seed))>700*1024);
  await setDoc(main,seed);await mkdir("test-results",{recursive:true});
  await localBrowser(async(browser,base)=>{
   const x=await open(browser,base,"admin"),p=x.page;
   try{
    await tab(p,"👥 Członkowie").click();
    await panel(p).getByLabel("Członek IDENTITIES").selectOption("101");
    await panel(p).getByLabel("Grafika IDENTITIES").selectOption("arczi");
    await panel(p).getByRole("button",{name:"Zapisz grafikę",exact:true}).click();
    await until(async()=> (await read()).czlonkowie[0].familyIdentityV1?.assetKey==="arczi");
    await panel(p).getByText("Przypisano grafiki: 1/2.",{exact:false}).waitFor();
    await p.screenshot({path:"test-results/family-identities-app-owner.png"});
    await p.reload();await tab(p,"👥 Członkowie").click();await panel(p).getByText("Przypisano grafiki: 1/2.",{exact:false}).waitFor();
    const backup={main:{czlonkowie:[members[0],{...members[1],familyIdentityV1:{version:1,approved:true,memberId:"102",assetKey:"bubu",restoreRevision:null}}]}};
    await panel(p).getByLabel("Backup grafik IDENTITIES").setInputFiles({name:"fixture-backup.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(backup))});
    await panel(p).getByRole("button",{name:"Zaznacz wszystkie",exact:true}).click();
    assert.equal((await read()).czlonkowie[1].familyIdentityV1,undefined);
    await p.screenshot({path:"test-results/family-identities-app-restore.png"});
    await panel(p).getByRole("button",{name:"Potwierdź przypisania (1)",exact:true}).click();
    await until(async()=> (await read()).czlonkowie[1].familyIdentityV1?.assetKey==="bubu");
    const n=await read();assert.equal(n.czlonkowie[1].familyIdentityV1.restoreRevision,seed.eventImportRestoreRevision);assert.deepEqual(n.walki,seed.walki);assert.equal(n.fixturePadding,seed.fixturePadding);assert.equal(n.warIdentityV1,undefined);
    await tab(p,"🎯 Walki").click();
    await p.getByRole("button",{name:/Historia \(1\)/}).click();
    await p.getByRole("button",{name:"Pokaż szczegóły walki"}).click();
    await p.getByRole("button",{name:"Zweryfikuj tożsamość historyczną"}).click();
    await p.getByRole("checkbox",{name:"Przypisanie Fixture A",exact:true}).check();
    await p.getByRole("checkbox",{name:"Potwierdzam tożsamość wybranych graczy"}).check();
    await p.getByRole("button",{name:"Zapisz potwierdzenia",exact:true}).click();
    await until(async()=> (await read()).warIdentityV1?.entries?.length===1);
    await p.locator(".war-identity-mvp").waitFor();
    const saved=await read();assert.deepEqual(saved.walki,seed.walki);assert.equal(saved.fixturePadding,seed.fixturePadding);
    await p.getByRole("button",{name:"Oznacz jako ważną walkę",exact:true}).click();
    await until(async()=> (await read()).walki[0].wazna===true);
    await p.getByRole("button",{name:"Odznacz jako ważną",exact:true}).waitFor();
    await p.locator(".war-identity-mvp").waitFor();
    await p.locator(".war-identity-mvp").screenshot({path:"test-results/family-identities-app-mvp.png"});
    assert.equal(await p.locator(".family-battle-ranking-row .war-identity-emblem").count(),0);
    // Keep the existing historical fixture and its verified proof intact for later role checks.
    await p.reload();await tab(p,"🎯 Walki").click();
    p.on("dialog",d=>d.accept());
    const rows=[{miejsce:1,nazwa:"Fixture A",poziom:100,obrazenia:200,tarcze:0},{miejsce:2,nazwa:"Fixture Z",poziom:50,obrazenia:10,tarcze:0}];
    await p.route(base+"/api/gemini",route=>route.fulfill({json:{candidates:[{content:{parts:[{text:JSON.stringify({gracze:rows})}]}}]}}));
    await p.getByPlaceholder(/Nazwa\/data walki/).fill("Fixture auto battle");
    await p.locator('input[type="file"]').first().setInputFiles(fixtureFile);
    // The main analysis button waits for server-confirmed roster readiness.
    await p.getByRole("button",{name:/Analizuj screen/}).click();
    await p.getByTestId("identity-draft-status").waitFor();
    assert.match(await p.getByTestId("identity-draft-status").innerText(),/1\/2/);
    const select=p.getByRole("combobox",{name:"Wybierz gracza dla Fixture Z"});
    await select.selectOption("102");await select.waitFor({state:"detached"});
    assert.match(await p.getByTestId("identity-draft-status").innerText(),/2\/2/);
    await p.getByRole("button",{name:/Zapisz walkę/}).click();
    await until(async()=> (await read()).walki.length===2);
    const auto=await read();assert.equal(auto.warIdentityV1.entries.length,2);
    const added=auto.walki.find(w=>w.nazwa==="Fixture auto battle");assert.equal(added.gracze[1].identityManualMemberId,"102");assert.equal(added.gracze[1].obrazenia,10);
    assert.deepEqual(auto.walki[0],{...seed.walki[0],wazna:true});assert.equal(auto.fixturePadding,seed.fixturePadding);
    await p.screenshot({path:"test-results/family-identities-app-auto.png"});
    assert.deepEqual(x.errors,[]);assert.ok(!x.external.some(u=>/firebase|firestore|googleapis|\/api\//i.test(u)),x.external.join("\n"));
   }finally{await p.close();}
   for(const role of ["zastepca","czlonek"]){
    const y=await open(browser,base,role),p=y.page;
    try{
     if(role==="zastepca"){await tab(p,"👥 Członkowie").click();await p.locator(".family-member-card").first().waitFor();assert.equal(await panel(p).count(),0);}
     else assert.equal(await tab(p,"👥 Członkowie").count(),0);
     await tab(p,"📋 Dane gangu").click();
     await p.locator('.gm-members img[src$="/arczi.webp"]').waitFor();await p.locator('.gm-members img[src$="/bubu.webp"]').waitFor();
     await tab(p,"🎯 Walki").click();
     await p.getByRole("button",{name:/Historia \(2\)/}).click();
     await p.getByRole("button",{name:"Pokaż szczegóły walki"}).first().click();
     await p.locator(".war-identity-mvp").waitFor();
     assert.equal(await p.getByRole("button",{name:"Zweryfikuj tożsamość historyczną"}).count(),0);
     assert.deepEqual(y.errors,[]);assert.ok(!y.external.some(u=>/firebase|firestore|googleapis|\/api\//i.test(u)),y.external.join("\n"));
    }finally{await p.close();}
   }
  });
 }finally{await terminate(db);await deleteApp(firebase);}
});
