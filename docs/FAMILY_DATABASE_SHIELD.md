# FAMILY DATABASE SHIELD 1.0 — candidate read policy (emulator only)
Baseline main 83edebb50bc6a5b7111861c8d732be32f67a5187. Reviewed src/firebase.js, App.js, GangiView.js, WalkiView.js, TradeV4Live.jsx and API Firestore references. Candidate separate projections are NOT migrated production data or a full schema. No live probes.
## Inventory and migration requirements
| Legacy | Candidate access and migration |
|---|---|
| gang/main | shared projection of collections, roster, rounds, battles; move embedded logiPotwierdzen to owner-only audit. Preserve all UI fields via explicit field mapping; no raw document copy. |
| gang/event | shared event projection; server commands for edits/reset; preserve event epoch checks. |
| gang/historia | split summary (member streak uses history) and private operation audit; preserve history ordering and 50-item legacy semantics until recorder integration. |
| gang/online | shared presence; server binds actor UID, preserve heartbeat and logout behavior; no arbitrary nickname update. |
| gang/logi | split staff diagnostic views from private fingerprints/blocking metadata; avoid exporting raw identifiers to general views. Login checks server-side before enabling subscriptions. |
| gang/kalendarz, gang_data/taktyka | staff read projections; validated server writes; final UI access audit. |
| gang_data/chat | bounded feed, actor-derived messages; preserve old order/100 displayed and retention policy after mapping. |
| gang_data/piny | no client read/write; no old credential migration. New accounts and status separated. |
| gang_backupy | owner index/content; manual operations owner only, automated server copies independent of role. Preserve main/event pairs, special protected snapshots, cleanup policy and pre-restore safety checks. |
| gang/porownanie, gang/porownanie_sezony, gang/porownanie_sezon_* | staff read index and individual validated season doc; commands preserve archive/active distinction and stale-write checks; GANGI backup export/restore owner only per all-backup policy. |
| fcm_tokens, fcm_logi, powiadomienia | raw tokens private server-only, sanitized staff diagnostics and bounded shared feed (audience still needs review); server-generated identity and notification logs. |
## Laboratory policies
Keep existing labShared fixture; exact split-schema document names for shared/staff/owner; authenticated current active role + token version; no direct client writes even for owner; no legacy reads; deny unknown collections/paths and unbounded feed queries. Chat limit 100, notification limit 50 provisional; actual query sizes/audience must be mapped. Firebase rules grant whole-document reads; safe projection serialization and migration validation are separate, mandatory. Existing fixture permits owner role by current membership, not arbitrary supplied role.
Tests seed synthetic docs only in local Auth/Firestore emulators and exercise allowed/denied reads, writes, nested/legacy paths, actual SDK listener and bounded queries, role and membership revocation. No actual application adapters, data migration, server commands for all modules, production rules or real backup creation yet. Prior AUTH/PERMISSIONS suite retained. Must implement server commands with same-transaction identity/authorization, test projection leakage and synchronization, migration rehearsals, full application regression with actual UI and synthetic data before production. Old clients cannot continue using blocked legacy paths after cutover: coordinate version update and maintenance window, never publish these rules directly. No production changes.
