// Synthetic fixture only; never network or storage. Adapter alias replaces transport, not UI/metrics.
let scenario="full";
export function setScenario(next){scenario=next;}
const plan=(ammo,decks=2)=>({sends:10,receivers:5,maxReceived:2,decks,circles:1,prepared:1,ammo});
const gold=Array.from({length:8},(_,i)=>({roundId:"gold-"+i,kind:"złote",seasonId:i===7?"old":"current",eventEpoch:null,publishedAt:Date.UTC(2026,11,26-i),closedAt:Date.UTC(2026,11,26-i,1),algorithm:"v4",strategy:"balanced",plan:plan(100000),final:{sends:10,confirmed:8,unknown:1},comparison:{v1:plan(80000),v4:plan(100000)}}));
const event={roundId:"event-1",kind:"event",seasonId:"current",eventEpoch:"e1",publishedAt:Date.UTC(2026,11,25),closedAt:null,algorithm:"v4",strategy:"balanced",plan:plan(null),final:null,comparison:{v1:plan(null),v4:plan(null)}};
const diamond={...gold[0],roundId:"diamond-1",kind:"diamentowe",plan:{sends:0,receivers:0,maxReceived:0,decks:0,circles:0,prepared:0,ammo:0},final:{sends:0,confirmed:0,unknown:0},comparison:null};
const missing={...gold[0],roundId:"missing-1",plan:null,final:null,comparison:null};
const recovered={...gold[0],roundId:"history-only",algorithm:null,strategy:null,plan:null,comparison:null,details:{plan:null,previewComparison:null,final:{loads:[2,2,2,2,2],logged:null,signatureChanged:null}}};
export async function exchangeAnalyticsRequest(body){
 if(body.action!=="list")throw Error("Offline only");
 if(scenario==="disabled"||scenario==="session")return {ok:false,code:scenario};
 if(scenario==="error")throw Error("Synthetic outage");
 return {ok:true,records:scenario==="empty"?[]:scenario==="missing"?[missing]:scenario==="recovery"?[recovered]:[...gold,event,diamond],seasonId:scenario==="missing"?null:"current",recovered:scenario==="recovery"?1:0,recentUntracked:scenario==="missing"?null:2,rejected:0,conflicts:0,pending:0,truncated:false};
}

