// Verify the exact approved asset set. Does not read Firebase or modify files.
import {readFileSync,readdirSync,lstatSync} from "node:fs";
import {createHash} from "node:crypto";
import {resolve,join} from "node:path";
import {ADDED_KEYS,BASE_KEYS} from "../src/familyIdentities.mjs";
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
 const files=BASE_KEYS.map(k=>k+".webp").sort();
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

// The v1 audit above remains unchanged; only the 19 new transparent emblems live in v2.
const v2=resolve(base,"../v2"),emblems=join(v2,"emblematy");
const expectedV2="73910d554539fbdaf002bc93803855db34dbf4b4d3feff35216534184b32dc8b";
assert(lstatSync(v2).isDirectory()&&!lstatSync(v2).isSymbolicLink(),"Invalid v2 root");
assert(JSON.stringify(list(v2))===JSON.stringify(["emblematy"]),"Unexpected v2 folders");
assert(lstatSync(emblems).isDirectory()&&!lstatSync(emblems).isSymbolicLink(),"Invalid v2 emblem directory");
const v2Files=BASE_KEYS.map(k=>k+".webp").sort();
assert(JSON.stringify(list(emblems))===JSON.stringify(v2Files),"Missing or extra v2 emblems");
let v2Lines="",v2Total=0;
for(const file of v2Files){
 const path=join(emblems,file);
 assert(lstatSync(path).isFile()&&!lstatSync(path).isSymbolicLink(),"Invalid v2 file "+file);
 const b=readFileSync(path);v2Total+=b.length;
 assert(b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WEBP","Not WebP: "+file);
 v2Lines+="emblematy/"+file+"\t"+b.length+"\t"+digest(b)+"\n";
}
assert(v2Files.length===19&&v2Total===423980&&digest(v2Lines)===expectedV2,"Transparent emblem digest mismatch");
console.log("FAMILY IDENTITIES transparent emblems: 19/19 PASS; "+v2Total+" bytes; digest "+expectedV2);

// Sets added later: complete emblem, MVP and portrait in v3, one digest for all of them.
const v3=resolve(base,"../v3"),expectedV3="2fc0caad83500ac35e1cc30a649d2edde654e1680a17c0c479c6ad9f78dca0fa";
assert(lstatSync(v3).isDirectory()&&!lstatSync(v3).isSymbolicLink(),"Invalid v3 root");
assert(JSON.stringify(list(v3))===JSON.stringify(folders),"Unexpected v3 folders");
let v3Lines="",v3Total=0,v3Count=0;
for(const folder of folders){
 const dir=join(v3,folder),files=ADDED_KEYS.map(k=>k+".webp").sort();
 assert(lstatSync(dir).isDirectory()&&!lstatSync(dir).isSymbolicLink(),"Invalid v3 directory");
 assert(JSON.stringify(list(dir))===JSON.stringify(files),"Missing or extra v3 files in "+folder);
 for(const file of files){
  const path=join(dir,file);
  assert(lstatSync(path).isFile()&&!lstatSync(path).isSymbolicLink(),"Invalid v3 file "+file);
  const b=readFileSync(path);v3Total+=b.length;v3Count++;
  assert(b.toString("ascii",0,4)==="RIFF"&&b.toString("ascii",8,12)==="WEBP","Not WebP: "+file);
  v3Lines+=folder+"/"+file+"\t"+b.length+"\t"+digest(b)+"\n";
 }
}
assert(v3Count===3&&v3Total===302330&&digest(v3Lines)===expectedV3,"Added asset digest mismatch");
console.log("FAMILY IDENTITIES added sets: "+v3Count+"/3 PASS; "+v3Total+" bytes; digest "+expectedV3);
