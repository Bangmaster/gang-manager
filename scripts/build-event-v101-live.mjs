import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const read=p=>fs.readFileSync(p,'utf8');
const hash=s=>createHash('sha256').update(s).digest('base64');
const validator=read('src/smartImportEvent.mjs');
const core=read('scripts/event-v101-live-core.mjs');
// Separate lexical block isolates adapter helpers from exact planner declarations.
const adapter=core.replace(/^import .*\n/,'').replaceAll('export function ','function ');
const js=validator.replaceAll('export function ','function ').replaceAll('export const ','const ')+'\n{\n'+adapter+'\n'+read('scripts/event-v101-live-ui.js')+'\n}';
const css=read('scripts/event-v101-live.css');
if(/<\/script/i.test(js)||/<\/style/i.test(css)||/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com|\bfetch\s*\(/.test(js))throw Error('Unexpected backend or closing marker');
const csp="default-src 'none'; script-src 'sha256-"+hash(js)+"'; style-src 'sha256-"+hash(css)+"'; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
const version=execFileSync('git',['rev-parse','--short=12','HEAD'],{encoding:'utf8'}).trim();
const html=read('scripts/event-v101-live.html').replace('__CSP__',csp).replace('__STYLE__',()=>css).replace('__VERSION__',version).replace('__SCRIPT__',()=>js);
fs.mkdirSync('build-event-v101-live',{recursive:true});fs.writeFileSync('build-event-v101-live/FAMILY-EVENT-SCANNER-LIVE-TEST.html',html);
console.log('LIVE TEST HTML '+version+' SHA256 '+createHash('sha256').update(html).digest('hex')+'; '+Buffer.byteLength(html)+' bytes');
