import test from 'node:test';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {eventAlternatives} from '../src/eventV4Alternatives.mjs';
import {eventRoundBinding} from '../src/eventV4Publication.mjs';
import {planEventLifecycle} from '../src/eventV4Lifecycle.mjs';
import {compareEventScores} from '../src/eventV4Priority.mjs';
test('dense EVENT replacement: all 1196 alternatives, ranking and pagination, bounded local runtime',()=>{
 const members=Array.from({length:20},(_,i)=>({id:'P'+i,nazwa:'Gracz '+i,kragEvent:1})),decks=Array.from({length:7},(_,i)=>({id:'T'+i,nazwa:'Talia '+i,numer:i+1,nagroda_amunicja:1000*(i+1),karty:Array.from({length:9},(_,j)=>({nazwa:'K'+j,typ:'diamentowa'}))}));
 const owned={},dup={};for(const t of decks)for(const c of t.karty){owned['P0_'+t.id+'_'+c.nazwa]=true;dup['P0_'+t.id+'_'+c.nazwa]=true;}
 const eventData={eventEpoch:'benchmark',talieEvent:decks,posiadaneEvent:owned,duplikatyEvent:dup};
 const row={rowId:'P0',donorId:'P0',receiverId:'P1',deckId:'T0',od:'Gracz 0',do:'Gracz 1',talia:'Talia 0',karta:'K0'};
 const round={eventV4Schema:1,algorytm:'event-v4',typWymiany:'event',idRozpiski:'bench',wersjaRozpiski:0,eventEpoch:'benchmark',seasonId:'S',seasonStart:1,eventPolicy:{lastRound:false,receiverIds:members.map(p=>p.id),donorIds:members.map(p=>p.id),activeDeckIds:decks.map(t=>t.id),receiveLimits:{}},eventBinding:eventRoundBinding({members,eventData}),wymiany:[row],potwierdzone:{},potwierdzoneTs:{},logiPotwierdzen:{}};
 const actor={login:'admin',rola:'admin'},args={round,row,members,eventData,actor,ready:true};
 const before=JSON.stringify(args),start=performance.now(),all=eventAlternatives({...args,limit:Infinity}),ms=performance.now()-start;
 console.log('DENSE EVENT 1196 alternatives: '+ms.toFixed(1)+' ms (Node runner; not a phone)');
 assert.equal(all.items.length,1196);assert.equal(all.more,false);assert.ok(ms<5000,'Dense list exceeded generous CI safety budget');
 const page=eventAlternatives(args);assert.deepEqual(page.items,all.items.slice(0,8));assert.equal(page.more,true);
 assert.equal(JSON.stringify(args),before);
 const scores=[0,7,100,500,1195].map(i=>planEventLifecycle({main:{czlonkowie:members,aktywnaWymiana:round},event:eventData,season:{seasonId:'S',seasonStart:1},actor,ready:true,request:{id:'bench',revision:0,action:'replace',rowId:'P0',replacement:all.items[i].replacement}}).score.vector);
 for(let i=1;i<scores.length;i++)assert.ok(compareEventScores(scores[i-1],scores[i])>=0);
});
