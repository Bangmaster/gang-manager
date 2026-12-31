// PREVIEW ONLY. Bundles real views into one offline HTML; never merge into main or feature branches.
const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{createHash}=require("node:crypto"),{execFileSync}=require("node:child_process");
const CANDIDATE=process.argv[2],root=path.resolve(__dirname,".."),out=path.join(root,"build-walki-offline");
const git=(...a)=>execFileSync("git",a,{cwd:root,encoding:"utf8"}).trim();
if(!/^[a-f0-9]{40}$/.test(CANDIDATE||""))throw Error("Candidate SHA required");
git("merge-base","--is-ancestor",CANDIDATE,"HEAD");
if(git("diff","--name-only",CANDIDATE,"--","src"))throw Error("Source differs from the candidate");
const rs=path.dirname(require.resolve("react-scripts/package.json")),dep=n=>require.resolve(n,{paths:[root,rs]}),webpack=require(dep("webpack"));
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"walki-offline-"));
const css="body{margin:0;background:#0a0a10;color:#ddd;font-family:Georgia,serif}.demo{max-width:520px;margin:auto;padding:12px}.demo-pasek{display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center;font:13px system-ui;padding:8px;margin-bottom:12px;border:1px dashed #777;border-radius:8px}.demo-pasek span{color:#aaa}.demo-pasek b{color:#fff}.demo-pasek select,.demo-pasek button{min-height:36px;font:inherit;background:#222;color:#eee;border:1px solid #666;border-radius:6px;padding:4px 8px}";
webpack({mode:"production",context:root,target:"web",devtool:false,entry:"./tests/walki-offline.jsx",output:{path:tmp,filename:"app.js",publicPath:""},performance:false,
 resolve:{extensions:[".js",".jsx",".mjs",".json"]},
 plugins:[new webpack.NormalModuleReplacementPlugin(/^\.\/firebase$/,path.join(root,"tests/walki-offline-firebase-stub.mjs")),new webpack.DefinePlugin({"process.env":"({})"})],
 module:{rules:[{test:/\.m?jsx?$/,resolve:{fullySpecified:false}},{test:/\.jsx?$/,include:[path.join(root,"src"),path.join(root,"tests")],use:{loader:dep("babel-loader"),options:{babelrc:false,configFile:false,presets:[[dep("@babel/preset-react"),{runtime:"automatic"}]]}}},{test:/\.css$/,use:[dep("style-loader"),{loader:dep("css-loader"),options:{url:false}}]}]}
},(err,stats)=>{
 if(err)throw err;if(stats.hasErrors())throw Error(stats.toString({all:false,errors:true}));
 // Artwork of the app travels inside the file; the page itself may not load anything.
 const art={},add=(dir,ok)=>{for(const f of fs.readdirSync(path.join(root,"public"+dir)))if(ok(f))art[dir+"/"+f]="data:image/webp;base64,"+fs.readFileSync(path.join(root,"public"+dir,f)).toString("base64");};
 const osoby=f=>/^(krystian|bangmasta|ponton|kasia|zielu|szumi)\.webp$/.test(f);
 add("/static/walki-2-4",f=>f.endsWith(".webp"));add("/static/family-identities/v1/mvp",osoby);add("/static/family-identities/v2/emblematy",osoby);
 const js="window.__ART="+JSON.stringify(art)+";"+fs.readFileSync(path.join(tmp,"app.js"),"utf8").replace(/@font-face\s*\{[^}]*\}/g,"").replace(/<\/script/gi,"<\\/script");
 if(/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com|gang-wymiana/.test(js))throw Error("Backend marker in offline bundle");
 const sha=createHash("sha256").update(js).digest("base64");
 const csp="default-src 'none'; script-src 'sha256-"+sha+"'; style-src 'unsafe-inline'; img-src blob: data:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
 const html='<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FAMILY WALKI, tester</title><style>'+css+'</style></head><body><noscript>Włącz JavaScript.</noscript><div id="root"></div><script>'+js+"</script></body></html>";
 fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,"FAMILY-WALKI-TESTER.html"),html);fs.rmSync(tmp,{recursive:true,force:true});
 console.log("candidate "+CANDIDATE+" sha256 "+createHash("sha256").update(html).digest("hex")+" "+Buffer.byteLength(html)+" B");
});
