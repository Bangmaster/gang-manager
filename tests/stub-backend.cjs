// Tester only: every backend call fails quietly, nothing leaves the page.
const noop=()=>Promise.resolve(null);
module.exports=new Proxy({},{get:(t,k)=>k==="__esModule"?true:k==="identityFeatureEnabled"?()=>false:/^(subscribe|on)/.test(String(k))?()=>()=>{}:/^(logiRozpiski|brakujaceLogiRozpiski)$/.test(String(k))?()=>[]:/^(pobierz|load|list)/.test(String(k))?async()=>[]:noop});
