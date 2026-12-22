// Bundle the real CalendarView and pure calendar logic using an isolated fixture.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const root=path.resolve(__dirname,".."),out=path.join(root,"build-smart-calendar-offline");
if(fs.existsSync(out))throw Error("Remove existing offline output explicitly before rebuilding.");
const reactScripts=path.dirname(require.resolve("react-scripts/package.json"));
const dep=name=>require.resolve(name,{paths:[root,reactScripts]});
const webpack=require(dep("webpack"));
const version=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
if(!/^[a-f0-9]{40}$/.test(version))throw Error("Missing HEAD SHA");
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"smart-calendar-offline-"));
const sha=s=>createHash("sha256").update(s).digest("base64");
const candidate="2c7150c963381cc1275794680d7438a6f98d1310";
execFileSync("git",["merge-base","--is-ancestor",candidate,"HEAD"],{cwd:root});
execFileSync("git",["diff","--quiet",candidate,"HEAD","--","src"],{cwd:root});
const css='body{margin:0;background:#101113;color:#f5f2e9;font:15px/1.45 system-ui,sans-serif}.demo-shell{--accent:#e5b95e;--bg:#101113;--card:#181a1d;--card-solid:#202126;--text:#f5f2e9;--muted:#a8a6a0;--border:#504632;box-sizing:border-box;max-width:480px;margin:auto;padding:12px}.demo-header{color:#e5b95e;display:grid;gap:4px;margin-bottom:12px}.demo-controls{border:1px solid #504632;border-radius:10px;padding:10px;margin-bottom:12px}.demo-controls label{display:grid;gap:5px;font-size:12px;color:#a8a6a0}.demo-controls select,.demo-controls button{background:#242018;color:#e5c27c;border:1px solid #695332;border-radius:8px;padding:9px;font:inherit;min-width:0}.demo-buttons{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:8px}.demo-buttons button{font-size:12px;min-height:42px}.demo-buttons [aria-pressed=true]{border-color:#f68a8a;color:#f68a8a}.demo-footer{font-size:11px;color:#a8a6a0;margin-top:14px;overflow-wrap:anywhere}\n'+fs.readFileSync(path.join(root,"src/calendarEvents.css"),"utf8");
const config={mode:"production",context:root,target:"web",devtool:false,entry:"./tests/smart-calendar-offline.jsx",output:{path:tmp,filename:"app.js",publicPath:""},resolve:{extensions:[".js",".jsx",".mjs",".json"]},module:{rules:[{test:/\.jsx?$/,include:[path.join(root,"src"),path.join(root,"tests")],use:{loader:dep("babel-loader"),options:{babelrc:false,configFile:false,presets:[dep("@babel/preset-react")]}}},{test:/\.css$/,type:"asset/source"}]},optimization:{minimize:false,splitChunks:false,runtimeChunk:false},plugins:[new webpack.DefinePlugin({__SMART_CALENDAR_TESTER_SHA__:JSON.stringify(version),__SMART_CALENDAR_CANDIDATE_SHA__:JSON.stringify(candidate)})],performance:{hints:false}};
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
  const html='<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FAMILY — SMART CALENDAR tester</title><style>'+css+'</style></head><body><noscript>Włącz JavaScript.</noscript><div id="root"></div><script>'+js+'</script></body></html>';
  fs.mkdirSync(out);fs.writeFileSync(path.join(out,"FAMILY-SMART-CALENDAR-TESTER.html"),html,{flag:"wx"});
  console.log("SMART CALENDAR offline tester SHA "+version+" / sha256 "+createHash("sha256").update(html).digest("hex")+" / "+Buffer.byteLength(html)+" bytes");
 }catch(e){console.error(e);process.exitCode=1}
 finally{fs.rmSync(tmp,{recursive:true,force:true});}
}));
