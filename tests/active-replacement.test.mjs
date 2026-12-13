import test from 'node:test';
import assert from 'node:assert/strict';
import {activeCollection,replacementAlternatives,checkedReplacement,replacementPolicy} from '../src/activeReplacement.mjs';
function fixture(kind){
 const members=[{id:'D',nazwa:'Dawca',krag:1,kragEvent:2},{id:'A',nazwa:'A',krag:2,kragEvent:1},{id:'B',nazwa:'B',krag:1,kragEvent:3},{id:'C',nazwa:'C',krag:1,kragEvent:1},{id:'E',nazwa:'E',krag:1,kragEvent:1}];
 const catalog=(prefix,event)=>Array.from({length:event?7:15},(_,i)=>({id:prefix+i,nazwa:prefix+' Talia '+i,numer:i+1,nagroda_amunicja:i===0?1000:i===1?12000:100,nagroda_amunicja_k2:i===0?2000:15000,karty:Array.from({length:9},(_,j)=>({nazwa:prefix+' Karta '+j,typ:event||j<4?'diamentowa':'złota'}))}));
 const main={czlonkowie:members,talie:catalog('O',false),posiadane:{},duplikaty:{}},event={talieEvent:catalog('E',true),posiadaneEvent:{},duplikatyEvent:{}};
 const ev=kind==='event',d=ev?event.talieEvent:main.talie,has=ev?event.posiadaneEvent:main.posiadane,dup=ev?event.duplikatyEvent:main.duplikaty,ix=kind==='złote'?4:0;
 const k=(p,i,j)=>p+'_'+d[i].id+'_'+d[i].karty[j].nazwa;
 const gift=(p,i,j)=>{has[k(p,i,j)]=true;dup[k(p,i,j)]=true;};
 const deck=(p,i,missing)=>d[i].karty.forEach((c,j)=>{if(!missing.includes(j))has[k(p,i,j)]=true;});
 gift('D',0,ix);gift('D',1,ix);gift('D',2,ix);gift('E',1,ix+1);
 deck('A',0,[ix]);deck('B',1,[ix,ix+1]);deck('C',2,[ix,ix+1]);
 const row=(od,to,i,j)=>({od,do:to,talia:d[i].nazwa,karta:d[i].karty[j].nazwa});
 const round={typWymiany:kind,wymiany:[row('Dawca','C',2,ix),row('E','B',1,ix+1)],potwierdzone:{}};
 main.aktywnaWymiana=round;
 return {main,event,round,d,k,has,dup,row,ix};
}
for(const kind of ['złote','diamentowe','event']){
 test('active type '+kind+' is independent of every selector and predicts combined closures',()=>{
  const x=fixture(kind),before=JSON.stringify(x),expected=kind==='event'?'E':'O';
  for(const selector of ['złote','diamentowe','event']){
   const ctx=activeCollection({...x.main,typWymiany:selector},x.event);
   assert.equal(ctx.kind,kind);assert.ok(ctx.talie.every(t=>t.id.startsWith(expected)));assert.equal(ctx.czlonkowie[1].krag,kind==='event'?1:2);
   const a=replacementAlternatives(ctx,x.round,0);
   const best=a[0];assert.equal(best.do,'B');assert.equal(best.zamknieTalie,true);assert.equal(best.beforeDeck,8);assert.equal(best.afterDeck,9);
   assert.ok(a.every(r=>r.karta.startsWith(expected)));assert.ok(!a.some(r=>r.do==='C'&&r.talia===x.round.wymiany[0].talia&&r.karta===x.round.wymiany[0].karta));
   if(kind!=='event'){assert.equal(best.immediate,12000);assert.ok(a.every((r,i)=>!i||(a[i-1].immediate??-1)>=(r.immediate??-1)));}
   assert.equal(checkedReplacement(x.main,x.event,x.round,{index:0,before:x.round.wymiany[0],row:best}).rows[0].do,'B');
  }
  assert.equal(JSON.stringify(x),before);
 });
}
test('loss of scheduled duplicate does not falsely close a deck; existing card and stale candidate rejected',()=>{
 const x=fixture('diamentowe'),ctx=()=>activeCollection(x.main,x.event);
 const a=replacementAlternatives(ctx(),x.round,0).find(a=>a.do==='B'&&a.talia===x.d[1].nazwa);
 x.dup[x.k('E',1,1)]=false;
 assert.equal(replacementAlternatives(ctx(),x.round,0).find(a=>a.do==='B'&&a.talia===x.d[1].nazwa).zamknieTalie,false);
 x.has[x.k('B',1,0)]=true;
 assert.throws(()=>checkedReplacement(x.main,x.event,x.round,{index:0,before:x.round.wymiany[0],row:a}),/dostępna/);
 x.round.typWymiany=undefined;assert.equal(activeCollection(x.main,x.event).valid,false);assert.deepEqual(replacementAlternatives(ctx(),x.round,0),[]);
});
test('AMMO threshold includes other pending rows, no nominal reward for unfinished decks, unknown K6 reward labelled',()=>{
 const x=fixture('złote');const b=x.main.czlonkowie.find(p=>p.id==='B');b.krag=6;
 // B owns 18 now (7 in target deck, 11 elsewhere); another pending card yields 19.
 let n=11;for(let i=3;i<15&&n;i++)for(let j=0;j<9&&n;j++,n--)x.has[x.k('B',i,j)]=true;
 const a=replacementAlternatives(activeCollection(x.main,x.event),x.round,0);
 const bAlt=a.find(r=>r.do==='B'&&r.talia===x.d[1].nazwa);
 assert.equal(bAlt.zamknieTalie,true);assert.equal(bAlt.progBonus,100);assert.equal(bAlt.immediate,null);assert.equal(bAlt.unknownReward,true);
 assert.ok(a.filter(r=>!r.zamknieTalie).every(r=>r.immediate===r.progBonus));
 x.round.replacementPolicy={receiveLimits:{B:1}};assert.ok(replacementAlternatives(activeCollection(x.main,x.event),x.round,0).every(r=>r.do!=='B'));
});

test('new legacy rounds preserve generation-time receiver and deck restrictions, zero individual limit, unlimited global default',()=>{
 const x=fixture('diamentowe'),ctx=activeCollection(x.main,x.event);
 const policy=replacementPolicy({typWymiany:'diamentowe',czlonkowie:x.main.czlonkowie.filter(p=>p.id==='A'||p.id==='B'),talie:[x.d[0]],limitKartOsoby:{B:0},maxKartNaOsobe:0});
 assert.equal(policy.maxReceived,undefined);x.round.replacementPolicy=policy;
 const a=replacementAlternatives(ctx,x.round,0);
 assert.ok(a.length);assert.ok(a.every(r=>r.do==='A'&&r.talia===x.d[0].nazwa));
 x.round.replacementPolicy={...policy,kind:'złote'};assert.deepEqual(replacementAlternatives(ctx,x.round,0),[]);
});
