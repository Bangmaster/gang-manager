// Bundle the real achievements tab, not App or Firebase, with a synthetic shell.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const root=path.resolve(__dirname,".."),out=path.join(root,"build-family-achievements-offline");
if(fs.existsSync(path.join(out,process.env.OFFLINE_NAME||"FAMILY-REKORDY-TESTER.html")))throw Error("Remove existing offline output explicitly before rebuilding.");
const reactScripts=path.dirname(require.resolve("react-scripts/package.json"));
const dep=name=>require.resolve(name,{paths:[root,reactScripts]});
const webpack=require(dep("webpack"));
// Last commit that touched application code: the candidate itself, not the tester commit.
const version=execFileSync("git",["merge-base","HEAD","bf7cf31e811431c62088f8489be1ffd576cc4842"],{cwd:root,encoding:"utf8"}).trim();
if(execFileSync("git",["diff","--name-only",version,"--","src","public"],{cwd:root,encoding:"utf8"}).trim())throw Error("Application sources differ from the candidate");
if(!/^[a-f0-9]{40}$/.test(version))throw Error("Missing HEAD SHA");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"family-achievements-offline-"));
const sha=s=>createHash("sha256").update(s).digest("base64");
const css='body{margin:0}.tester-bar{padding:8px 14px;border-bottom:1px solid #7a5c33;font-size:12px}.tester-bar summary{min-height:28px;line-height:28px;cursor:pointer}.tester-bar label{display:block;margin:8px 0}.tester-bar select{display:block;width:100%;min-height:44px;margin-top:4px}.tester-back{min-height:44px;background:transparent;border:1px solid #7a5c33;border-radius:10px;color:inherit;padding:0 14px}\n'+["familyAppearance.css","familyV5.css","familyAchievements.css","leadership.css","commandCenter.css","bossAssistant.css"].map(f=>fs.readFileSync(path.join(root,"src",f),"utf8")).join("\n");
const config={mode:"production",context:root,target:"web",devtool:false,entry:process.env.OFFLINE_ENTRY||"./tests/family-achievements-offline.jsx",output:{path:tmp,filename:"app.js",publicPath:""},resolve:{extensions:[".js",".jsx",".mjs",".json"]},module:{rules:[{test:/\.jsx?$/,include:[path.join(root,"src"),path.join(root,"tests")],use:{loader:dep("babel-loader"),options:{babelrc:false,configFile:false,presets:[dep("@babel/preset-react")]}}},{test:/\.css$/,type:"asset/source"},{test:/\.webp$/,type:"asset/inline"}]},optimization:{minimize:false,splitChunks:false,runtimeChunk:false},plugins:[new webpack.DefinePlugin({__CANDIDATE_SHA__:JSON.stringify(version)})],performance:{hints:false}};
const compiler=webpack(config);
compiler.run((err,stats)=>compiler.close(closeErr=>{
 try{
  if(err||closeErr)throw err||closeErr;
  if(stats.hasErrors()||stats.hasWarnings())throw Error(stats.toString({all:false,errors:true,warnings:true}));
  const assets=fs.readdirSync(tmp);if(assets.length!==1||assets[0]!=="app.js")throw Error("Unexpected offline assets");
  const js=fs.readFileSync(path.join(tmp,"app.js"),"utf8").replace(/<\/script/gi,"<\\/script");
  if(/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com|gang-wymiana|\/api\/send-notification|\/api\/gemini/.test(js))throw Error("Backend marker in offline bundle");
  if(/<\/style/i.test(css))throw Error("Unexpected style closing tag");
  const csp="default-src 'none'; script-src 'sha256-"+sha(js)+"'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  const html='<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FAMILY — tester zakładki Osiągnięcia</title><style>'+css+'</style></head><body><noscript>Włącz JavaScript.</noscript><div id="root"></div><script>'+js+'</script></body></html>';
  fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,process.env.OFFLINE_NAME||"FAMILY-REKORDY-TESTER.html"),html,{flag:"wx"});
  console.log("Achievements offline tester, candidate SHA "+version+" / sha256 "+createHash("sha256").update(html).digest("hex")+" / "+Buffer.byteLength(html)+" bytes");
 }catch(e){console.error(e);process.exitCode=1}
 finally{fs.rmSync(tmp,{recursive:true,force:true});}
}));
