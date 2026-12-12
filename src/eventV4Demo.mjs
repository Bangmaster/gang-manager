import {reviewEventIdentity} from './eventV4Identity.mjs';
// Synthetic fixture only: never use this helper to approve real historical records.
export function approveSyntheticIdentity(data){return {...data,identityApprovals:reviewEventIdentity(data).candidates.map(c=>({memberId:c.memberId,snapshot:c.snapshot,approved:true}))};}
export function demoFixture(){
 const start=Date.parse("2026-12-01T00:00:00Z"),day=86400000,now=start+8*day;
 const members=Array.from({length:8},(_,i)=>({id:"P"+(i+1),nazwa:"TEST "+(i+1),kragEvent:1}));
 const talieEvent=Array.from({length:7},(_,i)=>({id:"T"+(i+1),numer:i+1,nazwa:"Talia "+(i+1),nagroda_amunicja:[12000,5000,1000,1000,0,0,0][i],karty:Array.from({length:9},(_,j)=>({nazwa:"Karta "+(j+1),typ:"diamentowa"}))}));
 const posiadaneEvent={},duplikatyEvent={};
 function deck(p,t,missing){for(let j=1;j<=9;j++)if(!missing.includes(j))posiadaneEvent[p+"_T"+t+"_Karta "+j]=true}
 function gift(p,t,c){const k=p+"_T"+t+"_Karta "+c;posiadaneEvent[k]=true;duplikatyEvent[k]=true}
 for(let t=1;t<=7;t++)deck("P1",t,t===1?[1,2,3,4]:[]);
 deck("P2",1,[5]);deck("P3",1,[5]);deck("P4",2,[1,2]);
 gift("P5",1,1);gift("P6",1,2);gift("P7",1,3);gift("P8",1,4);gift("P2",1,5); // donor P2 already lacks C5: don't give it ownership
 delete posiadaneEvent["P2_T1_Karta 5"];delete duplikatyEvent["P2_T1_Karta 5"];
 gift("P1",1,5);gift("P3",2,1);gift("P4",2,2);
 // P4 is a donor for C2 only if it owns it; keep the two-card target intact.
 delete posiadaneEvent["P4_T2_Karta 2"];delete duplikatyEvent["P4_T2_Karta 2"];gift("P2",2,2);
 const walki=[2,6].map((d,j)=>({id:"war"+j,data:new Date(start+d*day).toISOString(),gracze:members.map((p,i)=>({nazwa:p.nazwa,bylNaWalce:i!==2,poziomAkt:100+i*50+j*(i===1?20:5)}))}));
 return approveSyntheticIdentity({members,eventData:{eventEpoch:"synthetic-v1",talieEvent,posiadaneEvent,duplikatyEvent},walki,seasonStart:start,now,ready:true,memberSince:Object.fromEntries(members.map(p=>[p.id,start]))});
}
