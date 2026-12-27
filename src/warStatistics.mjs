// WALKI is the source of truth for the recorded battle view. Keep displayed
// recorded metrics separate from guarded evidence used for awards/recommendations.
import {timestamp} from "./intelligence.mjs";
import {weekKey} from "./familyV5.mjs";
import {uporzadkujWalki} from "./walkiSeason.js";
import {buildLevelReport,levelStatsFor} from "./levelProgress.mjs";
import {summarize} from "./leadership.mjs";

export function buildWarStatistics({walki,roster,ready=true,now=Date.now(),period="season",from=null,to=null}={}){
 const at=timestamp(now);
 const scope=b=>period==="week"?weekKey(b.ts)===weekKey(at):
  period==="range"?(from==null||b.ts>=from)&&(to==null||b.ts<=to):true;
 const levelReport=buildLevelReport({walki,roster,ready,now:at,includeRecorded:true,select:scope});
 const rows=uporzadkujWalki(period==="season"?walki:(Array.isArray(walki)?walki.filter(w=>{
  const ts=timestamp(w?.data);return ts!==null&&at!==null&&ts<=at&&scope({ts});
 }):[]));
 const wszyscy=recordedStats(rows,levelReport);
 const eligible=levelReport.currentPlayers.filter(p=>!p.conflict).map(p=>({id:p.id,nazwa:p.name}));
 const guarded=levelReport.reason||levelReport.unresolvedRows?null:summarize(levelReport.evidence,eligible,at);
 return {period,now:at,rows,wszyscy,byName:new Map(wszyscy.map(g=>[g.nazwa,g])),levelReport,guarded,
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
      s.historiaObr.push({ data: w.data, obr: g.obrazenia, walkaId: w.id });
      s.historiaPozyc.push({ data: w.data, walkaId: w.id, obrazenia: g.obrazenia, pozycja: 1+rankingWalki.filter(x=>x.obrazenia>g.obrazenia).length });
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
    g.levelStats=levelStatsFor(levelReport,g.nazwa);
    g.historiaPoziomow=g.levelStats.points.map(p=>({data:p.data,poziom:p.value}));
  }
  wszyscy.sort((a, b) => b.obrazeniaLacznie - a.obrazeniaLacznie);

  // Pozycja w łącznym rankingu sezonu (indeks w posortowanej liście)
  wszyscy.forEach((g, i) => { g.pozycjaSezonu = i + 1; });

  return wszyscy;
}
