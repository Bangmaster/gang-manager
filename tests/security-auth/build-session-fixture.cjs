// CI-only build, no Vercel deployment. Restore the original entry even on failure.
const {readFileSync,writeFileSync,copyFileSync}=require('node:fs');
const {spawnSync}=require('node:child_process');
if(process.env.VERCEL==='1'||process.env.CI!=='true')throw Error('CI local fixture only');
const original=readFileSync('src/index.js');
try{
 copyFileSync('tests/security-auth/session-fixture.jsx','src/index.js');
 const r=spawnSync(process.execPath,[require.resolve('react-scripts/bin/react-scripts.js'),'build'],{stdio:'inherit',env:{...process.env,CI:'true'}});
 if(r.error)throw r.error;if(r.status!==0)throw Error('session fixture build failed');
}finally{writeFileSync('src/index.js',original);}
