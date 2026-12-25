// Separate single-file offline tester. No production build or deployment.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'build-v4-unified-acceptance');
if(fs.existsSync(output))throw Error('Remove existing offline output explicitly before rebuilding.');
const read=name=>fs.readFileSync(path.join(root,name),'utf8');
const reactScripts=path.dirname(require.resolve('react-scripts/package.json'));
const resolveDep=name=>require.resolve(name,{paths:[root,reactScripts]});
const webpack=require(resolveDep('webpack'));
const exact=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Unexpected offline worker module shape');return s.replace(a,b)};
const core=exact(read('src/eventV4Priority.mjs'),'export const {solveEventV4,validateEventV4,compareEventScores,prepareEventV4Validator}=engineFactory();','const {solveEventV4,validateEventV4,compareEventScores,prepareEventV4Validator}=engineFactory();');
const handler=exact(read('src/eventV4Preview.worker.js'),"import {solveEventV4} from './eventV4Priority.mjs';",'');
const strategy=read('src/tradeStrategyCore.mjs').replace(/^export /gm,'');
const worker=strategy+'\n'+exact(core,"import {STRATEGIES,exactTargets,slotKey,chooseStrategy,matchStrategy,countRows,compareVector} from './tradeStrategyCore.mjs';",'')+'\n'+handler;
const version=execFileSync('git',['rev-parse','--short=12','HEAD'],{cwd:root,encoding:'utf8'}).trim();
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'family-event-acceptance-'));
const hash=s=>createHash('sha256').update(s).digest('base64');
const legacy=read('public/algorytmy.js')+'\n'+exact(read('public/algorytmWorker.js'),'importScripts("/algorytmy.js?v=20261206-event-circles");','');
const compile=config=>new Promise((resolve,reject)=>{const c=webpack(config);c.run((err,stats)=>c.close(closeErr=>{if(err||closeErr)return reject(err||closeErr);if(stats.hasErrors()||stats.hasWarnings())return reject(Error(stats.toString({all:false,errors:true,warnings:true})));resolve();}));});
async function main(){
await compile({mode:'production',context:root,target:'webworker',devtool:false,entry:'./public/v4/compare-worker.mjs',output:{path:tmp,filename:'comparison.js'},optimization:{minimize:false,splitChunks:false,runtimeChunk:false},performance:{hints:false}});
const comparison=fs.readFileSync(path.join(tmp,'comparison.js'),'utf8');
const config={
 mode:'production',context:root,target:'web',devtool:false,
 entry:'./src/V4UnifiedAcceptance.jsx',
 output:{path:tmp,filename:'app.js',chunkFilename:'unused-[id].js',publicPath:''},
 resolve:{extensions:['.js','.jsx','.mjs','.json']},
 module:{rules:[
  {test:/\.jsx?$/,include:path.join(root,'src'),use:{loader:resolveDep('babel-loader'),options:{babelrc:false,configFile:false,presets:[resolveDep('@babel/preset-react')]}}},
  {test:/\.css$/,type:'asset/source'}
 ]},
 optimization:{minimize:false,splitChunks:false,runtimeChunk:false},
 plugins:[new webpack.DefinePlugin({__EVENT_OFFLINE_WORKER__:JSON.stringify(worker),__EVENT_OFFLINE_VERSION__:JSON.stringify(version),__UNIFIED_V1_WORKER__:JSON.stringify(legacy),__UNIFIED_V4_WORKER__:JSON.stringify(comparison)})],
 performance:{hints:false}
};
await compile(config);
 try{
  // The shared live component has a separate default worker chunk; it is deliberately not exported.
  // OFFLINE always supplies its own embedded worker and CSP blocks network use.
  const js=fs.readFileSync(path.join(tmp,'app.js'),'utf8').replace(/<\/script/gi,'<\\/script');
  if(/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com|gang-wymiana|\/api\/send-notification|\/api\/gemini/.test(js))throw Error('Backend marker in offline bundle');
  const css='body{margin:0;background:#101014;font-family:system-ui;color:#eee}.ev4-reset{max-width:720px;margin:auto;padding:10px;display:flex;justify-content:flex-end}.ev4-reset button,.ev4-acceptance button,.ev4-acceptance select{min-height:44px;max-width:100%;border:1px solid #aa8740;border-radius:8px;background:#27231c;color:#fff;padding:8px;margin:4px 0}.ev4-acceptance label{display:grid;gap:4px}.ev4-acceptance details button{display:block;width:100%}.ev4-acceptance-stats{display:flex;gap:10px;flex-wrap:wrap;font-weight:700}.ev4-acceptance-stats output{color:#e6c477}.ev4-offline-file{display:grid;gap:8px;margin:12px 0;overflow-wrap:anywhere}.ev4-offline-file input{max-width:100%;min-height:44px;color:#ddd}\n'+read('src/eventV4Preview.css')+'\n'+read('src/tradeV4Preview.css')+'\n.ev4-reset{flex-wrap:wrap;gap:6px}';
  if(/<\/style/i.test(css))throw Error('Unexpected style closing tag');
  const csp="default-src 'none'; script-src 'sha256-"+hash(js)+"'; style-src 'sha256-"+hash(css)+"'; worker-src blob:; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
  const html='<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><meta name="viewport" content="width=device-width, initial-scale=1"><title>FAMILY V4.1 — UNIFIED</title><style>'+css+'</style></head><body><noscript>Włącz JavaScript w lokalnej przeglądarce.</noscript><div id="root"></div><script>'+js+'</script></body></html>';
  fs.mkdirSync(output);fs.writeFileSync(path.join(output,'FAMILY-V4-1-UNIFIED.html'),html,{flag:'wx'});
  console.log('Acceptance HTML '+version+' SHA256 '+createHash('sha256').update(html).digest('hex')+'; '+Buffer.byteLength(html)+' bytes; no external assets.');
 }finally{fs.rmSync(tmp,{recursive:true,force:true})}
}
main().catch(e=>{console.error(e);fs.rmSync(tmp,{recursive:true,force:true});process.exitCode=1});
