import {ASSET_KEYS,IDENTITY_FIELD} from "../src/familyIdentities.mjs";
import {prepareWarIdentityReview,prepareLabHistoricalReview,confirmWarIdentityReview} from "../src/warIdentityLab.mjs";
export const labMember=(i,nazwa="Fixture "+i)=>({id:900001+i,nazwa,[IDENTITY_FIELD]:{version:1,approved:true,memberId:String(900001+i),assetKey:ASSET_KEYS[i],restoreRevision:null}});
export const labData=()=>({czlonkowie:[labMember(0),labMember(1),labMember(2)],walki:[],talie:[],posiadane:{},duplikaty:{}});
export const labBattle=(d,id="fixture-1")=>({id,nazwa:"Fixture war",data:"2026-12-01T18:00:00Z",wygrana:true,wazna:false,gracze:d.czlonkowie.map((m,i)=>({nazwa:m.nazwa,nazwaOCR:m.nazwa,obrazenia:1000-i*10,tarcze:i,poziom:100+i,bylNaWalce:null}))});
export const approved=(d,w,ids=d.czlonkowie.map(m=>String(m.id)))=>confirmWarIdentityReview(prepareWarIdentityReview(d,w,true),ids,true);

export const historicallyApproved=(d,w,ids=d.czlonkowie.map(m=>String(m.id)))=>confirmWarIdentityReview(prepareLabHistoricalReview(d,w,true),ids,true);
