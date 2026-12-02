// Each deployment publishes the same unique ID in its bundle and version.json.
const {randomUUID}=require("node:crypto");
const {writeFileSync}=require("node:fs");
const {spawnSync}=require("node:child_process");
const id=randomUUID();
writeFileSync("public/version.json",JSON.stringify({id})+"\n");
const r=spawnSync(process.execPath,[require.resolve("react-scripts/bin/react-scripts.js"),"build"],{stdio:"inherit",env:{...process.env,REACT_APP_BUILD_ID:id}});
if(r.error) throw r.error;
process.exit(r.status===0?0:1);
