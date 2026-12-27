// Synthetic only. Adapter alias replaces transport; actual UI and analysis stay frozen.
let scenario="full";
export function setScenario(next){scenario=next;}
const plan=(ammo,decks=2,circles=1)=>({sends:10,receivers:5,maxReceived:2,decks,circles,prepared:1,ammo});
const loads=[2,2,2,2,2];
const targets4={players:2,cards:4,fulfilled:2,allocated:4,zeroLimits:0};
const targets1={players:2,cards:4,fulfilled:1,allocated:3,zeroLimits:0};
const scope={allowedDonors:12,allowedReceivers:15,activeEventDecks:null,eventLastRound:null};
const goldDetails={plan:{loads,scope,targets:targets4,previewTiers:null},
 previewComparison:{v1:{loads,targets:targets1,tiers:null},v4:{loads,targets:targets4,tiers:null}},
 final:{loads,signatureChanged:true,logged:{confirmations:8,reversals:0,replacements:1,removals:0}}};
const gold=Array.from({length:8},(_,i)=>({roundId:"gold-"+i,kind:"złote",seasonId:i===7?"old":"current",eventEpoch:null,publishedAt:Date.UTC(2026,11,26-i),closedAt:Date.UTC(2026,11,26-i,1),algorithm:"v4",strategy:i>=4&&i<7?"fair-play":"balanced",buildId:"synthetic-build",serverSha:"a".repeat(40),plan:plan(100000),final:{sends:10,confirmed:8,unknown:1},comparison:{v1:plan(i===4?90000:i===5?110000:i===6?100000:80000,1,2),v4:plan(100000)},details:goldDetails}));
const many=gold.slice(0,4).map(r=>({...r,comparison:{v1:{...plan(120000,3,2),prepared:2},v4:r.plan}}));
const equal=gold.slice(0,4).map(r=>({...r,comparison:{v1:r.plan,v4:r.plan},details:{...goldDetails,previewComparison:{...goldDetails.previewComparison,v1:{...goldDetails.previewComparison.v1,targets:targets4}}}}));
const event={roundId:"event-1",kind:"event",seasonId:"current",eventEpoch:"e1",publishedAt:Date.UTC(2026,11,25),closedAt:null,algorithm:"event-v4",strategy:"balanced",buildId:"synthetic-build",serverSha:"a".repeat(40),plan:plan(null,2,1),final:null,comparison:{v1:plan(null,1,0),v4:plan(null,2,1)},details:{
 plan:{loads,scope:{...scope,activeEventDecks:3,eventLastRound:false},targets:null,previewTiers:[{priority:10,count:1},{priority:5,count:1}]},
 previewComparison:{v1:{loads,targets:null,tiers:[{priority:10,count:1}]},v4:{loads,targets:null,tiers:[{priority:10,count:1},{priority:5,count:1}]}},final:null}};
const diamond={...gold[0],roundId:"diamond-1",kind:"diamentowe",plan:{sends:0,receivers:0,maxReceived:0,decks:0,circles:0,prepared:0,ammo:0},final:{sends:0,confirmed:0,unknown:0},comparison:null,details:null};
const missing={...gold[0],roundId:"missing-1",plan:null,final:null,comparison:null,details:null};
const recovered={...gold[0],roundId:"history-only",algorithm:null,strategy:null,plan:null,comparison:null,details:{plan:null,previewComparison:null,final:{loads,logged:null,signatureChanged:null}}};
const conflicts=[gold[0],{...gold[0]},gold[1],{...gold[1],kind:"diamentowe"}];
export async function exchangeAnalyticsRequest(body){
 if(body.action!=="list")throw Error("Offline only");
 if(scenario==="disabled"||scenario==="session")return {ok:false,code:scenario};
 if(scenario==="error")throw Error("Synthetic outage");
 return {ok:true,records:scenario==="empty"?[]:scenario==="missing"?[missing]:scenario==="recovery"?[recovered]:scenario==="conflict"?conflicts:scenario==="many"?many:scenario==="equal"?equal:[...gold,event,diamond],seasonId:scenario==="missing"?null:"current",recovered:scenario==="recovery"?1:0,recentUntracked:scenario==="missing"?null:2,rejected:0,conflicts:0,pending:0,truncated:false};
}
