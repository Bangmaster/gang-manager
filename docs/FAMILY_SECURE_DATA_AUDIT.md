# FAMILY SECURE DATA — coverage and integration audit (2026-12-08)

Baseline accepted feature/security-gate b5f44eca0253f1ccef70a6e3a231649b1232411d (317/317). MASTER_CONTEXT production header and §§49–55 reviewed, checkpoint acceptance and security docs reviewed. Production source inspection: firebase.js, App.js, index.js, GangiView, WalkiView, RaportView, HistoryExport, TradeV4Live, session controller and API/service-worker entrypoints; targeted scan of additional OCR, report, version and preview modules. This is static inventory, not live Firestore enumeration or a proof no other data exists. A broader automated source scan hit connector call limit; inspected principal storage and API paths, repeat full static scan during integration preflight.

## Storage inventory and decisions
| Legacy storage | Lab coverage / integration gap |
|---|---|
| gang/main | collection/exchange/battle core; shared fields split from staff aliases/owner audits; private source revisions and identity bindings; actual unified source and writes pending |
| gang/event | collection/exchange event core; epoch and reset commands pending |
| gang/historia | exchange history summary and owner audit; historic schema and local import pending |
| gang/online | presence core; server-derived identity and heartbeat/logout pending |
| gang/kalendarz | calendar core; staff command pending |
| gang/logi | diagnostic core; raw fingerprints/private reasons and actor-bound server events pending |
| gang_data/piny | obsolete credentials excluded; no import, no fallback; old secrets handled at cutover |
| gang_data/chat | retired, private archive; no shared feed or UI resurrection |
| gang_data/taktyka | helper reads/writes arbitrary merged map, default notatki/sojusznicy/wrogowie/plany, no confirmed active writer UI; preserve raw private backup section, do not invent schema, do not expose or delete; need explicit legacy schema/export review before deciding whether any staff projection needed |
| gang_backupy | owner index/private content, retention preview; actual creation/restore/delete and safety transaction pending |
| gang/porownanie, porownanie_sezony, porownanie_sezon_* | staff GANGI core; historical seasons/backup commands pending |
| fcm_tokens, fcm_logi, powiadomienia | private token export, staff sanitized views; server registration/re-enrollment, protected broadcast, actual delivery separate PUSH REPAIR |
| RAPORT/Dashboard/TIME MACHINE | derived data, no additional Firestore path observed; preserve report inputs, owner-only historical export; no recorder activation |
| Browser storage | gang_user legacy role/admin key untrusted; gang_historia_wymian old history auto-import is a data mutation, must not execute automatically under secure startup; preserve locally until owner-reviewed validated import with dedup/retention and confirmed commit before clearing; tracker/slot/appearance/report settings local only, scope by account or preserve export, no silent mass clearing |

Old App mounts directly in index.js; loads main/event/history before login, initializes missing main, uses browser role and writes directly. Separate SessionGate is not yet attached. Do not mount old App unchanged or keep fallback. No production rule change until complete secure app. Legacy client-side storage access and API secret handling require removal during integration; no real rule or credential probe. Existing generic fixture paths (familyShared/main/event, familyChat, familyNotifications, familyBackups, etc.) intentionally retained for old tests, NOT final schema. Final rules must remove unused broad paths, never place raw main/chat/token/backup data in generic fixture locations. No new public provider routes. Existing permission matrix grants staff card edits, but actual ordinary-member card editing needs UI/contract reconciliation before commands; no unilateral policy change.

## Concrete lab defect found and repaired
Before this audit requireActor accepted unknown roles if no specific role passed, and both requireActor and rules ignored contradictory revoked=true with active=true; login checked truthiness of active only. Added common activeMembership guard for server reads/commands and login before credential reservation and final token issue; rules also reject explicit invalid revocation, nonpositive/noninteger versions. Existing synthetic membership fixtures may omit revoked (default false for lab only); real account lifecycle sets it explicitly, final migrated schema must require explicit boolean. Tests cover valid control, malformed role, contradictory revoked, version zero, stale/invalid access and login without attempt-counter changes. No change to owner/staff/member policy, no live changes. Not claim production readiness; CI pending.

## Integration gates in order
A. Finalize canonical private source per domain, revision/transaction model across collections, rounds, battles and resets; retain historical raw fields privately and explicit migration preflight (types, orphan keys, stable IDs, nick binding collisions). Preserve old local history; tactics export review. No unbounded aggregated docs; quantify size/index/read cost and design per-domain storage, no new permanent polling.
B. Actual secure startup: mount SessionGate with actual app read-only adapter in localhost demo harness, fail closed before any legacy IO, no browser-role trust. Verified profile to original display nick; current membership, logout/listener teardown, draft/version behavior. Remove legacy fallback. Actual member/staff/owner UI tests.
C. Implement scoped commands with same-transaction current identity, role, revision and canonical/projection update. First exchange confirmation/undo and card edits; then scanner and publish/close, roster/catalog, WALKI/GANGI, event/reset/calendar/presence, diagnostics/notifications. Preserve automatic backup intent vs actual snapshot semantics; no generic field patch.
D. Owner backup/restore and migration rehearsal: atomic safety backup or verified maintenance fence, complete nested schema verification and exact counts, rollback/restore race tests, no actual deletion, owner-approved retention and cutover. GANGI append-only restore. External providers under API/upload guard and approved tests separately; PUSH REPAIR independent.
E. Final actual App regression across all modules and roles, mobile and version/update tests, old-client refusal, offline, quotas, measured free-tier cost; separate owner approval for live rules/data/production. TRUSTED RECEIPT/RECORDER remain held.

No actual data/schema proof, production code, Vercel deployments, live Firebase or dependencies changed. This checkpoint is not completion of security project.
