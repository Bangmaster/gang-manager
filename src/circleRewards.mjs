// Ordinary and event circles. Technical bound protects loops and malformed imports.
export const MAX_CIRCLE=1000;
export const validCircle=n=>Number.isSafeInteger(n)&&n>=1&&n<=MAX_CIRCLE;
export const rewardKey=n=>n===1?'nagroda_amunicja':'nagroda_amunicja_k'+n;
export const validReward=n=>Number.isSafeInteger(n)&&n>=0&&n<=1000000;
export const rewardFields=t=>[...new Set([1,2,3,4,5,...Object.keys(t||{}).flatMap(k=>{const m=/^nagroda_amunicja_k([1-9][0-9]*)$/.exec(k);const n=m?Number(m[1]):0;return validCircle(n)&&n>=6?[n]:[];})])].sort((a,b)=>a-b).map(rewardKey);
export const unknownReward=(t,n,event=false)=>n>(event?3:5)&&!validReward(t[rewardKey(n)]);
export function unknownRewards(talie,members,posiadane,event=false){
 return members.flatMap(p=>Number(p.krag)>(event?3:5)?talie.filter(t=>unknownReward(t,Number(p.krag),event)&&t.karty.some(k=>!posiadane[p.id+'_'+t.id+'_'+k.nazwa])).map(t=>({player:p.nazwa,run:p.krag,deck:t.nazwa})):[]);
}
export function circleOptions(n){return [...new Set([1,2,3,4,5,6,7,Number(n),Number(n)+1].filter(validCircle))].sort((a,b)=>a-b);}
export function seasonReward(talia,krag,event=false){
 const run=Math.max(parseInt(krag)||1,1);
 if(run>(event?3:5)){const v=talia['nagroda_amunicja_k'+run];return Number.isSafeInteger(v)&&v>=0&&v<=1000000?v:0;}
 for(let i=run;i>=2;i--){const v=talia['nagroda_amunicja_k'+i];if(v!==undefined&&v!==null&&v!=='')return v;}
 return talia.nagroda_amunicja||0;
}
