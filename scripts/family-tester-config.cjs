const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {execFileSync}=require('node:child_process');
const candidate='21d0e5270b638b808f29674af66570491b7ba587',production='21d0e5270b638b808f29674af66570491b7ba587',branch='preview/event-real-data-tester';
const read=(root,name)=>fs.readFileSync(path.join(root,name),'utf8');
const pinned=(root,sha,name)=>execFileSync('git',['show',sha+':'+name],{cwd:root,encoding:'utf8',maxBuffer:10*1024*1024});
const exact=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Unexpected offline worker module shape');return s.replace(a,b);};
function v4(root,sha){
 const core=exact(pinned(root,sha,'src/eventV4Priority.mjs'),'export const {solveEventV4,validateEventV4,compareEventScores,prepareEventV4Validator}=engineFactory();','const {solveEventV4,validateEventV4,compareEventScores,prepareEventV4Validator}=engineFactory();');
 const handler=exact(pinned(root,sha,'src/eventV4Preview.worker.js'),"import {solveEventV4} from './eventV4Priority.mjs';",'');
 const strategy=pinned(root,sha,'src/tradeStrategyCore.mjs').replace(/^export /gm,'');
 const code=strategy+'\n'+exact(core,"import {STRATEGIES,exactTargets,slotKey,chooseStrategy,matchStrategy,countRows,compareVector} from './tradeStrategyCore.mjs';",'')+'\n'+handler;
 new vm.Script(code);return code;
}
function v1(root,sha){
 const code=pinned(root,sha,'public/algorytmy.js')+'\n'+exact(pinned(root,sha,'public/algorytmWorker.js'),'importScripts("/algorytmy.js?v=20261206-event-circles");','');
 new vm.Script(code);return code;
}
function workers(root){
 const out={v1:v1(root,production),production:v4(root,production),candidate:v4(root,candidate)};
 for(const code of Object.values(out))if(/\bimportScripts\s*\(|\bfetch\s*\(|\bXMLHttpRequest\b/.test(code))throw Error('External worker dependency');
 return out;
}
const profiles={'event-real-data':{
 entry:'tests/event-real-data-offline.jsx',test:'tests/event-real-data-offline.test.mjs',
 output:'build-event-real-data-offline',filename:'FAMILY-REAL-DATA-TESTER.html',
 title:'FAMILY — SMART TESTER 2.0 REAL DATA',required:['ExchangeSummary','eventV4Backup','eventFairHistory','eventV4Membership','eventV4PreviewController','eventV4Priority','exchangeSummary'],
 workers,css:root=>read(root,'src/eventV4Preview.css')+'\n'+read(root,'src/tradeV4Preview.css')+'\n'+read(root,'tests/event-real-data.css')
}};
const workflow='.github/workflows/family-tester-engine.yml';
const changed=['scripts/family-tester-config.cjs','scripts/family-tester-engine.cjs',workflow,'tests/family-tester-engine.test.cjs','tests/family-tester-browser.mjs','tests/event-real-data-core.mjs','tests/event-real-data-workers.mjs','tests/event-real-data-fixture.mjs','tests/event-real-data-offline.jsx','tests/event-real-data.css','tests/event-real-data-core.test.mjs','tests/event-real-data-offline.test.mjs','vercel.json'];
module.exports={candidate,production,branch,profiles,workflow,changed,workers};
