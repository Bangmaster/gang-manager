const fs=require('node:fs'),path=require('node:path');
const vm=require('node:vm');
const candidate='db8e968df2fce9fdb6c89eb7561c4583c0dcd553',branch='preview/event-fair-trade-tester';
const read=(root,name)=>fs.readFileSync(path.join(root,name),'utf8');
// Same exact splice as the candidate's existing scripts/build-event-v4-offline.cjs.
function worker(root){
 const exact=(s,a,b)=>{if(s.split(a).length!==2)throw Error('Unexpected offline worker module shape');return s.replace(a,b)};
 const core=exact(read(root,'src/eventV4Priority.mjs'),'export const {solveEventV4,validateEventV4,compareEventScores,prepareEventV4Validator}=engineFactory();','const {solveEventV4,validateEventV4,compareEventScores,prepareEventV4Validator}=engineFactory();');
 const handler=exact(read(root,'src/eventV4Preview.worker.js'),"import {solveEventV4} from './eventV4Priority.mjs';",'');
 const strategy=read(root,'src/tradeStrategyCore.mjs').replace(/^export /gm,'');
 const code=strategy+'\n'+exact(core,"import {STRATEGIES,exactTargets,slotKey,chooseStrategy,matchStrategy,countRows,compareVector} from './tradeStrategyCore.mjs';",'')+'\n'+handler;
 new vm.Script(code);return code;
}
const profiles={'event-fair':{
 entry:'tests/event-fair-offline.jsx',test:'tests/event-fair-offline.test.mjs',
 output:'build-event-fair-offline',filename:'FAMILY-FAIR-TRADE-TESTER.html',
 title:'FAMILY — FAIR TRADE · SMART CIRCLE',required:['EventV4Live','EventV4Preview','eventV4PreviewController','eventFairHistory','eventV4Priority'],
 worker,css:root=>'body{margin:0;background:#101014;font-family:system-ui}.fair-demo-controls{display:grid;gap:8px;margin-bottom:12px;overflow-wrap:anywhere}.fair-demo-controls label{display:grid;gap:4px}.fair-demo-controls select,.fair-demo-controls button{max-width:100%;min-height:44px;background:#222;color:#eee;border:1px solid #806c45;border-radius:8px;padding:8px;font:inherit}.fair-demo-controls small{color:#c7c1af}\n'+read(root,'src/eventV4Preview.css')+'\n'+read(root,'src/tradeV4Preview.css')
}};
const workflow='.github/workflows/family-tester-engine.yml';
const changed=['scripts/family-tester-config.cjs','scripts/family-tester-engine.cjs',workflow,'tests/family-tester-engine.test.cjs','tests/family-tester-browser.mjs','tests/event-fair-offline.jsx','tests/event-fair-offline.test.mjs','vercel.json'];
module.exports={candidate,branch,profiles,workflow,changed};
