import {demoFixture} from '../src/eventV4Demo.mjs';
import {membershipRosterKey} from '../src/eventV4Membership.mjs';

// Synthetic test data only. No backup from a real gang is shipped or logged.
export function syntheticBackup(){
 const d=demoFixture(),seasonId='synthetic-season',seasonStart=d.seasonStart+123,date=new Date(d.now).toISOString();
 const approvals=d.members.map(p=>({memberId:p.id,nickname:p.nazwa,since:seasonStart,seasonId,seasonStart}));
 return {wersja:'2.0',data:date,main:{czlonkowie:d.members,walki:d.walki,eventMembershipV1:{version:1,revision:'synthetic',rosterKey:membershipRosterKey(d.members),approvals}},
  event:d.eventData,gangi:{typ:'family-gangi',wersja:1,aktualny:{id:seasonId}},
  historia:{historia:JSON.stringify([{idRozpiski:'synthetic-1',data:new Date(d.seasonStart+86400000).toISOString(),typWymiany:'event',algorytm:'event-v4',eventEpoch:d.eventData.eventEpoch,seasonId,powodZamkniecia:'zamkniecie',eventPolicy:{receiverIds:d.members.map(p=>p.id)},wymiany:[{rowId:'P8',donorId:'P8',receiverId:'P2',deckId:'T2',od:'TEST 8',do:'TEST 2',karta:'Karta 1'}],potwierdzone:{'TEST 8':true},potwierdzonychCount:1,lacznieWymian:1}])}};
}
