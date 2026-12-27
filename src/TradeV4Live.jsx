import React,{useEffect,useMemo,useState} from 'react';
import TradeV4Preview from './TradeV4Preview';
import {signals} from './v4Safety.mjs';
import {subscribeSezonyGangow,zapiszRozpiskeV4,zapiszAutoBackup} from './firebase';
import {withProtectedOperation,measurePerformance,startProtectedBackup} from './versionGuard';
export default function TradeV4Live({data,talie,typWymiany,login,onPublished,history,historyReady,fairAdmin}){
 const [season,setSeason]=useState(null);
 useEffect(()=>subscribeSezonyGangow(s=>setSeason({id:s.aktywny,start:s.rozpoczeto??null}),()=>setSeason(null)),[]);
 // No persistent opportunity tracking; only existing, sufficiently reliable readings.
 const {signal,at}=useMemo(()=>{const at=Date.now();return {at,signal:signals(data.czlonkowie,data.walki,season?.start,at)};},[data.czlonkowie,data.walki,season]);
 const fairHistory=useMemo(()=>({history,ready:historyReady===true,season,walki:data.walki}),[history,historyReady,season,data.walki]);
 const publish=async (request,analytics)=>{
  const ok=await withProtectedOperation(()=>measurePerformance('rozpiska.v4.publikacja',()=>zapiszRozpiskeV4({...request,seasonId:season?.id??null,seasonStart:season?.start??null},login,analytics),x=>x===true));
  if(ok!==true)throw Error(typeof ok==='string'?ok:'Nie udało się opublikować rozpiski.');
  void startProtectedBackup('rozpiska.backup',()=>zapiszAutoBackup('publikacja_wymiany'),()=>window.alert('Rozpiska opublikowana, ale backup nieudany. Nie publikuj ponownie.'));
  onPublished();return 'Rozpiska opublikowana.';
 };
 return <TradeV4Preview talie={talie} czlonkowie={data.czlonkowie} posiadane={data.posiadane} duplikaty={data.duplikaty} typWymiany={typWymiany} activeExchange={data.aktywnaWymiana} signal={signal} signalAt={at} fairHistory={fairHistory} fairAdmin={fairAdmin} labEnabled={!!season} labSeasonId={season?.id??null} onPublish={season?publish:undefined}/>;
}
