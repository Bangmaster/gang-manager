const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
// Exact tested GitHub candidate and its production ancestor.
const candidate='950bd4beaa064eca4ec1d7b71458c8735355737c',production='21d0e5270b638b808f29674af66570491b7ba587',branch='preview/ordinary-smart-ammo-11-tester';
const pinned=(root,sha,name)=>execFileSync('git',['show',sha+':'+name],{cwd:root,encoding:'utf8',maxBuffer:10*1024*1024});
function v1(root,sha){
 const worker=pinned(root,sha,'public/algorytmWorker.js'),line='importScripts("/algorytmy.js?v=20261206-event-circles");';
 if(worker.split(line).length!==2)throw Error('Unexpected V1 worker module shape');
 const code=pinned(root,sha,'public/algorytmy.js')+'\n'+worker.replace(line,'');
 new vm.Script(code);return code;
}
// Static CommonJS conversion of the exact pinned worker graph; no eval,
// network, copied algorithm implementation, or live worker imports.
function v4(root,sha){
 const babel=require('@babel/core'),plugin=require('@babel/plugin-transform-modules-commonjs');
 const modules=new Map(),entry='public/v4/compare-worker.mjs';
 const load=name=>{
  if(modules.has(name))return;
  if(!/^public\/v4\/[a-z_-]+\.mjs$/.test(name))throw Error('Unexpected worker dependency: '+name);
  const original=pinned(root,sha,name);
  const code=babel.transformSync(original,{filename:name,babelrc:false,configFile:false,plugins:[plugin]}).code;
  modules.set(name,code);
  for(const [,dependency] of code.matchAll(/\brequire\(["']([^"']+)["']\)/g)){
   if(!dependency.startsWith('./'))throw Error('External worker dependency');
   load(path.posix.join(path.posix.dirname(name),dependency));
  }
 };
 load(entry);
 const functions=[...modules].map(([name,code])=>JSON.stringify(name)+':function(module,exports,require){\n'+code+'\n}').join(',\n');
 const code='(function(){const modules={'+functions+'},cache=Object.create(null);function load(name){if(cache[name])return cache[name].exports;const m={exports:{}};cache[name]=m;const f=modules[name];if(!f)throw Error("Unknown module");f(m,m.exports,k=>load("public/v4/"+k.slice(2)));return m.exports;}load('+JSON.stringify(entry)+');})();';
 new vm.Script(code);return code;
}
function workers(root){
 const out={v1:v1(root,production),production:v4(root,production),candidate:v4(root,candidate)};
 for(const code of Object.values(out))if(/\bimportScripts\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/.test(code))throw Error('External worker dependency');
 return out;
}
const profiles={'ordinary-real-data':{
 entry:'tests/ordinary-real-data-offline.jsx',test:'tests/ordinary-real-data-offline.test.mjs',
 output:'build-ordinary-real-data-offline',filename:'FAMILY-SMART-AMMO-1.1-REAL-DATA-TESTER.html',
 title:'FAMILY — SMART AMMO 1.1 REAL DATA',required:['ExchangeSummary','v4Safety','adapter','smart-ammo','ordinary-real-data-core'],
 workers,css:root=>fs.readFileSync(path.join(root,'src/tradeV4Preview.css'),'utf8')+'\n'+fs.readFileSync(path.join(root,'tests/ordinary-real-data.css'),'utf8')
}};
const workflow='.github/workflows/family-tester-engine.yml';
const changed=['scripts/family-tester-config.cjs','scripts/family-tester-engine.cjs',workflow,'tests/family-tester-engine.test.cjs','tests/family-tester-browser.mjs','tests/ordinary-real-data-core.mjs','tests/ordinary-real-data-fixture.mjs','tests/ordinary-real-data-offline.jsx','tests/ordinary-real-data.css','tests/ordinary-real-data-core.test.mjs','tests/ordinary-real-data-offline.test.mjs','vercel.json'];
module.exports={candidate,production,branch,profiles,workflow,changed,workers};
