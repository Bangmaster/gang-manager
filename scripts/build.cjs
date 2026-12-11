if(process.env.VERCEL_ENV!=="preview"||process.env.VERCEL_GIT_COMMIT_REF!=="preview/gangi-3-1-isolated"){throw Error("Isolated preview only: never deploy to production");}
// Each deployment publishes the same unique ID in its bundle and version.json.
const {randomUUID}=require("node:crypto");
const {writeFileSync,readFileSync,readdirSync}=require("node:fs");
const {spawnSync}=require("node:child_process");
const id=randomUUID();
writeFileSync("public/version.json",JSON.stringify({id})+"\n");
const isolatedFile=process.env.VERCEL_ENV==="preview"?({"feature/player-profile-1-0":"src/PlayerProfileIsolatedPreview.js","feature/gangi-3-0-hybrid-matching":"src/GangiHybridPreview.js","feature/trade-v4-preview":"src/TradeV4IsolatedPreview.js","feature/trade-v4-1-2":"src/TradeV4IsolatedPreview.js","feature/unlimited-circles":"src/TradeV4IsolatedPreview.js","feature/time-machine-export":"src/TimeMachineIsolatedPreview.js"})[process.env.VERCEL_GIT_COMMIT_REF]:null;
const isolated=!!isolatedFile;
const original=isolated?readFileSync("src/index.js"):null;
let r;
try{
 if(isolated)writeFileSync("src/index.js",readFileSync(isolatedFile));
 r=spawnSync(process.execPath,[require.resolve("react-scripts/bin/react-scripts.js"),"build"],{stdio:"inherit",env:{...process.env,REACT_APP_BUILD_ID:id}});
}finally{if(original)writeFileSync("src/index.js",original);}
if(r.error) throw r.error;
if(r.status!==0)process.exit(1);
const published=JSON.parse(readFileSync("build/version.json","utf8")).id;
const js=readdirSync("build/static/js").filter(n=>/^main\..*\.js$/.test(n));
if(published!==id||js.length!==1||!readFileSync("build/static/js/"+js[0],"utf8").includes(id)){
  throw Error("Build version ID missing or inconsistent in emitted assets");
}
console.log("Verified build version ID: "+id);
