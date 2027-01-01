// Offline tester: no backend. The reading is simulated: whatever picture is chosen, the same invented reply comes back.
export const gangiClassicStorage={};
const gracze=[["✨XY✨ Filar","Filar",5330],["✨XY✨ ₱łØⱤɄ₦ ✨","PIORUN",4230],["✨XY✨ Hejooo","Hejooo",3930],["✨XY✨ Lutek","Lutek",2740],["✨XY✨ Świeżak","Swiezak",2500],["✨XY✨ Ala✨CPT","Ala",2330],["Mob","Mob",6]].map(([nazwa,nick,poziom],i)=>({miejsce:i+1,nazwa,nick,poziom}));
export const wolajGeminiObraz=async()=>({ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:JSON.stringify({gang:{nazwa:"✨✨XYLO✨✨",dywizja:1,moc:21060,czlonkow:6,max:20},gracze})}]}}]})});
export const nastepnyKlucz=()=>{};
export const auth=null,db=null;
