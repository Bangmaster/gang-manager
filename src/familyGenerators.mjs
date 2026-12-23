export const GENERATORS_HOME="generatory";
export const GENERATORS=Object.freeze([
 {id:"v1",tab:"wynik",label:"V1",description:"Classic",icon:"⚡"},
 {id:"v3",tab:"wynikV3",label:"V3",description:"Generator V3",icon:"🧠"},
 {id:"v4",tab:"wynikV4",label:"V4",description:"Strategy Edition",icon:"🛡️"},
 {id:"event-v4",tab:"wynikV4",label:"EVENT V4",description:"Wymiany eventowe",icon:"🎉"}
].map(Object.freeze));
export const canUseGenerators=user=>user?.rola==="admin"||user?.rola==="zastepca";
export const isGeneratorTab=tab=>GENERATORS.some(g=>g.tab===tab);
export const generatorNavTab=tab=>isGeneratorTab(tab)?GENERATORS_HOME:tab;
export function generatorDestination(user,id,type){
 if(!canUseGenerators(user))return null;
 const g=GENERATORS.find(g=>g.id===id);
 if(!g)return null;
 const current=["złote","diamentowe","event"].includes(type)?type:"złote";
 return {tab:g.tab,type:id==="event-v4"?"event":id==="v4"&&current==="event"?"złote":current};
}
export function generatorLabel(tab,type){
 return GENERATORS.find(g=>g.tab===tab&&(tab!=="wynikV4"||g.id===(type==="event"?"event-v4":"v4")))?.label||"";
}
