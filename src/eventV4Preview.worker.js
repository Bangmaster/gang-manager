import {solveEventV4} from './eventV4Priority.mjs';
/* global globalThis */
globalThis.onmessage=({data})=>{try{globalThis.postMessage({type:'result',result:solveEventV4(data.input,{maxStates:data.maxStates,waitStreak:data.waitStreak})});}catch(e){globalThis.postMessage({type:'error',error:String(e.message||e)});}};
