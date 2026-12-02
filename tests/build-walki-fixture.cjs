// CI-only fixture: compile the real WalkiView, never ship this entry point.
const {readFileSync,writeFileSync,copyFileSync}=require("node:fs");
const {spawnSync}=require("node:child_process");
const original=readFileSync("src/index.js");
try{
 copyFileSync("tests/walki-fixture.jsx","src/index.js");
 const r=spawnSync(process.execPath,[require.resolve("react-scripts/bin/react-scripts.js"),"build"],{stdio:"inherit",env:{...process.env,CI:"false"}});
 if(r.error)throw r.error;
 if(r.status!==0)throw Error("Fixture compilation failed: "+r.status);
}finally{writeFileSync("src/index.js",original);}
