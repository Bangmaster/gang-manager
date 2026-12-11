import test from "node:test";import assert from "node:assert/strict";import {readFileSync} from "node:fs";import vm from "node:vm";
test("FCM background handler skips notification payload already displayed by SDK",async()=>{
 let handler;const shown=[];vm.runInNewContext(readFileSync(new URL("../public/firebase-messaging-sw.js",import.meta.url),"utf8"),{importScripts:()=>{},firebase:{initializeApp:()=>{},messaging:()=>({onBackgroundMessage:fn=>{handler=fn;}})},self:{registration:{showNotification:(title,opts)=>shown.push([title,opts.body])}}});
 await handler({notification:{title:"test",body:"test"}});assert.equal(shown.length,0);await handler({data:{title:"DEMO",body:"data only"}});assert.deepEqual(shown,[["DEMO","data only"]]);await handler({data:{body:"no title"}});assert.equal(shown.length,1);
});
