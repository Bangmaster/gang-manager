// FAMILY IDENTITIES 1.0: pure read-only presentation mapping, NOT authentication.
// Asset keys are filenames, not account IDs. Never resolve a person by nickname.
export const IDENTITY_FIELD = "familyIdentityV1";
export const ASSET_ROOT = "/static/family-identities/v1";
// Transparent emblems use new immutable URLs; portraits and MVP stay on v1.
export const EMBLEM_ROOT = "/static/family-identities/v2";
// Sets added after the first release live complete in v3; v1 and v2 never change.
export const ADDED_ROOT = "/static/family-identities/v3";
export const ADDED_KEYS = Object.freeze(["martur","patros","czubak"]);
export const BASE_KEYS = Object.freeze(["arczi","b4stek","bangmasta","bubu","chupacabra","fallven","joker","kasia","kay4k","krime","krystian","ponton","sonny","szumi","tatus","trojkat71","wariacik","wolfgang","zielu"]);
export const ASSET_KEYS = Object.freeze([...BASE_KEYS,...ADDED_KEYS]);
const kinds = Object.freeze({emblem:["emblematy",128,128],portrait:["portrety",768,1024],mvp:["mvp",1280,720]});
const keys = new Set(ASSET_KEYS);
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
const object = v => v !== null && typeof v === "object" && !Array.isArray(v);
const hasControl = v => Array.from(v).some(ch => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127);
const id = v => Number.isSafeInteger(v) && v > 0 ? String(v) :
  typeof v === "string" && v.length <= 200 && v.length > 0 && v.trim() === v && !hasControl(v) ? v : null;
const validRevision = v => v === null || (typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v));
const empty = () => null;
const bundles = new Map(ASSET_KEYS.map(key => [key, Object.freeze(Object.fromEntries(
  Object.entries(kinds).map(([kind,[folder,width,height]]) => [kind,Object.freeze({src:(ADDED_KEYS.includes(key)?ADDED_ROOT:kind==="emblem"?EMBLEM_ROOT:ASSET_ROOT)+"/"+folder+"/"+key+".webp",width,height})])
))]));
// Explicit catalog preview, never a lookup of a member by nickname.
export function familyIdentityAsset(assetKey){return bundles.get(assetKey)||null;}
// ready must mean a verified, current server roster, not defaults or a cached/demo roster.
// restoreRevision must be passed explicitly: null is only the verified pre-restore epoch.
// No fallback lookup by name; null means use existing neutral UI, not another player's art.
export function createFamilyIdentityResolver({members,ready,restoreRevision} = {}) {
  if (ready !== true || !validRevision(restoreRevision) || !Array.isArray(members) ||
      members.length < 1 || members.length > 20) return empty;
  const byId = new Map(), claims = new Map();
  for (const member of members) {
    if (!object(member) || !own(member,"id") || !own(member,"nazwa") ||
        typeof member.nazwa !== "string" || !member.nazwa.trim() || /^Osoba \d+$/.test(member.nazwa)) return empty;
    const memberId = id(member.id);
    if (memberId === null || byId.has(memberId)) return empty;
    byId.set(memberId,member);
    const b = own(member,IDENTITY_FIELD) ? member[IDENTITY_FIELD] : null;
    // Even malformed/stale competing claims are ambiguous: don't render that asset.
    if (object(b) && own(b,"assetKey") && keys.has(b.assetKey))
      claims.set(b.assetKey,(claims.get(b.assetKey)||0)+1);
  }
  const resolved = new Map();
  for (const [memberId,member] of byId) {
    const b = own(member,IDENTITY_FIELD) ? member[IDENTITY_FIELD] : null;
    if (!object(b) || Object.keys(b).length !== 5 ||
        !["version","memberId","assetKey","restoreRevision","approved"].every(k=>own(b,k)) ||
        b.version !== 1 || b.approved !== true || b.memberId !== memberId ||
        b.restoreRevision !== restoreRevision || !keys.has(b.assetKey) || claims.get(b.assetKey) !== 1) continue;
    resolved.set(memberId,bundles.get(b.assetKey));
  }
  return memberId => resolved.get(id(memberId)) || null;
}
// Historical rows are deliberately unsupported here: even an exact nickname is not proof.
// A future history adapter must separately verify provenance and membership continuity.

// Use only the same verified server snapshot as the roster. A missing field is
// the pre-restore epoch; a present but malformed/null field is not evidence.
export function createFamilyIdentitySnapshotResolver(data,ready) {
  if (!object(data) || !own(data,"czlonkowie")) return empty;
  const revision = own(data,"eventImportRestoreRevision") ? data.eventImportRestoreRevision : null;
  if (own(data,"eventImportRestoreRevision") && revision === null) return empty;
  return createFamilyIdentityResolver({members:data.czlonkowie,ready,restoreRevision:revision});
}
