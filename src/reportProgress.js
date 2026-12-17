// FAMILY REPORT 2.1: read-only calculations for the new features; existing ranking stays unchanged.
import { norm } from "./raportLogika.js";

export const DAY = 86400000;
const positive = n => typeof n === "number" && Number.isFinite(n) && n > 0;
const damage = n => typeof n === "number" && Number.isFinite(n) && n >= 0;
const time = d => ((typeof d === "string" && d.trim()) || typeof d === "number" || d instanceof Date) ? new Date(d).getTime() : NaN;
const average = points => points.reduce((sum,p) => sum + p.v, 0) / points.length;

// Only rolling progress uses the archive. Keep the current season as the anchor,
// prefer its records on ID collisions, never treat an archived battle as current.
export function rollingProgressWalks(walki = [], archiwumWalk = []) {
  const current = Array.isArray(walki) ? walki : [];
  const dated = current.map(w => time(w?.data)).filter(Number.isFinite);
  if (!dated.length || !Array.isArray(archiwumWalk)) return current;
  const first = Math.min(...dated);
  const hasId = w => (typeof w?.id === "string" && w.id.trim() !== "") ||
    (typeof w?.id === "number" && Number.isFinite(w.id));
  const seen = new Set(current.filter(hasId).map(w => String(w.id)));
  const older = [];
  // Archives are appended in season order. Prefer the newer archived copy.
  for (const season of [...archiwumWalk].reverse()) {
    if (!Array.isArray(season?.walki)) continue;
    for (const w of season.walki) {
      const t = time(w?.data);
      // Without a stable ID an archived record cannot safely be deduplicated.
      if (!Number.isFinite(t) || t >= first || !hasId(w)) continue;
      const id = String(w.id);
      if (seen.has(id)) continue;
      seen.add(id);
      older.push(w);
    }
  }
  return [...current, ...older];
}

export function progressHistory(walki = [], czlonkowie = []) {
  const names = new Set(czlonkowie.map(c => c.nazwa).filter(n => typeof n === "string" && n));
  const keys = [...names].map(n => [n,norm(n)]).filter(([,k]) => k.length >= 3);
  const matchLevel = n => {
    if (names.has(n)) return n;
    const k = norm(n);
    const exact = keys.filter(([,v]) => v === k);
    if (exact.length) return exact.length === 1 ? exact[0][0] : null;
    const suffix = keys.filter(([,v]) => k.endsWith(v)).sort((a,b) => b[1].length-a[1].length);
    return suffix.length && (suffix.length === 1 || suffix[0][1].length > suffix[1][1].length) ? suffix[0][0] : null;
  };
  const levels = new Map([...names].map(n => [n,[]]));
  const damages = new Map([...names].map(n => [n,[]]));
  const seen = new Set();
  const battles = [];
  for (const w of walki || []) {
    const t = time(w?.data);
    if (!Number.isFinite(t)) continue;
    // The same battle ID must not inflate samples or attendance. Do not merge unrelated ID-less observations.
    if (w.id != null && w.id !== "") {
      const id = String(w.id);
      if (seen.has(id)) continue;
      seen.add(id);
    }
    const idx = battles.length;
    battles.push(t);
    const lv = new Map(), dm = new Map();
    for (const g of Array.isArray(w.gracze) ? w.gracze : []) {
      if (!g || typeof g.nazwa !== "string" || !g.nazwa) continue;
      const n = matchLevel(g.nazwa);
      const v = !g.poziomAktNiepewny && positive(g.poziomAkt) ? g.poziomAkt :
        !g.poziomNiepewny && positive(g.poziom) ? g.poziom : null;
      if (n && v != null && (!lv.has(n) || v > lv.get(n))) lv.set(n,v);
      // Match the existing European ranking's exact member names and max damage per battle.
      // Missing/invalid damage is not a recorded zero. Presence flags are a separate existing metric.
      if (names.has(g.nazwa) && damage(g.obrazenia) && (!dm.has(g.nazwa) || g.obrazenia > dm.get(g.nazwa))) dm.set(g.nazwa,g.obrazenia);
    }
    lv.forEach((v,n) => levels.get(n).push({t,v,idx}));
    dm.forEach((v,n) => damages.get(n).push({t,v,idx}));
  }
  battles.sort((a,b) => a-b);
  for (const map of [levels,damages]) for (const points of map.values()) points.sort((a,b) => a.t-b.t || a.idx-b.idx);
  return { levels,damages,battles,end:battles.length ? battles[battles.length-1] : null };
}

export function progressSeries(history, name, mode, days) {
  if (history.end == null) return [];
  const start = days ? history.end-days*DAY : -Infinity;
  return ((mode === "azja" ? history.levels : history.damages).get(name) || []).filter(p => p.t >= start && p.t <= history.end);
}

// Relative improvement of two equal, non-overlapping windows, anchored to the last saved battle.
// LVL requires recent boundary measurements and monotonic trusted history, not extrapolated values.
// Europe uses observed mean damage per battle (including genuine recorded zeros).
export function biggestProgress(history, mode, days) {
  const end = history.end;
  if (!days) return { reason:"season" };
  if (end == null) return { reason:"history" };
  const mid = end-days*DAY, start = mid-days*DAY;
  if (history.battles[0] > start) return { reason:"history" };
  const prevBattles = history.battles.filter(t => t >= start && t < mid).length;
  const nowBattles = history.battles.filter(t => t >= mid && t <= end).length;
  if (prevBattles < 3 || nowBattles < 3) return { reason:"history" };
  const candidates = [];
  const map = mode === "azja" ? history.levels : history.damages;
  let eligible = 0;
  for (const [name,points] of map) {
    const old = points.filter(p => p.t >= start && p.t < mid);
    const now = points.filter(p => p.t >= mid && p.t <= end);
    if (old.length < 3 || now.length < 3) continue;
    let before, after, beforeRate, afterRate, observed;
    if (mode === "azja") {
      const base = points.filter(p => p.t <= start).at(-1);
      const boundary = points.filter(p => p.t <= mid).at(-1), last = now.at(-1);
      const tolerance = Math.min(3*DAY,days*DAY/4);
      if (!base || start-base.t > tolerance || mid-boundary.t > tolerance || end-last.t > tolerance) continue;
      const segment = points.filter(p => p.t >= base.t && p.t <= last.t);
      if (segment.some((p,i) => i && p.v < segment[i-1].v)) continue;
      before = boundary.v-base.v;
      after = last.v-boundary.v;
      if (before < 10 || boundary.t <= base.t || last.t <= boundary.t) continue;
      beforeRate = before/((boundary.t-base.t)/DAY);
      afterRate = after/((last.t-boundary.t)/DAY);
      observed = { start:base.t, mid:boundary.t, end:last.t };
    } else {
      if (old.length < prevBattles/2 || now.length < nowBattles/2) continue;
      before = average(old);
      after = average(now);
      if (before < 1) continue;
      beforeRate = before; afterRate = after;
    }
    eligible++;
    if (afterRate > beforeRate) {
      const change = (afterRate-beforeRate)/beforeRate*100;
      if (Number.isFinite(change) && change >= 0.5) candidates.push({name,before,after,beforeRate,afterRate,change,start,mid,end,observed});
    }
  }
  candidates.sort((a,b) => b.change-a.change || (b.after-b.before)-(a.after-a.before) || a.name.localeCompare(b.name,"pl"));
  return candidates.length ? { winner:candidates[0] } : { reason:eligible ? "no-improvement" : "samples" };
}
