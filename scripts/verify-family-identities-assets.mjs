// Verify the exact approved asset set. Does not read Firebase or modify files.
import {readFileSync,readdirSync,lstatSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve,join} from "node:path";
import {ASSET_KEYS} from "../src/familyIdentities.mjs";
const base=resolve(process.argv[2]||"public/static/family-identities/v1");
const digest=b=>createHash("sha256").update(b).digest("hex");
const expected="5ec265b89b4d051774ee6bb93c505ab616939a71e2887025513ca2f2dcd035ce";
const folders=["emblematy","mvp","portrety"];
const list=dir=>readdirSync(dir).sort();
const assert=(x,msg)=>{if(!x)throw Error(msg);};
assert(lstatSync(base).isDirectory()&&!lstatSync(base).isSymbolicLink(),"Invalid asset root");
assert(JSON.stringify(list(base))===JSON.stringify(folders),"Unexpected asset folders");
let lines="",total=0,count=0;
for(const folder of folders){
 const dir=join(base,folder);
 assert(lstatSync(dir).isDirectory()&&!lstatSync(dir).isSymbolicLink(),"Invalid asset directory");
 const files=ASSET_KEYS.map(k=>k+".webp").sort();
 assert(JSON.stringify(list(dir))===JSON.stringify(files),"Missing or extra files in "+folder);
 for(const file of files){
  const path=join(dir,file);
  assert(lstatSync(path).isFile()&&!lstatSync(path).isSymbolicLink(),"Invalid file "+file);
  const b=readFileSync(path);total+=b.length;count++;
  assert(b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WEBP","Not WebP: "+file);
  lines+=folder+"/"+file+"\t"+b.length+"\t"+digest(b)+"\n";
 }
}
assert(count===57&&total===6845510&&digest(lines)===expected,"Approved asset digest mismatch");
console.log("FAMILY IDENTITIES assets: "+count+"/57 PASS; "+total+" bytes; digest "+expected);
