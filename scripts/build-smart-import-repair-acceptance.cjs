// Standalone offline acceptance. Never imports the Firebase module.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{createHash}=require("node:crypto"),{execFileSync}=require("node:child_process");
const root=path.resolve(__dirname,".."),output=path.join(root,"build-smart-import-repair-acceptance"),generated=path.join(root,"src/__acceptanceMainPanel.generated.jsx");
if(fs.existsSync(output)||fs.existsSync(generated))throw Error("Unexpected existing output");
const source=fs.readFileSync(path.join(root,"src/App.js"),"utf8"),start=source.indexOf("export function ImportSkanu("),end=source.indexOf("\nfunction BackupDanych(",start);
if(start<0||end<=start||source.indexOf("export function ImportSkanu(",start+1)>=0)throw Error("Unexpected source boundaries");
const deps='import React,{useState,useRef} from "react";\nimport {validateSmartImport,mainImportManifest,assertMainImportManifest,mainImportRevision} from "./smartImport.mjs";\nimport {eventImportEpoch} from "./smartImportEvent.mjs";\nimport {validCircle} from "./circleRewards.mjs";\nimport SmartImportGuardReport from "./SmartImportGuardReport";\nconst unavailable=()=>{throw Error("Offline lab requires injected callbacks")};\nconst zapiszSmartImport=unavailable,sprawdzSmartImport=unavailable,naprawSmartImport=unavailable;\nconst withProtectedOperation=fn=>fn();\n';
fs.writeFileSync(generated,deps+source.slice(start,end),{flag:"wx"});
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"family-repair-lab-"));
const reactScripts=path.dirname(require.resolve("react-scripts/package.json")),dep=n=>require.resolve(n,{paths:[root,reactScripts]}),webpack=require(dep("webpack"));
const version=execFileSync("git",["rev-parse","--short=12","HEAD"],{cwd:root,encoding:"utf8"}).trim(),hash=s=>createHash("sha256").update(s).digest("base64");
const css='*{box-sizing:border-box}body{margin:0;background:#101014;color:#eee;font:14px system-ui;--text:#eee;--muted:#bbb}main{max-width:760px;margin:auto;padding:12px;overflow-wrap:anywhere}header{border-bottom:1px solid #806537;padding:6px 0 12px}h1{font-size:26px;margin:6px 0;color:#e5bd68}small,footer{color:#c6bda8}footer{margin:18px 0;font-size:11px}.safe{font-weight:bold;color:#6ee7a1;font-size:12px}.lab{background:#1c1a17;border:1px solid #51432a;padding:12px;border-radius:10px;margin:12px 0}.lab label{display:grid;gap:4px;margin:8px 0}.lab button,.lab select{width:100%;min-height:44px;background:#302515;border:1px solid #aa8740;color:#f1cb75;border-radius:8px;padding:8px;margin:4px 0;font:inherit}.lab button:disabled{opacity:.5}.stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;text-align:center}.stats output{display:block;color:#e5bd68;font-weight:700;font-size:22px}button,input,select{max-width:100%}input[type=checkbox]{width:19px;height:19px;flex-shrink:0}';
const compiler=webpack({mode:"production",context:root,target:"web",devtool:false,entry:"./src/SmartImportRepairAcceptance.jsx",output:{path:tmp,filename:"app.js",publicPath:""},resolve:{extensions:[".js",".jsx",".mjs"]},module:{rules:[{test:/\.jsx?$/,include:path.join(root,"src"),use:{loader:dep("babel-loader"),options:{babelrc:false,configFile:false,presets:[dep("@babel/preset-react")]}}}]},optimization:{minimize:false,splitChunks:false,runtimeChunk:false},plugins:[new webpack.DefinePlugin({__ACCEPTANCE_VERSION__:JSON.stringify(version)})],performance:{hints:false}});
compiler.run((err,stats)=>compiler.close(closeErr=>{
 try{
  if(err||closeErr)throw err||closeErr;
  if(stats.hasErrors()||stats.hasWarnings())throw Error(stats.toString({all:false,errors:true,warnings:true}));
  const assets=fs.readdirSync(tmp);if(assets.length!==1||assets[0]!=="app.js")throw Error("Unexpected bundle assets");
  const js=fs.readFileSync(path.join(tmp,"app.js"),"utf8").replace(/<\/script/gi,"<\\/script");
  if(/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com|gang-wymiana|\/api\/send-notification|\/api\/gemini|@firebase\//.test(js))throw Error("Backend marker in bundle");
  const csp="default-src 'none'; script-src 'sha256-"+hash(js)+"'; style-src 'sha256-"+hash(css)+"'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  const html='<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FAMILY GUARD + REPAIR — ACCEPTANCE</title><style>'+css+'</style></head><body><noscript>Włącz JavaScript w lokalnej przeglądarce.</noscript><div id="root"></div><script>'+js+'</script></body></html>';
  fs.mkdirSync(output);fs.writeFileSync(path.join(output,"FAMILY-GUARD-REPAIR-ACCEPTANCE.html"),html,{flag:"wx"});
  console.log("Acceptance HTML "+version+" SHA256 "+createHash("sha256").update(html).digest("hex")+"; "+Buffer.byteLength(html)+" bytes; no external assets.");
 }catch(e){console.error(e);process.exitCode=1}finally{fs.rmSync(tmp,{recursive:true,force:true});fs.unlinkSync(generated);}
}));
