import React from 'react';
import {rewardFields} from '../circleRewards.mjs';
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
const rev=x=>Number.isSafeInteger(x?.revision)&&x.revision>0;
const accountRoles={admin:'Lider',deputy:'Zastępca',member:'Członek'};
const statuses={active:'Aktywne',pending:'Oczekuje na aktywację',expired:'Zaproszenie wygasło',revoked:'Unieważnione'};
const card={padding:10,border:'1px solid var(--border)',borderRadius:8,marginBottom:8,overflowWrap:'anywhere'};
const dateText=value=>{
 if(value===null||value===undefined)return 'Brak czasu';
 const ms=typeof value==='number'?value:obj(value)&&Number.isSafeInteger(value.seconds)?value.seconds*1000+Math.floor((value.nanoseconds??0)/1e6):null;
 if(ms===null||!Number.isFinite(ms)||Math.abs(ms)>8640000000000000)return 'Nieznany format czasu';
 return new Date(ms).toLocaleString('pl-PL');
};
const rowOk=x=>obj(x)&&typeof x.typ==='string'&&typeof x.kto==='string'&&typeof x.nick==='string';
export function validateRestrictedPanel(section,x){
 if(section==='accounts'){
  if(!exact(x,['rows'])||!Array.isArray(x.rows)||x.rows.length>100||new Set(x.rows.map(r=>r?.uid)).size!==x.rows.length||!x.rows.every(r=>exact(r,['uid','nick','role','status'])&&typeof r.uid==='string'&&typeof r.nick==='string'&&Object.hasOwn(accountRoles,r.role)&&Object.hasOwn(statuses,r.status)))throw Error('projection-unavailable');
  return x;
 }
 if(section==='audit'){
  if(!exact(x,['revision','views'])||!rev(x)||!exact(x.views,['roundAudit','historyAudit'])||!exact(x.views.roundAudit,['audit'])||!exact(x.views.historyAudit,['audit']))throw Error('projection-unavailable');
  const current=x.views.roundAudit.audit,history=x.views.historyAudit.audit;
  if(current!==null&&(!obj(current)||(Object.hasOwn(current,'logiPotwierdzen')&&(!obj(current.logiPotwierdzen)||!Object.values(current.logiPotwierdzen).every(rowOk)))))throw Error('projection-unavailable');
  if(history!==null&&(!Array.isArray(history)||!history.every((r,i)=>obj(r)&&r.index===i&&(!Object.hasOwn(r,'logiPotwierdzen')||(Array.isArray(r.logiPotwierdzen)&&r.logiPotwierdzen.every(rowOk))))))throw Error('projection-unavailable');
  return x;
 }
 if(section==='notifications'){
  if(!exact(x,['diagnostics','history'])||!rev(x.diagnostics)||x.history?.revision!==x.diagnostics.revision||!['diagnostics','history'].every(k=>exact(x[k],['revision','provenance','rows'])&&x[k].provenance==='legacy-unverified'&&Array.isArray(x[k].rows))||x.diagnostics.rows.length>50||x.history.rows.length>20)throw Error('projection-unavailable');
  if(!x.diagnostics.rows.every(r=>obj(r)&&Object.keys(r).every(k=>['nick','zdarzenie','timestamp','platforma','permission'].includes(k))&&typeof r.nick==='string'&&typeof r.zdarzenie==='string'&&Number.isSafeInteger(r.timestamp)&&['mobile','desktop'].includes(r.platforma)))throw Error('projection-unavailable');
  if(!x.history.rows.every(r=>exact(r,['id','data'])&&typeof r.id==='string'&&exact(r.data,['title','body','timestamp','sent','failed'])&&typeof r.data.title==='string'&&typeof r.data.body==='string'&&Number.isSafeInteger(r.data.sent)&&Number.isSafeInteger(r.data.failed)&&exact(r.data.timestamp,['seconds','nanoseconds'])))throw Error('projection-unavailable');
  return x;
 }
 throw Error('projection-unavailable');
}
function AuditRows({rows}){
 return rows.length?rows.map((r,i)=><div key={i} style={card}><strong>{r.typ}</strong><p>{r.kto} — {r.nick}</p><small>{dateText(r.czas)}</small>{Object.hasOwn(r,'przed')&&<p>Przed: {String(r.przed)}</p>}{Object.hasOwn(r,'po')&&<p>Po: {String(r.po)}</p>}</div>):<p>Brak zapisanych operacji.</p>;
}
export function RestrictedPanel({section,data}){
 if(section==='accounts')return <section><h2>Konta użytkowników – lider</h2><p>Statusy kont z nowego systemu AUTH. Lista nie oznacza składu gangu; operacje kont jeszcze niedostępne.</p>{data.rows.length===0?<p>Brak kont.</p>:data.rows.map(r=><article key={r.uid} style={card}><strong>{r.nick}</strong><p>{accountRoles[r.role]} · {statuses[r.status]}</p></article>)}</section>;
 if(section==='audit'){
  const current=data.views.roundAudit.audit,history=data.views.historyAudit.audit;
  return <section><h2>Audyt wymian – lider</h2><p>Historyczne logi aplikacji, nie dowód wysłania ani odbioru kart. Historyczne nazwy aktorów nie są zweryfikowaną tożsamością.</p><h3>Aktywna rozpiska</h3>{current===null?<p>Brak źródła audytu aktywnej rozpiski.</p>:<AuditRows rows={Object.values(current.logiPotwierdzen||{})}/>}<h3>Archiwum audytu</h3>{history===null?<p>Brak źródła historii.</p>:history.map(r=><details key={r.index} style={card}><summary>Wpis {r.index+1}{Object.hasOwn(r,'id')?' · '+r.id:''}</summary>{r.zamknietaPrzez!==undefined&&<p>Zamknął: {r.zamknietaPrzez}</p>}{r.powodZamkniecia!==undefined&&<p>Powód: {r.powodZamkniecia}</p>}<AuditRows rows={r.logiPotwierdzen||[]}/></details>)}</section>;
 }
 return <section><h2>Diagnostyka powiadomień</h2><p>Historyczne dane, nie aktualny stan dostarczania. Rejestracja i wysyłka pozostają wyłączone.</p><h3>Historia wysyłek</h3>{data.history.rows.length===0?<p>Brak zapisanych wysyłek.</p>:data.history.rows.map(({id,data:r})=><article key={id} style={card}><strong>{r.title}</strong><p>{r.body}</p><small>{dateText(r.timestamp)} · wysłane: {r.sent} · błędy: {r.failed}</small></article>)}<h3>Zdarzenia rejestracji</h3>{data.diagnostics.rows.length===0?<p>Brak zdarzeń.</p>:data.diagnostics.rows.map((r,i)=><article key={i} style={card}><strong>{r.nick}</strong><p>{r.zdarzenie} · {r.platforma}{r.permission?' · '+r.permission:''}</p><small>{dateText(r.timestamp)}</small></article>)}</section>;
}
export function AdminCatalog({collections,event}){
 const deckList=(decks)=>decks.length===0?<p>Brak talii.</p>:decks.map(t=><details key={t.id} style={card}><summary>{t.numer}. {t.nazwa||'Talia bez nazwy'} ({t.karty.length} kart)</summary>{rewardFields(t).filter(k=>Object.hasOwn(t,k)).map(k=><p key={k}>{k==='nagroda_amunicja'?'K1':'K'+k.split('_k')[1]}: {t[k]} AMMO</p>)}<p>Niepodane nagrody nie oznaczają zerowej nagrody.</p>{t.karty.map((c,i)=><p key={i}>{c.nazwa} · {c.typ}</p>)}</details>);
 return <section><h2>Członkowie i katalog – podgląd</h2><p>Kolejność składu i kręgi z zapisanych danych. Nie jest to lista uprawnień kont.</p>{collections.czlonkowie.map((p,i)=><article key={p.id} style={card}><strong>{i+1}. {p.nazwa}</strong><p>Krąg: {p.krag??1} · Event: {p.kragEvent??1}</p></article>)}<h3>Talie główne</h3>{deckList(collections.talie)}<h3>Talie EVENT</h3>{event.present?deckList(event.talieEvent):<p>Brak źródła eventu.</p>}</section>;
}
