// SECURE DATA 1.2: explicit read projection, not a validator for new battle commands.
const fail=()=>{throw Error('battle-schema-review');};
const own=(o,k)=>Object.hasOwn(o,k);
const plain=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
function fields(v,allowed,required=[]){
 if(!plain(v)||Object.keys(v).some(k=>!allowed.includes(k))||required.some(k=>!own(v,k)))fail();
}
const str=v=>typeof v==='string';
const int=v=>Number.isSafeInteger(v)&&v>=0;
const id=v=>int(v)||str(v)&&v.length>0;
const bool=v=>typeof v==='boolean';
const nullable=check=>v=>v===null||check(v);
const date=v=>int(v)||str(v)&&v.trim().length>0&&Number.isFinite(Date.parse(v));
const scalar=(v,check)=>{if(!check(v))fail();return v;};
const arr=(v,fn)=>{if(!Array.isArray(v))fail();return v.map(fn);};
function optional(src,out,keys,check){for(const k of keys)if(own(src,k))out[k]=scalar(src[k],check);}
const levelNums=['poziom','poziomPierwszy','poziomDrugi','poziomAkt','poziomAktPierwszy','poziomAktDrugi'];
const rowNums=['miejsce','obrazenia','tarcze','minutTemu','aktywnoscProg',...levelNums];
const rowFlags=['poziomNiepewny','poziomRecznie','poziomAktNiepewny','poziomAktRecznie','duplikatOdczytu','konfliktOdczytu','konfliktAktywnosci','tylkoAktywnosc'];
const rowStrings=['nazwaOCR','sugestiaNicku','poziomPowod','poziomMetoda','poziomAktPowod','poziomAktMetoda'];
function reading(v){
 fields(v,['pierwszy','drugi','odczyty','powod','metoda']);
 const out={};
 optional(v,out,['pierwszy','drugi'],nullable(int));
 optional(v,out,['powod','metoda'],nullable(str));
 if(own(v,'odczyty'))out.odczyty=arr(v.odczyty,x=>scalar(x,int));
 return out;
}
function player(v){
 fields(v,['nazwa',...rowNums,...rowFlags,...rowStrings,'bylNaWalce','statusAktywnosci','poziomOdczyty','poziomAktOdczyty','poziomAktHistoriaOdczytow'],['nazwa']);
 const out={nazwa:scalar(v.nazwa,str)};
 optional(v,out,rowNums,nullable(int));
 optional(v,out,rowFlags,bool);
 optional(v,out,rowStrings,nullable(str));
 optional(v,out,['bylNaWalce'],x=>x===null||x==='U'||bool(x));
 optional(v,out,['statusAktywnosci'],x=>x===null||['mozliwa','brak_oznak','brak_danych'].includes(x));
 for(const k of ['poziomOdczyty','poziomAktOdczyty'])if(own(v,k))out[k]=arr(v[k],x=>scalar(x,int));
 if(own(v,'poziomAktHistoriaOdczytow'))out.poziomAktHistoriaOdczytow=arr(v.poziomAktHistoriaOdczytow,reading);
 return out;
}
function leagueRow(v){
 fields(v,['pozycja','nazwa','wygrane','punkty'],['nazwa']);
 const out={nazwa:scalar(v.nazwa,str)};
 optional(v,out,['pozycja','wygrane','punkty'],nullable(int));
 return out;
}
function league(v){
 fields(v,['id','nazwa','sezon','data','gangi'],['gangi']);
 const out={gangi:arr(v.gangi,leagueRow)};
 optional(v,out,['id'],id);
 optional(v,out,['nazwa','sezon'],str);
 optional(v,out,['data'],date);
 return out;
}
function battle(v){
 fields(v,['id','nazwa','data','gracze','wygrana','wazna','wersjaAktywnosci','opoznienieAktywnosci','ligSnapshots'],['gracze']);
 const out={gracze:arr(v.gracze,player)};
 optional(v,out,['id'],id);
 optional(v,out,['nazwa'],str);
 optional(v,out,['data'],date);
 optional(v,out,['wygrana'],nullable(bool));
 optional(v,out,['wazna'],bool);
 optional(v,out,['wersjaAktywnosci'],int);
 optional(v,out,['opoznienieAktywnosci'],nullable(int));
 if(own(v,'ligSnapshots'))out.ligSnapshots=arr(v.ligSnapshots,league);
 return out;
}
function season(v){
 fields(v,['sezon','data','walki'],['walki']);
 const out={walki:arr(v.walki,battle)};
 optional(v,out,['sezon'],str);
 optional(v,out,['data'],date);
 return out;
}
function aliasMap(v){
 if(!plain(v))fail();
 return Object.fromEntries(Object.entries(v).map(([k,x])=>{
  if(!/^[a-z0-9]{1,128}$/.test(k)||['constructor','prototype','__proto__'].includes(k))fail();
  fields(x,['id','nazwa'],['id','nazwa']);
  return [k,{id:scalar(x.id,id),nazwa:scalar(x.nazwa,str)}];
 }));
}
export function projectBattleCore(input){
 fields(input,['walki','walkiAliasy','archiwumWalk']);
 const current={},archive={},aliases={};
 if(own(input,'walki'))current.walki=arr(input.walki,battle);
 if(own(input,'archiwumWalk'))archive.archiwumWalk=arr(input.archiwumWalk,season);
 if(own(input,'walkiAliasy'))aliases.walkiAliasy=aliasMap(input.walkiAliasy);
 // No roster joins, sorting, deduplication, inferred attendance or reinterpretation of older records.
 return {current,archive,aliases};
}
