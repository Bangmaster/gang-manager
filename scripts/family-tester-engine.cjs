"use strict";
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {createHash}=require("node:crypto");
const {execFileSync}=require("node:child_process");
const manifest=require("./family-tester-config.cjs");
const repo=path.resolve(__dirname,"..");
const hash=s=>createHash("sha256").update(s).digest("base64");
const backend=/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com|gang-wymiana|\/api\/send-notification|\/api\/gemini/;
function git(root,...args){return execFileSync("git",args,{cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();}
function check(condition,message){if(!condition)throw Error(message);}
function verifyWorkflow(yaml,branch){
 check(yaml.includes("branches: ['"+branch+"']"),"Missing exact pilot branch filter");
 for(const line of ["contents: read","persist-credentials: false","fetch-depth: 0","node scripts/family-tester-engine.cjs preflight","node --test tests/family-tester-engine.test.cjs","node scripts/family-tester-engine.cjs build exchange-lab","node --test tests/exchange-lab-offline.test.mjs","if-no-files-found: error"]){
  check(yaml.includes(line),"Missing workflow guard: "+line);
 }
}
function preflight(root=repo,config=manifest,ref=process.env.GITHUB_REF){
 const {candidate,production,branch,changed,workflow}=config;
 check(/^[a-f0-9]{40}$/.test(candidate),"Invalid candidate SHA");
 if(ref)check(ref==="refs/heads/"+branch,"Wrong CI branch");
 const head=git(root,"rev-parse","HEAD");
 if(process.env.GITHUB_SHA && ref)check(head===process.env.GITHUB_SHA,"Wrong CI SHA");
 try{git(root,"cat-file","-e",candidate+"^{commit}");git(root,"merge-base","--is-ancestor",candidate,head);}
 catch{throw Error("Candidate missing or not an ancestor; fetch exact candidate and history");}
 if(production){check(/^[a-f0-9]{40}$/.test(production),"Invalid production SHA");try{git(root,"merge-base","--is-ancestor",production,candidate);}catch{throw Error("Production SHA missing or not an ancestor of candidate");}}
 const actual=git(root,"diff","--name-only","--no-renames",candidate,head).split("\n").filter(Boolean).sort();
 check(JSON.stringify(actual)===JSON.stringify([...changed].sort()),"Unexpected or missing pilot changes: "+actual.join(", "));
 check(git(root,"status","--porcelain","--untracked-files=no")==="","Tracked worktree differs from committed candidate/pilot");
 for(const file of changed)check(fs.existsSync(path.join(root,file))&&fs.statSync(path.join(root,file)).isFile(),"Missing file: "+file);
 const vercel=JSON.parse(fs.readFileSync(path.join(root,"vercel.json"),"utf8"));
 check(vercel.git?.deploymentEnabled?.[branch]===false,"Pilot must disable Vercel");
 const baseVercel=JSON.parse(git(root,"show",candidate+":vercel.json"));
 baseVercel.git.deploymentEnabled[branch]=false;
 check(JSON.stringify(baseVercel)===JSON.stringify(vercel),"Unexpected Vercel change");
 verifyWorkflow(fs.readFileSync(path.join(root,workflow),"utf8"),branch);
 console.log("PREFLIGHT PASS candidate="+candidate+" pilot="+head+" changed="+actual.length);
 return {candidate,head};
}
function verifyBundle(js,css,statsText,required){
 for(const name of required)check(statsText.includes(name),"Missing real component: "+name);
 check(!/\/src\/(?:firebase|App|WalkiView|versionGuard)\.(?:js|jsx|mjs)\b|node_modules\/(?:@firebase|firebase)\//.test(statsText),"Production/backend dependency in bundle");
 check(!backend.test(js),"Backend marker in bundle");
 check(!/<\/style/i.test(css),"Unexpected style closing tag");
}
async function build(name){
 const profile=manifest.profiles[name];check(profile,"Unknown tester profile: "+name);
 const {candidate,head}=preflight();
 const out=path.join(repo,profile.output);
 check(!fs.existsSync(out),"Remove existing offline output explicitly before rebuilding");
 const reactScripts=path.dirname(require.resolve("react-scripts/package.json"));
 const dep=name=>require.resolve(name,{paths:[repo,reactScripts]});
 const webpack=require(dep("webpack"));
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"family-tester-"));
 try{
  const aliases=Object.fromEntries((profile.aliases??[]).map(key=>[key,path.join(repo,profile.stub)]));
  const compiler=webpack({mode:"production",context:repo,target:"web",devtool:false,
   entry:"./"+profile.entry,output:{path:tmp,filename:"app.js",chunkFilename:"unused-[id].js",publicPath:""},
   resolve:{extensions:[".js",".jsx",".mjs",".json"],alias:aliases},
   module:{rules:[{test:/\.jsx?$/,include:[path.join(repo,"src"),path.join(repo,"tests")],use:{loader:dep("babel-loader"),options:{babelrc:false,configFile:false,presets:[[dep("@babel/preset-react"),{runtime:profile.runtime??"classic"}]]}}},{test:/\.css$/,type:"asset/source"}]},
   optimization:{minimize:false,concatenateModules:false,splitChunks:false,runtimeChunk:false},
   plugins:[new webpack.DefinePlugin({__FAMILY_CANDIDATE_SHA__:JSON.stringify(candidate),__FAMILY_TESTER_SHA__:JSON.stringify(head),"process.env.REACT_APP_BUILD_ID":JSON.stringify("lab-offline-synthetic"),"process.env.REACT_APP_LAB_SOURCE_SHA":JSON.stringify(candidate),...(profile.worker?{__EVENT_OFFLINE_WORKER__:JSON.stringify(profile.worker(repo))}:{}),...(profile.workers?{__FAMILY_REAL_WORKERS__:JSON.stringify(profile.workers(repo)),__FAMILY_PRODUCTION_SHA__:JSON.stringify(manifest.production)}:{})})],performance:{hints:false}});
  const stats=await new Promise((resolve,reject)=>compiler.run((err,result)=>compiler.close(closeErr=>err||closeErr?reject(err||closeErr):resolve(result))));
  check(!stats.hasErrors()&&!stats.hasWarnings(),stats.toString({all:false,errors:true,warnings:true}));
  const assets=fs.readdirSync(tmp);
  // EVENT has a real default worker chunk, never exported. The fixture injects the embedded worker.
  check(assets.includes("app.js")&&(profile.worker?assets.length===2&&assets.filter(f=>f!=="app.js").every(f=>/^unused-[a-zA-Z0-9_-]+\.js$/.test(f)):assets.length===1),"Unexpected offline assets: "+assets.join(", "));
  const js=fs.readFileSync(path.join(tmp,"app.js"),"utf8").replace(/<\/script/gi,"<\\/script");
  const css=profile.css(repo);
  verifyBundle(js,css,stats.toString({all:false,modules:true,modulesSpace:1000}),profile.required);
  const csp="default-src 'none'; script-src 'sha256-"+hash(js)+"'; style-src 'unsafe-inline'; "+((profile.worker||profile.workers)?"worker-src blob:; ":"")+"connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  const html='<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="family-candidate" content="'+candidate+'"><meta name="family-tester" content="'+head+'"><meta name="family-production" content="'+(manifest.production??candidate)+'"><title>'+profile.title+'</title><style>'+css+'</style></head><body><noscript>Włącz JavaScript.</noscript><div id="root"></div><script>'+js+'</script></body></html>';
  fs.mkdirSync(out);fs.writeFileSync(path.join(out,profile.filename),html,{flag:"wx"});
  console.log("TESTER "+name+" candidate="+candidate+" pilot="+head+" sha256="+createHash("sha256").update(html).digest("hex")+" bytes="+Buffer.byteLength(html));
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
module.exports={preflight,verifyWorkflow,verifyBundle,hash};
if(require.main===module){
 const [command,name]=process.argv.slice(2);
 Promise.resolve().then(()=>{if(command==="preflight")return preflight();if(command==="build")return build(name);throw Error("Use preflight or build <profile>");}).catch(e=>{console.error(e.message);process.exitCode=1;});
}
