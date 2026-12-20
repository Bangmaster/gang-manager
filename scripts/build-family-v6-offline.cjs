// Bundle only real V6 components, not App or Firebase, with synthetic tester shell.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const root=path.resolve(__dirname,".."),out=path.join(root,"build-family-v6-offline");
if(fs.existsSync(out))throw Error("Remove existing offline output explicitly before rebuilding.");
const reactScripts=path.dirname(require.resolve("react-scripts/package.json"));
const dep=name=>require.resolve(name,{paths:[root,reactScripts]});
const webpack=require(dep("webpack"));
const version=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
if(!/^[a-f0-9]{40}$/.test(version))throw Error("Missing HEAD SHA");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"family-v6-offline-"));
const sha=s=>createHash("sha256").update(s).digest("base64");
const css='body{margin:0;background:#101113;color:#f5f2e9;font:15px/1.45 system-ui,sans-serif}.demo-shell{--accent:#e5b95e;--bg:#101113;--card:#181a1d;--text:#f5f2e9;--muted:#a8a6a0;--border:#504632;max-width:480px;margin:auto;padding:16px}.demo-header{color:#e5b95e;display:grid;gap:4px}\n'+fs.readFileSync(path.join(root,"src/familyV6.css"),"utf8");
// Dialog is outside .demo-shell while still in the React tree; use visual fallback variables.
const config={mode:"production",context:root,target:"web",devtool:false,entry:"./tests/family-v6-offline.jsx",output:{path:tmp,filename:"app.js",publicPath:""},resolve:{extensions:[".js",".jsx",".mjs",".json"]},module:{rules:[{test:/\.jsx?$/,include:[path.join(root,"src"),path.join(root,"tests")],use:{loader:dep("babel-loader"),options:{babelrc:false,configFile:false,presets:[dep("@babel/preset-react")]}}},{test:/\.css$/,type:"asset/source"}]},optimization:{minimize:false,splitChunks:false,runtimeChunk:false},plugins:[new webpack.DefinePlugin({__FAMILY_V6_TESTER_SHA__:JSON.stringify(version)})],performance:{hints:false}};
const compiler=webpack(config);
compiler.run((err,stats)=>compiler.close(closeErr=>{
 try{
  if(err||closeErr)throw err||closeErr;
  if(stats.hasErrors()||stats.hasWarnings())throw Error(stats.toString({all:false,errors:true,warnings:true}));
  const assets=fs.readdirSync(tmp);if(assets.length!==1||assets[0]!=="app.js")throw Error("Unexpected offline assets");
  const js=fs.readFileSync(path.join(tmp,"app.js"),"utf8").replace(/<\/script/gi,"<\\/script");
  if(/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com|gang-wymiana|\/api\/send-notification|\/api\/gemini/.test(js))throw Error("Backend marker in offline bundle");
  if(/<\/style/i.test(css))throw Error("Unexpected style closing tag");
  const csp="default-src 'none'; script-src 'sha256-"+sha(js)+"'; style-src 'unsafe-inline'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  const html='<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FAMILY V6 — tester offline</title><style>'+css+'</style></head><body><noscript>Włącz JavaScript.</noscript><div id="root"></div><script>'+js+'</script></body></html>';
  fs.mkdirSync(out);fs.writeFileSync(path.join(out,"FAMILY-V6-OFFLINE-TESTER.html"),html,{flag:"wx"});
  console.log("V6 offline tester SHA "+version+" / sha256 "+createHash("sha256").update(html).digest("hex")+" / "+Buffer.byteLength(html)+" bytes");
 }catch(e){console.error(e);process.exitCode=1}
 finally{fs.rmSync(tmp,{recursive:true,force:true});}
}));
