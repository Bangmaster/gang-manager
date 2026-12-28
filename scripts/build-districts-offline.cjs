// Bundle the real screens with a synthetic shell; Firebase and OCR modules are replaced by stubs.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const root=path.resolve(__dirname,".."),out=path.join(root,"build-districts-offline");
if(fs.existsSync(out))throw Error("Remove existing offline output explicitly before rebuilding.");
const reactScripts=path.dirname(require.resolve("react-scripts/package.json"));
const dep=name=>require.resolve(name,{paths:[root,reactScripts]});
const webpack=require(dep("webpack")),stub=path.join(root,"tests/stub-backend.cjs");
const version=process.env.CANDIDATE_SHA||"";
if(version&&execFileSync("git",["diff","--name-only",version,"--","src","public"],{cwd:root,encoding:"utf8"}).trim())throw Error("Application sources differ from the candidate");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"districts-offline-"));
const sha=s=>createHash("sha256").update(s).digest("base64");
const css='body{margin:0}.tester-bar{position:relative;z-index:200;display:flex;gap:6px;align-items:center;padding:4px 8px;background:#000;color:#bbb;font:12px Arial}.tester-bar button,.tester-bar select{min-height:44px;background:#222!important;color:#fff!important;border:1px solid #666;border-radius:6px;padding:0 10px}.tester-bar button{flex:1}.tester-note{margin:0;padding:8px 14px;background:#000c;font-size:13px}';
const config={mode:"production",context:root,target:"web",devtool:false,entry:"./tests/districts-offline.jsx",output:{path:tmp,filename:"app.js",publicPath:""},resolve:{extensions:[".js",".jsx",".mjs",".json"]},
 module:{rules:[{test:/\.jsx?$/,include:[path.join(root,"src"),path.join(root,"tests")],use:{loader:dep("babel-loader"),options:{babelrc:false,configFile:false,presets:[[dep("@babel/preset-react"),{runtime:"automatic"}]]}}},{test:/\.css$/,use:path.join(root,"tests/inline-css-loader.cjs")}]},
 optimization:{minimize:true,splitChunks:false,runtimeChunk:false},
 plugins:[new webpack.NormalModuleReplacementPlugin(/(^firebase\/|\/firebase$|\/gemini$)/,stub),new webpack.optimize.LimitChunkCountPlugin({maxChunks:1}),new webpack.DefinePlugin({"process.env":"({})",__CANDIDATE_SHA__:JSON.stringify(version||"robocza")})],performance:{hints:false}};
const compiler=webpack(config);
compiler.run((err,stats)=>compiler.close(closeErr=>{
 try{
  if(err||closeErr)throw err||closeErr;
  if(stats.hasErrors())throw Error(stats.toString({all:false,errors:true}));
  const art="data:image/webp;base64,"+fs.readFileSync(path.join(root,"public/static/game-mirror/header-family-friend.webp")).toString("base64");
  const js=fs.readFileSync(path.join(tmp,"app.js"),"utf8").replace(/<\/script/gi,"<\\/script").split("/static/game-mirror/header-family-friend.webp").join(art);
  if(/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com|gang-wymiana/.test(js))throw Error("Backend marker in offline bundle");
  const csp="default-src 'none'; script-src 'sha256-"+sha(js)+"'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  const html='<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FAMILY — tester motywów</title><style>'+css+'</style></head><body><noscript>Włącz JavaScript.</noscript><div id="root"></div><script>'+js+'</script></body></html>';
  fs.mkdirSync(out);fs.writeFileSync(path.join(out,"FAMILY-MOTYWY-TESTER.html"),html,{flag:"wx"});
  console.log("Districts tester "+version+" / sha256 "+createHash("sha256").update(html).digest("hex")+" / "+Buffer.byteLength(html)+" bytes");
 }catch(e){console.error(e);process.exitCode=1}
 finally{fs.rmSync(tmp,{recursive:true,force:true});}
}));
