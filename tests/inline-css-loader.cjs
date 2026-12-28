// Tester only: inject real application CSS with fonts embedded.
const fs=require("node:fs"),path=require("node:path");
module.exports=function(css){
 const dir=path.dirname(this.resourcePath);
 const out=css.replace(/url\("(\.\/[^"]+\.woff2)"\)/g,(_,f)=>'url("data:font/woff2;base64,'+fs.readFileSync(path.join(dir,f)).toString("base64")+'")');
 return "const s=document.createElement('style');s.textContent="+JSON.stringify(out)+";document.head.appendChild(s);";
};
