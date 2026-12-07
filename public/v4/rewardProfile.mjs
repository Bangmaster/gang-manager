// Versioned ordinary-collection reward model. Explicit opt-in; legacy remains default.
export const LEGACY_REWARD_MODEL='legacy-threshold-ammo-v1';
export const REWARD_V2='diamond-milestones-v2';
export const MILESTONE_AMMO_V2=Object.freeze({20:0,40:0,60:0,80:0,100:0,110:0,120:0,135:0});
export function normalizeRewardModel(value=LEGACY_REWARD_MODEL){
 if(![LEGACY_REWARD_MODEL,REWARD_V2].includes(value))throw Error('unknown reward model');
 return value;
}
export const isRewardV2=value=>normalizeRewardModel(value)===REWARD_V2;
export const crosses=(before,after,n)=>before<n&&n<=after;
export const diamondMilestone=n=>n===80||n===135;
