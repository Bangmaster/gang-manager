// WALKI is the source of truth for the recorded battle view. Keep displayed
// recorded metrics separate from guarded evidence used for awards/recommendations.
import {timestamp} from "./intelligence.mjs";
import {weekKey} from "./warWeek.mjs";
import {uporzadkujWalki} from "./walkiSeason.js";
import {buildLevelReport,levelStatsFor} from "./levelProgress.mjs";
import {summarize,verifiedBattles} from "./leadership.mjs";
export const recordedDamage=g=>!g.tylkoAktywnosc&&Number.isFinite(g.obrazenia)&&g.obrazenia>=0;
// TOP 3 places in single battles. Zero damage never earns a place, ties share one.
export const topThreeCount=g=>g.damageSamples?g.historiaPozyc.filter(h=>h.pozycja<=3&&h.obrazenia>0).length:null;

export function buildWarStatistics({walki,roster,ready=true,now=Date.now(),period="season",from=null,to=null}={}){
 const at=timestamp(now);
 const scope=b=>period==="week"?weekKey(b.ts)===weekKey(at):
  period==="range"?(from==null||b.ts>=from)&&(to==null||b.ts<=to):true;
 const levelReport=buildLevelReport({walki,roster,ready,now:at,includeRecorded:true,select:scope});
 const sourceRows=verifiedBattles(walki,at).rows.filter(scope).map(b=>b.w);
 const rawById=new Map(sourceRows.map(w=>[String(w.id),w]));
 const rows=uporzadkujWalki(sourceRows).map(w=>{
  const raw=rawById.get(String(w.id)),known=new Map();
  for(const g of raw.gracze)if(recordedDamage(g??{})&&(!known.has(g.nazwa)||known.get(g.nazwa)<g.obrazenia))known.set(g.nazwa,g.obrazenia);
  return {...w,gracze:w.gracze.map(g=>({...g,damageKnown:known.has(g.nazwa),obrazenia:known.get(g.nazwa)??0}))};
 });
 const wszyscy=recordedStats(rows,levelReport);
 const eligible=levelReport.currentPlayers.filter(p=>!p.conflict).map(p=>({id:p.id,nazwa:p.name}));
 const usable=!levelReport.reason&&!levelReport.unresolvedRows;
 const guarded=usable?summarize(levelReport.evidence,eligible,at):null;
 const recorded=!levelReport.reason?summarize(levelReport.evidence,eligible,at,{independentAttendance:true,damageOk:recordedDamage}):null;
 return {period,now:at,rows,wszyscy,byName:new Map(wszyscy.map(g=>[g.nazwa,g])),levelReport,guarded,recorded,
  source:{walki,roster,ready,from,to}};
}

// A supplied season snapshot must be from the same data/roster/readiness/range.
// The timestamp is anchored to the snapshot; a caller needing a new anchor rebuilds it.
export function resolveWarStatistics(statistics,options){
 const {walki,roster,ready=true,period="season",from=null,to=null}=options;
 const src=statistics?.source;
 if(src&&statistics.period===period&&src.walki===walki&&src.roster===roster&&src.ready===ready&&src.from===from&&src.to===to)return statistics;
 return buildWarStatistics(options);
}

function recordedStats(walki,levelReport){
  const statystyki = Object.create(null);
  walki.forEach(w => {
    // Deduplikuj graczy w ramach jednej walki (mogą być na 2 screenach)
    const graczeWWalce = Object.create(null);
    w.gracze.forEach(g => {
      if (!graczeWWalce[g.nazwa] || g.obrazenia > graczeWWalce[g.nazwa].obrazenia) {
        graczeWWalce[g.nazwa] = g;
      }
    });

    const rankingWalki = Object.values(graczeWWalce).sort((a,b)=>b.obrazenia-a.obrazenia);
    rankingWalki.forEach(g => {
      if (!statystyki[g.nazwa]) {
        statystyki[g.nazwa] = {
          nazwa: g.nazwa,
          obrazeniaLacznie: 0,
          tarczeLacznie: 0,
          uczestnictwa: 0,
          damageSamples: 0,
          miejsca: [],
          historiaObr: [],
          historiaPozyc: [], // pozycja w rankingu per walka
        };
      }
      const s = statystyki[g.nazwa];
      s.obrazeniaLacznie += g.obrazenia;
      s.tarczeLacznie += g.tarcze;
      s.uczestnictwa++;
      s.miejsca.push(g.miejsce || 99);
      if(g.damageKnown){
       s.damageSamples++;
       s.historiaObr.push({ data: w.data, obr: g.obrazenia, walkaId: w.id });
       s.historiaPozyc.push({ data: w.data, walkaId: w.id, obrazenia: g.obrazenia, pozycja: 1+rankingWalki.filter(x=>x.damageKnown&&x.obrazenia>g.obrazenia).length });
      }
      if(g.statusAktywnosci==="mozliwa")s.aktywnoscWProgu=(s.aktywnoscWProgu||0)+1;
      if(g.statusAktywnosci==="brak_oznak")s.aktywnoscPozaProgiem=(s.aktywnoscPozaProgiem||0)+1;
      // Obecność jest oddzielnym wskaźnikiem.
      if(g.bylNaWalce===true)s.obecnosciLacznie=(s.obecnosciLacznie||0)+1;
      else if(g.bylNaWalce===false)s.nieobecnosciLacznie=(s.nieobecnosciLacznie||0)+1;
      else if(g.bylNaWalce==="U")s.usprawiedliwieniaLacznie=(s.usprawiedliwieniaLacznie||0)+1;
      s.maObecnoscDane=!!(s.obecnosciLacznie||s.nieobecnosciLacznie||s.usprawiedliwieniaLacznie);
    });
  });

  const wszyscy = Object.values(statystyki);
  for(const g of wszyscy){
    g.damageTotal=g.damageSamples?g.obrazeniaLacznie:null;
    g.levelStats=levelStatsFor(levelReport,g.nazwa);
    g.historiaPoziomow=g.levelStats.points.map(p=>({data:p.data,poziom:p.value}));
  }
  wszyscy.sort((a, b) => (b.damageTotal??-1) - (a.damageTotal??-1));

  // Pozycja w łącznym rankingu sezonu (indeks w posortowanej liście)
  wszyscy.forEach((g, i) => { g.pozycjaSezonu = i + 1; });

  return wszyscy;
}
