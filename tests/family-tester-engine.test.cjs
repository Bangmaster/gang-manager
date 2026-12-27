"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {execFileSync}=require("node:child_process");
const {preflight,verifyBundle,verifyWorkflow}=require("../scripts/family-tester-engine.cjs");
const manifest=require("../scripts/family-tester-config.cjs");
const realWorkflow=fs.readFileSync(path.resolve(__dirname,"..",manifest.workflow),"utf8");
const branch=manifest.branch;
function sandbox(fn){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),"tester-preflight-test-"));
 const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
 const write=(name,body)=>{const file=path.join(root,name);fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,body);};
 const commit=()=>{git("add","-A");git("commit","-qm","test");return git("rev-parse","HEAD");};
 try{
  git("init","-q");git("config","user.name","Synthetic");git("config","user.email","synthetic@example.invalid");
  write("src/view.js","original");write("package.json","{}");write("vercel.json",JSON.stringify({git:{deploymentEnabled:{}}}));
  const candidate=commit(),workflow=manifest.workflow,changed=[workflow,"vercel.json","tests/demo.js"];
  write(workflow,realWorkflow);write("vercel.json",JSON.stringify({git:{deploymentEnabled:{[branch]:false}}}));write("tests/demo.js","synthetic");commit();
  const config={candidate,branch,workflow,changed};
  fn({root,git,write,commit,config,run:()=>preflight(root,config,"")});
 }finally{fs.rmSync(root,{recursive:true,force:true});}
}
test("preflight allows exact isolated changes and additional tester commit",()=>sandbox(({run,write,commit})=>{run();write("tests/demo.js","correction");commit();run();}));
test("preflight rejects wrong/missing candidate SHA",()=>sandbox(({root,config})=>assert.throws(()=>preflight(root,{...config,candidate:"0".repeat(40)},""),/Candidate missing/)));
test("preflight rejects missing required committed file",()=>sandbox(({root,commit,run})=>{fs.unlinkSync(path.join(root,"tests/demo.js"));commit();assert.throws(run,/Unexpected or missing/);}));
test("preflight rejects modified frozen source",()=>sandbox(({write,commit,run})=>{write("src/view.js","changed");commit();assert.throws(run,/Unexpected or missing/);}));
test("preflight rejects dependency changes",()=>sandbox(({write,commit,run})=>{write("package.json",'{"changed":true}');commit();assert.throws(run,/Unexpected or missing/);}));
test("preflight rejects dirty tracked files",()=>sandbox(({write,run})=>{write("src/view.js","dirty");assert.throws(run,/Tracked worktree/);}));
test("preflight rejects missing Vercel guard",()=>sandbox(({write,commit,run})=>{write("vercel.json",JSON.stringify({git:{deploymentEnabled:{[branch]:true}}}));commit();assert.throws(run,/disable Vercel/);}));
test("workflow requires exact branch and complete history",()=>{verifyWorkflow(realWorkflow,branch);assert.throws(()=>verifyWorkflow(realWorkflow.replace("fetch-depth: 0","fetch-depth: 1"),branch),/fetch-depth/);assert.throws(()=>verifyWorkflow(realWorkflow.replace(branch,"main"),branch),/branch filter/);});
test("bundle guard rejects real backend import, backend marker and missing component",()=>{verifyBundle("console.log(1)","body{}", "./src/FamilyGenerators.jsx",["FamilyGenerators"]);assert.throws(()=>verifyBundle("x","body{}","./src/CalendarView.jsx\n./src/firebase.js",["CalendarView"]),/backend dependency/);assert.throws(()=>verifyBundle("https://firestore.googleapis.com","body{}","./src/CalendarView.jsx",["CalendarView"]),/Backend marker/);assert.throws(()=>verifyBundle("x","body{}","./tests/fake.jsx",["CalendarView"]),/Missing real component/);});
test("workflow requires selected profile build, browser test and artifact",()=>{
 for(const marker of ["node scripts/family-tester-engine.cjs build generators","node --test tests/family-generators-offline.test.mjs","build-family-generators-offline/FAMILY-EXCHANGE-INTELLIGENCE-2.0-SIMPLE-TESTER.html"]){
  assert.throws(()=>verifyWorkflow(realWorkflow.replace(marker,"missing"),branch),/Missing workflow guard/);
 }
});

