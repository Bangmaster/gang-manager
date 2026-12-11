// Static EVENT V4 lab; separate from regular npm run build and Vercel Git deploy.
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {randomUUID}=require('node:crypto');
const {spawnSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const output=path.join(root,'build-event-v4-lab');
if(fs.existsSync(output))throw Error('Remove existing lab output explicitly before rebuilding.');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'family-event-v4-'));
const input=path.join(root,'src/index.js'),html=path.join(root,'public/index.html');
const oldInput=fs.readFileSync(input),oldHtml=fs.readFileSync(html);
const id=randomUUID();
try{
 try{
  fs.copyFileSync(path.join(root,'src/EventV4IsolatedPreview.js'),input);
  fs.writeFileSync(html,'<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#101014"><title>FAMILY EVENT V4 — LAB</title></head><body style="margin:0;background:#101014;font-family:system-ui"><noscript>Włącz JavaScript.</noscript><div id="root"></div></body></html>');
  const r=spawnSync(process.execPath,[require.resolve('react-scripts/bin/react-scripts.js'),'build'],{cwd:root,stdio:'inherit',env:{...process.env,BUILD_PATH:tmp,CI:'true',PUBLIC_URL:'/',GENERATE_SOURCEMAP:'false',INLINE_RUNTIME_CHUNK:'false',REACT_APP_BUILD_ID:id}});
  if(r.error)throw r.error;
  if(r.status!==0)throw Error('Lab build failed: '+r.status);
 }finally{fs.writeFileSync(input,oldInput);fs.writeFileSync(html,oldHtml);}
 const manifest=JSON.parse(fs.readFileSync(path.join(tmp,'asset-manifest.json'),'utf8'));
 const files=new Set(['index.html']);
 // Export only webpack-generated JavaScript/CSS listed in the asset manifest.
 for(const url of Object.values(manifest.files||{})){
  if(typeof url!=='string')throw Error('Invalid asset manifest');
  const name=url.replace(/^\//,'');
  if(name==='index.html')continue;
  if(!/^static\/(?:js|css)\/[A-Za-z0-9._-]+\.(?:js|css)$/.test(name))throw Error('Unexpected lab asset: '+name);
  files.add(name);
  if(name.endsWith('.js')&&fs.existsSync(path.join(tmp,name+'.LICENSE.txt')))files.add(name+'.LICENSE.txt');
 }
 const js=[...files].filter(n=>n.endsWith('.js'));
 if(!js.some(n=>/^static\/js\/main\.[a-z0-9]+\.js$/.test(n)))throw Error('Missing lab entry');
 if(!js.some(n=>fs.readFileSync(path.join(tmp,n),'utf8').includes(id)))throw Error('Missing version ID');
 for(const name of js){
  const code=fs.readFileSync(path.join(tmp,name),'utf8');
  if(/firebaseio\.com|firestore\.googleapis\.com|firebaseapp\.com|gang-wymiana|\/api\/send-notification|\/api\/gemini/.test(code))throw Error('Backend marker in isolated JS: '+name);
 }
 const clean=path.join(tmp,'sanitized');
 fs.mkdirSync(clean);
 for(const name of files){const dest=path.join(clean,name);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(path.join(tmp,name),dest);}
 fs.writeFileSync(path.join(clean,'version.json'),JSON.stringify({id})+'\n');
 fs.cpSync(clean,output,{recursive:true,errorOnExist:true,force:false});
 console.log('Verified static EVENT V4 lab build '+id+'; '+files.size+' assets plus version.json.');
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
