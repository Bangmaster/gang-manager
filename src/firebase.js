import {WAR_STRATEGY_FIELD,emptyWarStrategy,planWarStrategyChange} from "./warStrategy.mjs";
import {bylyCzlonekOk} from "./walkiQuality.js";
import {czytajLige,planImport,planPowiazania} from "./liga.mjs";
import { initializeApp } from "firebase/app";
import {validateSmartWrites,verifyMainImportServer} from "./smartImport.mjs";
import {repairDeadline,repairContext,createImportRepairSessions,planImportRepair} from "./smartImportRepair.mjs";
import {planEventImport,selectEventImport,eventImportManifest,assertEventImportManifest,verifyEventImportServer} from "./smartImportEvent.mjs";
import {applyAttendancePatches} from "./walkiAttendance.mjs";
import {createIdentityWriteAdapter,identityFeatureMode,identityWriterTarget} from "./identityWriteAdapter.mjs";
import {ordinaryRoundMeta} from "./ordinaryFairHistory.mjs";
import {captureExchangeAfterCommit,finalizeExchangeAfterCommit} from "./exchangeIntelligenceCapture.mjs";
import {WAR_IDENTITY_FIELD,preserveRosterIdentities,rosterIdentityChanged,pruneIdentityEvidence,stripRestoredIdentities} from "./identityLifecycle.mjs";
import {validCircle,rewardFields} from "./circleRewards.mjs";
import {zmienDecyzjeNickow} from "./gangiLogika.js";
import {publicationPayload,signals} from "./v4Safety.mjs";
import {readCalendar,readCalendarMeta,mutateCalendarState,calendarPublication,publicationType,publicationTiming,isCalendarLeader} from "./calendarEvents.mjs";
import {MEMBERSHIP_FIELD,planMembershipChange,planMembershipRosterChange,restoredMembership,emptyMembership} from "./eventV4Membership.mjs";
import {planEventPublication,isGuardedEventPlan} from "./eventV4Publication.mjs";
import {planEventLifecycle,guardEventRestore} from "./eventV4Lifecycle.mjs";
import {checkedReplacement} from "./activeReplacement.mjs";
import { getMessaging, getToken, onMessage } from "firebase/messaging";
import { connectFirestoreEmulator as connectIdentityEmulator, getFirestore, doc, setDoc, onSnapshot, getDoc, updateDoc, deleteField, arrayUnion, collection, addDoc, getDocs, query, orderBy, limit as firestoreLimit, deleteDoc, FieldPath, writeBatch, runTransaction, getDocFromServer, getDocFromCache, serverTimestamp } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBFkrpSF7BX4VNbbNRPYg5I30T0OZmODbs",
  authDomain: "gang-wymiana.firebaseapp.com",
  projectId: "gang-wymiana",
  storageBucket: "gang-wymiana.firebasestorage.app",
  messagingSenderId: "563645431220",
  appId: "1:563645431220:web:f5a98aff554858737dc6e1"
};

// Explicit local-only build. Never point an IDENTITIES test at the real database.
const identityLocalBuild=process.env.REACT_APP_FAMILY_IDENTITIES_EMULATOR==="1";
const identityReleaseRequested=process.env.REACT_APP_FAMILY_IDENTITIES_RELEASE==="1";
if(identityLocalBuild&&identityReleaseRequested)throw Error("Nie łącz trybu testowego z wydaniem IDENTITIES.");
if(identityLocalBuild&&(typeof window==="undefined"||!["127.0.0.1","localhost"].includes(window.location.hostname)))throw Error("IDENTITIES test requires a local browser.");
const app = initializeApp(identityLocalBuild?{projectId:"demo-family-scanner",apiKey:"fake-key",appId:"1:123:web:test"}:firebaseConfig);
export const db = getFirestore(app);
if(identityLocalBuild)connectIdentityEmulator(db,"127.0.0.1",8080);
export const identityEmulatorActive=identityLocalBuild;
const identityMode=identityFeatureMode(identityEmulatorActive,identityReleaseRequested,process.env.NODE_ENV==="production");
export const identityFeatureEnabled=identityMode!=="off";

// The release flag is deliberately OFF by default. Do not set it or deploy until
// the ordinary feature's permitted scope and explicit owner release approval are confirmed.
// Same existing Firebase client and transaction, no new authority or credential.
export function createIdentityAppWriter(getContext){
  if(!identityWriterTarget(identityMode,db.app.options.projectId,firebaseConfig.projectId))return null;
  return createIdentityWriteAdapter({getContext,transaction:async planner=>{
    const fresh=await getDocFromServer(GANG_DOC);
    if(!fresh.exists()||fresh.metadata.fromCache||fresh.metadata.hasPendingWrites)throw Error("Brak aktualnych danych IDENTITIES.");
    return runTransaction(db,async tx=>{
      const snap=await tx.get(GANG_DOC);if(!snap.exists())throw Error("Brak danych gangu.");
      const p=await planner(snap.data());
      if(p.fields)tx.update(GANG_DOC,{...p.fields,...(p.removeWarEvidence?{[WAR_IDENTITY_FIELD]:deleteField()}:{})});
      return p.status;
    });
  }});
}

// === FCM — PUSH NOTYFIKACJE ===
let messagingInstance = null;
export function getMessagingInstance() {
  if(identityEmulatorActive)return null;
  if (!messagingInstance) {
    try { messagingInstance = getMessaging(app); } catch(e) { return null; }
  }
  return messagingInstance;
}

// VAPID key z Firebase Console → Project Settings → Cloud Messaging → Web Push certificates
// ZMIEŃ TO na swój klucz VAPID!
const VAPID_KEY = "BLF-0G9vBBjxVGimdfVxpBbEfnKME4uEQOc-m7seb5iTH2X3rQNcvE91aU89iudXAk_4u2V2zQW-YtYpXHpf_48";

// Rejestruj token FCM dla tego urządzenia i zapisz do Firestore
// Pomocnicza funkcja do zapisu logów FCM do Firestore (diagnostyka)
async function zapiszLogFCM(nick, zdarzenie, dane = {}) {
  try {
    const logiCol = collection(db, "fcm_logi");
    await addDoc(logiCol, {
      nick: nick || "nieznany",
      zdarzenie,
      dane,
      timestamp: Date.now(),
      userAgent: navigator.userAgent,
      platforma: /Android|iPhone|iPad/i.test(navigator.userAgent) ? "mobile" : "desktop",
    });
  } catch(e) { /* nie blokuj głównej logiki jeśli log się nie zapisze */ }
}

export async function registerFCMToken(nick) {
  try {
    // Sprawdź VAPID key
    if (!VAPID_KEY || VAPID_KEY.includes("WKLEJ")) {
      console.error("FCM: Brak VAPID key! Ustaw go w firebase.js");
      throw new Error("Brak VAPID key");
    }

    const messaging = getMessagingInstance();
    if (!messaging) {
      await zapiszLogFCM(nick, "BŁĄD_MESSAGING_NIEDOSTĘPNY");
      throw new Error("Messaging niedostępny");
    }

    // Sprawdź pozwolenie
    const permission = await Notification.requestPermission();
    await zapiszLogFCM(nick, "PERMISSION", { permission });
    if (permission !== "granted") return null;

    // Zarejestruj FCM service worker i przypnij token do tej konkretnej rejestracji
    // (NIE używamy navigator.serviceWorker.ready — może zwrócić domyślny CRA SW!)
    if (!("serviceWorker" in navigator)) {
      await zapiszLogFCM(nick, "BŁĄD_BRAK_SW");
      throw new Error("Service Worker niedostępny");
    }
    const swReg = await navigator.serviceWorker.register("/firebase-messaging-sw.js");
    await zapiszLogFCM(nick, "SW_ZAREJESTROWANY", {
      scope: swReg.scope,
      active: !!swReg.active,
      installing: !!swReg.installing,
      waiting: !!swReg.waiting,
    });

    // Poczekaj aż SW będzie aktywny
    await new Promise(resolve => {
      if (swReg.active) { resolve(); return; }
      const sw = swReg.installing || swReg.waiting;
      if (sw) {
        sw.addEventListener("statechange", e => { if (e.target.state === "activated") resolve(); });
      } else {
        swReg.addEventListener("updatefound", () => {
          swReg.installing.addEventListener("statechange", e => { if (e.target.state === "activated") resolve(); });
        });
      }
      setTimeout(resolve, 3000); // safety timeout
    });

    await zapiszLogFCM(nick, "SW_AKTYWNY", { activeScriptURL: swReg.active?.scriptURL });

    // Pobierz token przypisany do FCM SW (nie CRA SW)
    const token = await getToken(messaging, {
      vapidKey: VAPID_KEY,
      serviceWorkerRegistration: swReg,
    });
    if (!token) {
      await zapiszLogFCM(nick, "BŁĄD_BRAK_TOKENU");
      throw new Error("Nie udało się pobrać tokenu FCM");
    }

    await zapiszLogFCM(nick, "TOKEN_POBRANY", { tokenPrefix: token.substring(0, 20) + "..." });

    // Zapisz token w Firestore — osobny dokument per urządzenie (fingerprint)
    // żeby laptop i telefon dostawały powiadomienia niezależnie
    const fp = getFingerprint();
    const docId = nick.replace(/[^a-zA-Z0-9]/g, "_") + "_" + fp;
    const tokenDoc = doc(db, "fcm_tokens", docId);
    await setDoc(tokenDoc, {
      token,
      nick,
      fingerprint: fp,
      timestamp: Date.now(),
      userAgent: navigator.userAgent,
    });

    await zapiszLogFCM(nick, "REJESTRACJA_OK");
    return token;
  } catch(e) {
    await zapiszLogFCM(nick, "BŁĄD_REJESTRACJI", { error: e.message });
    console.error("Błąd rejestracji FCM:", e.message);
    throw e;
  }
}

// Usuń token FCM (wylogowanie)
export async function unregisterFCMToken(nick) {
  try {
    const fp = getFingerprint();
    const docId = nick.replace(/[^a-zA-Z0-9]/g, "_") + "_" + fp;
    const tokenDoc = doc(db, "fcm_tokens", docId);
    await deleteDoc(tokenDoc);
  } catch(e) { console.error(e); }
}

// Słuchaj powiadomień gdy apka jest otwarta
export function onForegroundMessage(callback) {
  const messaging = getMessagingInstance();
  if (!messaging) return () => {};
  return onMessage(messaging, callback);
}

// Historia powiadomień admina
export function subscribePowiadomienia(callback) {
  const col = collection(db, "powiadomienia");
  const q = query(col, orderBy("timestamp", "desc"), firestoreLimit(20));
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map(d => ({ id: d.id, ...d.data() })));
  });
}

const GANG_DOC = doc(db, "gang", "main");
const ONLINE_DOC = doc(db, "gang", "online");
const KALENDARZ_DOC = doc(db, "gang", "kalendarz"); // osobny dokument dla kalendarza
const EVENT_DOC = doc(db, "gang", "event"); // osobny dokument dla danych eventowych
const LIGA_DOC = doc(db, "gang", "liga"); // LIGA 1.0: osobno od głównych danych i walk

// === OCHRONA PRZED NADPISANIEM (rewizje pól) ===
// Każde pole zapisywane w całości (talie, członkowie, walki...) ma numer rewizji w polu `_rev`.
// Zapis przechodzi tylko wtedy, gdy nikt inny nie zmienił tego pola od ostatniej synchronizacji
// tej przeglądarki — w przeciwnym razie zwracamy "konflikt" zamiast po cichu nadpisać cudze zmiany.
const znaneRewizje = {}; // "klucz_dokumentu/pole" -> ostatnia znana rewizja

function zapamietajRewizje(prefix, dane) {
  const rev = dane && dane._rev;
  if (!rev) return;
  Object.keys(rev).forEach(pole => {
    const k = `${prefix}/${pole}`;
    if ((rev[pole] || 0) > (znaneRewizje[k] || 0)) znaneRewizje[k] = rev[pole];
  });
}

async function zapiszPoleZRewizja(docRef, prefix, pole, wartosc) {
  // Szybki zapis bez transakcji i bez blokowania (jak w starszych wersjach).
  // Zapisuje tylko zmienione pole — nic nie pobiera z serwera.
  await setDoc(docRef, { [pole]: wartosc }, { merge: true });
  return true;
}

// === EVENT ===
export async function loadEventData() {
  try {
    const snap = await getDoc(EVENT_DOC);
    if (snap.exists()) return snap.data();
    return null;
  } catch(e) {
    console.error("Błąd ładowania danych eventu:", e);
    throw e;
  }
}

export async function saveEventData(data) {
  try {
    await setDoc(EVENT_DOC, data, { merge: true });
    return true;
  } catch(e) {
    console.error("Błąd zapisu eventu:", e);
    return false;
  }
}

export async function setEventCardField(typ, key, value, oczekiwanyEvent) {
  try {
    const fieldPath = new FieldPath(typ, key);
    if (oczekiwanyEvent !== undefined) {
      return await runTransaction(db,async tx=>{
        const snap=await tx.get(EVENT_DOC);
        if(!snap.exists()||epokaEventu(snap.data())!==oczekiwanyEvent)return false;
        tx.update(EVENT_DOC,fieldPath,value===null?deleteField():value);
        return true;
      });
    }
    if (value === null) {
      await updateDoc(EVENT_DOC, fieldPath, deleteField());
    } else {
      await updateDoc(EVENT_DOC, fieldPath, value);
    }
    return true;
  } catch(e) {
    console.error("Błąd ustawienia karty eventowej:", e);
    return false;
  }
}

export async function setEventStructure(pole, wartosc, oczekiwanyEvent, przed) {
  try {
    if(oczekiwanyEvent!==undefined){
      return await runTransaction(db,async tx=>{
        const snap=await tx.get(EVENT_DOC),d=snap.data()||{};
        if(epokaEventu(d)!==oczekiwanyEvent||(przed!==undefined&&rowSignature(d[pole]||[])!==rowSignature(przed)))return "konflikt";
        tx.set(EVENT_DOC,{[pole]:wartosc},{merge:true});
        return true;
      });
    }
    return await zapiszPoleZRewizja(EVENT_DOC, "event", pole, wartosc);
  } catch(e) {
    console.error("Błąd zapisu struktury eventu:", e);
    return false;
  }
}

// Optional metadata-aware path for the existing EVENT listener; no extra listener/read.
export function subscribeEventData(callback,onUnavailable) {
  const receive=snap=>{
    if(snap.exists()) {
      zapamietajRewizje("event",snap.data());
      callback(snap.data(),{ready:!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites});
    } else {
      callback(null,{ready:false});
      onUnavailable?.();
    }
  };
  const error=err=>{console.error("Błąd subskrypcji eventu:",err);onUnavailable?.();};
  return onUnavailable?onSnapshot(EVENT_DOC,{includeMetadataChanges:true},receive,error):onSnapshot(EVENT_DOC,receive,error);
}

// === KALENDARZ ===
// Calendar mutations read the current document, not a stale UI snapshot.
// Local roles are the existing application roles, not Firebase authentication.
function previousCalendarTiming(plan){
 const publication=logiRozpiski(plan).find(l=>l.typ==="publikacja"&&Number.isFinite(l.czas)&&l.czas>0);
 return publication&&plan?.idRozpiski?{planId:plan.idRozpiski,...publicationTiming(publication.czas)}:null;
}
export async function zmienKalendarz(request,role) {
  if(!isCalendarLeader(role))throw Error("Brak uprawnień do kalendarza.");
  return runTransaction(db,async tx=>{
    const snap=await tx.get(KALENDARZ_DOC),data=snap.data();
    const events=readCalendar(data?.eventy),meta=readCalendarMeta(data?.calendarMeta);
    const original=events[request?.fromDay]?.find(e=>e.id===request?.id);
    let legacyCycle;
    // A legacy auto entry had no 21:00 cycle. Recover it only from a matching
    // active plan's publication log; historical date corrections can be manual.
    if(original?.source==="publication"&&!original.cycleDay&&role==="admin"){
      const main=await tx.get(GANG_DOC),previous=previousCalendarTiming(main.data()?.aktywnaWymiana);
      if(previous?.planId===original.planId)legacyCycle=previous.cycleDay;
    }
    const next=mutateCalendarState(events,meta,request,role,legacyCycle),write={};
    if(next.events!==events)write.eventy=JSON.stringify(next.events);
    if(next.meta!==meta)write.calendarMeta=JSON.stringify(next.meta);
    if(Object.keys(write).length)tx.set(KALENDARZ_DOC,write,{merge:true});
    return true;
  });
}
export function subscribeKalendarz(callback,onError) {
  return onSnapshot(KALENDARZ_DOC,{includeMetadataChanges:true},snap=>{
    try{const data=snap.data();callback(readCalendar(data?.eventy),!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites,readCalendarMeta(data?.calendarMeta));}
    catch(e){onError?.(e);}
  },err=>onError?.(err));
}
// LIGA 1.0. Read only while WALKI or COMMAND is open; written only after an administrator's review.
export function subscribeLiga(callback,onError) {
  return onSnapshot(LIGA_DOC,{includeMetadataChanges:true},snap=>{
    try{callback(czytajLige(snap.data()),!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites);}
    catch(e){onError?.(e);}
  },err=>onError?.(err));
}
export async function zapiszLige(request,role) {
  if(!isCalendarLeader(role))throw Error("Brak uprawnień do Ligi.");
  return runTransaction(db,async tx=>{
    const snap=await tx.get(LIGA_DOC);
    tx.set(LIGA_DOC,request?.akcja?planPowiazania(snap.data(),request):planImport(snap.data(),request,Date.now()));
    return true;
  });
}
// Plan the calendar write before staging any other transaction writes.
async function planCalendarPublication(tx,kind,timing,planId,activePlan){
  if(!publicationType(kind))return null;
  const snap=await tx.get(KALENDARZ_DOC),data=snap.data(),events=readCalendar(data?.eventy);
  const next=calendarPublication(events,{kind,...timing,planId,previous:previousCalendarTiming(activePlan)},readCalendarMeta(data?.calendarMeta));
  return next===events?null:next;
}
function stageCalendarPublication(tx,next){
  if(next)tx.set(KALENDARZ_DOC,{eventy:JSON.stringify(next)},{merge:true});
}

export async function loadGangData() {
  try {
    const snap = await getDoc(GANG_DOC);
    if (snap.exists()) return snap.data();
    return null; // dokument naprawdę nie istnieje
  } catch (e) {
    console.error("Błąd ładowania:", e);
    // WAŻNE: rzuć błąd dalej — nie zwracaj null bo apka pomyśli że bazy nie ma
    // i nadpisze dane domyślnymi!
    throw e;
  }
}

// Zapisuje cały obiekt (do inicjalizacji)
export async function saveGangData(data) {
  try {
    // Initialization only: never replace an existing roster after a stale missing read.
    return await runTransaction(db,async tx=>{const snap=await tx.get(GANG_DOC);if(snap.exists())return false;tx.set(GANG_DOC,stripRestoredIdentities(data));return true;});
  } catch (e) {
    console.error("Błąd zapisu:", e);
    return false;
  }
}

// === SYSTEM PIN ===
const PINY_DOC = doc(db, "gang_data", "piny");

// Hash PIN przez Web Crypto (SHA-256)
export async function hashPin(pin) {
  const encoder = new TextEncoder();
  const data = encoder.encode("FAMILY_GANG_" + pin); // salt
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, "0")).join("");
}

// Zapisz PIN dla nicka
export async function zapiszPin(nick, pin) {
  try {
    const hash = await hashPin(pin);
    await setDoc(PINY_DOC, { [nick]: hash }, { merge: true });
    return true;
  } catch(e) { console.error(e); return false; }
}

// Sprawdź PIN
export async function sprawdzPin(nick, pin) {
  try {
    const snap = await getDoc(PINY_DOC);
    if (!snap.exists()) return false;
    const hash = await hashPin(pin);
    return snap.data()[nick] === hash;
  } catch(e) { return false; }
}

// Sprawdź czy nick ma PIN
export async function maPin(nick) {
  try {
    const snap = await getDoc(PINY_DOC);
    if (!snap.exists()) return false;
    return !!snap.data()[nick];
  } catch(e) { return false; }
}

// Resetuj PIN (admin) - null = brak PINu
export async function resetujPin(nick) {
  try {
    await updateDoc(PINY_DOC, { [nick]: deleteField() });
    return true;
  } catch(e) { console.error(e); return false; }
}

// Pobierz listę nicków z PINem
export async function pobierzStatusyPinow() {
  try {
    const snap = await getDoc(PINY_DOC);
    if (!snap.exists()) return {};
    const data = snap.data();
    // Zwróć tylko info czy mają PIN (nie hashe!)
    return Object.fromEntries(Object.keys(data).map(k => [k, true]));
  } catch(e) { return {}; }
}

// === AUTO-BACKUP ===
const BACKUP_COL = "gang_backupy";
const MAX_BACKUPOW = 10; // trzymamy max 10 snapshotów

// Sprawdź czy dane wyglądają jak domyślne (guard przed nadpisaniem)
function czyDomyslneDane(data) {
  if (!data?.czlonkowie) return false;
  const domyslne = data.czlonkowie.filter(c =>
    c.nazwa && c.nazwa.match(/^Osoba \d+$/)
  );
  // Jeśli ponad połowa członków ma domyślne nazwy = podejrzane
  return domyslne.length > (data.czlonkowie.length / 2);
}

// Zapisz snapshot do kolekcji backupów
export async function zapiszAutoBackup(powod = "auto") {
  const backupRef = doc(collection(db, BACKUP_COL));
  const eventRef = doc(db, BACKUP_COL, backupRef.id + "_event");
  const timestamp = Date.now();
  try {
    await runTransaction(db, async tx => {
      // All reads remain inside the same transaction, before any write.
      const sections = powod === "przed_przywracaniem"
        ? [["historia", HISTORIA_DOC], ["kalendarz", KALENDARZ_DOC], ["taktyka", TAKTYKA_DOC], ["chat", CHAT_DOC], ["liga", LIGA_DOC]]
        : [];
      const [main, event, ...extraSnaps] = await Promise.all(
        [GANG_DOC, EVENT_DOC, ...sections.map(([, ref]) => ref)].map(ref => tx.get(ref))
      );
      const mainData = main.exists() ? main.data() : null;
      if (!mainData || czyDomyslneDane(mainData)) throw new Error("Brak wiarygodnych danych głównych.");
      const extra = sections.flatMap(([key], i) => extraSnaps[i].exists()
        ? [{key, value: extraSnaps[i].data(), ref: doc(db, BACKUP_COL, backupRef.id + "_" + key)}]
        : []);
      tx.set(backupRef, { timestamp, powod, data: new Date(timestamp).toLocaleString("pl-PL"), main: mainData, eventBackupId: event.exists() ? eventRef.id : null, extraBackupIds: Object.fromEntries(extra.map(x => [x.key, x.ref.id])) });
      if (event.exists()) tx.set(eventRef, { timestamp, kind: "event", event: event.data() });
      for (const x of extra) tx.set(x.ref, {timestamp, kind: "event", section: x.value});
    });
  } catch (e) {
    console.error("Błąd auto-backupu:", e);
    return false;
  }
  await cleanupAutoBackups();
  return true;
}

// Retain the existing bounded ordinary snapshot pool, including round backups.
async function cleanupAutoBackups(){
  // Zachowaj kopie sprzed importu i przywracania; zwykłe kopie usuwaj parami.
  try {
    const q = query(collection(db, BACKUP_COL), orderBy("timestamp", "desc"));
    const wszystkie = await getDocs(q);
    // Inspect only metadata; avoid decoding every nested main/event payload again.
    const expired = wszystkie.docs.filter(d => d.get("kind") !== "event" && !["przed_importem_skanu", "przed_importem_skanu_event", "przed_przywracaniem"].includes(d.get("powod"))).slice(MAX_BACKUPOW);
    const deletePairs = async pairs => {
      const batch = writeBatch(db);
      for (const old of pairs) {
        batch.delete(old.ref);
        const eventId = old.get("eventBackupId");
        if (eventId) batch.delete(doc(db, BACKUP_COL, eventId));
        for(const [key,id] of Object.entries(old.get("extraBackupIds")||{})){
          if(["historia","kalendarz","taktyka","chat","liga"].includes(key)&&id===old.id+"_"+key)batch.delete(doc(db,BACKUP_COL,id));
        }
      }
      await batch.commit();
    };
    // Small groups stay well below the Firestore batch limit; retain atomic pairs.
    // If a group fails, fall back to the original pair-by-pair cleanup.
    for (let i = 0; i < expired.length; i += 25) {
      const group = expired.slice(i, i + 25);
      try { await deletePairs(group); }
      catch (error) {
        if (group.length === 1) throw error;
        for (const old of group) await deletePairs([old]);
      }
    }
  } catch (e) { console.warn("Nie udało się usunąć starych kopii:", e); }
}

// All writes belong to the same transaction as the publication/close.
function stageEventRoundBackup(tx,ref,timestamp,powod,main,event,history){
  const eventRef=doc(db,BACKUP_COL,ref.id+"_event"),historyRef=doc(db,BACKUP_COL,ref.id+"_historia");
  tx.set(ref,{timestamp,powod,data:new Date(timestamp).toLocaleString("pl-PL"),main,eventBackupId:event?eventRef.id:null,extraBackupIds:{historia:historyRef.id}});
  if(event)tx.set(eventRef,{timestamp,kind:"event",event});
  tx.set(historyRef,{timestamp,kind:"event",section:history});
}

// Pobierz listę backupów
export async function pobierzListeBackupow() {
  try {
    const q = query(collection(db, BACKUP_COL), orderBy("timestamp", "desc"));
    const snap = await getDocs(q);
    return snap.docs.filter(d => d.data().kind !== "event").map(d => ({ id: d.id, ...d.data() }));
  } catch (e) {
    console.error("Błąd pobierania backupów:", e);
    return [];
  }
}

// Stage restore writes, then check the active round and apply atomically.
// Existing safety backup is still created before the final transaction.
function restoreWrites(imported){
  guardEventRestore(null,imported);
  const writes=[];
  return {set:(...args)=>writes.push(["set",args]),update:(...args)=>writes.push(["update",args]),commit:()=>runTransaction(db,async tx=>{
    const snap=await tx.get(GANG_DOC);
    guardEventRestore(snap.data()?.aktywnaWymiana,imported);
    for(const [method,args] of writes)tx[method](...args);
  })};
}
// Przywróć konkretny backup
export async function przywrocAutoBackup(backupId) {
  try {
    const backupDoc = doc(db, BACKUP_COL, backupId);
    const snap = await getDocFromServer(backupDoc);
    if (!snap.exists()) throw new Error("Backup nie istnieje");
    const { main, eventBackupId, extraBackupIds } = snap.data();
    if (!main) throw new Error("Brak głównych danych w kopii.");
    const batch = restoreWrites(main.aktywnaWymiana);
    guardEventRestore((await getDocFromServer(GANG_DOC)).data()?.aktywnaWymiana,main.aktywnaWymiana);
    const revision=membershipRevision();
    batch.set(GANG_DOC, {...restoredMembership(stripRestoredIdentities(main),revision),eventImportRestoreRevision:revision});
    if (eventBackupId) {
      const eventSnap = await getDocFromServer(doc(db, BACKUP_COL, eventBackupId));
      if (!eventSnap.exists() || !eventSnap.data().event) throw new Error("Brak powiązanej kopii eventu.");
      batch.set(EVENT_DOC, eventSnap.data().event);
    }
    for (const [key, ref] of [["historia", HISTORIA_DOC], ["kalendarz", KALENDARZ_DOC], ["taktyka", TAKTYKA_DOC], ["chat", CHAT_DOC], ["liga", LIGA_DOC]]) {
      if (!extraBackupIds?.[key]) continue;
      const section = await getDocFromServer(doc(db, BACKUP_COL, extraBackupIds[key]));
      if (!section.exists() || !section.data().section) throw new Error("Brak powiązanej kopii: " + key);
      batch.set(ref, section.data().section);
    }
    if (!await zapiszAutoBackup("przed_przywracaniem")) throw new Error("Nie utworzono kopii bezpieczeństwa. Przywracanie anulowano.");
    await batch.commit();
    return true;
  } catch (e) {
    console.error("Błąd przywracania:", e);
    throw e;
  }
}

// === ZAZNACZ / ODZNACZ KARTĘ ===
// Zaznacz lub odznacz pojedynczą kartę (atomowa operacja — nie nadpisuje innych zmian)
export async function setCardField(typ, key, value) {
  try {
    const fieldPath = new FieldPath(typ, key);
    if (value === null) {
      await updateDoc(GANG_DOC, fieldPath, deleteField());
    } else {
      await updateDoc(GANG_DOC, fieldPath, value);
    }
    return true;
  } catch (e) {
    console.error("Błąd ustawienia karty:", e);
    return false;
  }
}

// Zapis strukturalny (talie, członkowie) — całe pole naraz
// Existing transaction snapshot only: remove invalidated evidence, never create approvals.
function identityBattlePatch(d,walki){
  const value=pruneIdentityEvidence(d,walki);
  return value===undefined?{}:{[WAR_IDENTITY_FIELD]:value===null?deleteField():value};
}
// Append a battle atomically, retaining concurrent additions and alias updates.
export async function dodajWalkeAtomowo(walka, aliases={}) {
  if(typeof walka?.id!=="string"||!walka.id||!Array.isArray(walka.gracze)||!walka.gracze.length)return false;
  try {
    return await runTransaction(db,async tx=>{
      const snap=await tx.get(GANG_DOC);
      if(!snap.exists())return false;
      const d=snap.data(),walki=d.walki||[],members=d.czlonkowie||[];
      if(walki.some(w=>w.id===walka.id))return "bez_zmian";
      const names=new Set(members.map(c=>c.nazwa));
      if(walka.gracze.some(g=>(!names.has(g.nazwa)&&!bylyCzlonekOk(g,members))||!Number.isSafeInteger(g.obrazenia)||g.obrazenia<0||!Number.isSafeInteger(g.tarcze)||g.tarcze<0)||new Set(walka.gracze.map(g=>g.nazwa)).size!==walka.gracze.length)return "konflikt";
      const merged={...(d.walkiAliasy||{})};
      for(const [key,value] of Object.entries(aliases)){
        if(!/^[a-z0-9]{1,128}$/.test(key)||["constructor","prototype","__proto__"].includes(key)||!members.some(c=>String(c.id)===String(value?.id)&&c.nazwa===value?.nazwa))return "konflikt";
        if(Object.prototype.hasOwnProperty.call(merged,key)&& (merged[key].id!==value.id||merged[key].nazwa!==value.nazwa)){
          const old=merged[key];
          if(members.some(c=>String(c.id)===String(old.id)&&c.nazwa===old.nazwa))return "konflikt";
        }
        merged[key]=value;
      }
      const next=[...walki,walka];
      tx.update(GANG_DOC,{walki:next,walkiAliasy:merged,...identityBattlePatch(d,next)});
      return true;
    });
  }catch(e){console.error("Błąd zapisu walki:",e);return false;}
}
// Compare structural snapshots, ignoring object field order.
function rowSignature(v){
  if(v===null||typeof v!=="object")return JSON.stringify(v);
  if(Array.isArray(v))return "["+v.map(rowSignature).join(",")+"]";
  return "{"+Object.keys(v).sort().map(k=>JSON.stringify(k)+":"+rowSignature(v[k])).join(",")+"}";
}
export async function edytujWalkiAtomowo(przed,po){
  try{
    return await runTransaction(db,async tx=>{
      const snap=await tx.get(GANG_DOC);
      if(!snap.exists())return false;
      if(rowSignature(snap.data().walki||[])!==rowSignature(przed||[]))return "konflikt";
      tx.update(GANG_DOC,{walki:po,...identityBattlePatch(snap.data(),po)});
      return true;
    });
  }catch(e){console.error("Błąd edycji walk:",e);return false;}
}
// Attendance changes use the latest transaction snapshot, not an old full history.
export async function zapiszObecnoscAtomowo(patches){
  try{
    return await runTransaction(db,async tx=>{
      const snap=await tx.get(GANG_DOC);
      if(!snap.exists())return "konflikt";
      const result=applyAttendancePatches(snap.data().walki||[],patches);
      if(result.status!=="ok")return result.status;
      if(result.changed)tx.update(GANG_DOC,{walki:result.walki,...identityBattlePatch(snap.data(),result.walki)});
      return "ok";
    });
  }catch(e){console.error("Błąd zapisu obecności:",e);return "blad";}
}
const membershipRevision=()=>doc(collection(db,"gang")).id; // local ID generation only

export async function zapiszCzlonkostwoEvent(request){
  // Firestore transaction RPCs can bypass the snapshot network-disable path.
  // Require server-only, non-pending snapshots before entering the transaction.
  // No local write or queued retry is started if this preflight fails.
  let fresh;
  try{
    fresh=await Promise.all([getDocFromServer(GANG_DOC),getDocFromServer(SEZONY_GANGOW_DOC)]);
  }catch(e){
    throw Error("Brak potwierdzonego połączenia z serwerem. Odśwież i powtórz.",{cause:e});
  }
  if(fresh.some(s=>!s.exists()||s.metadata.fromCache!==false||s.metadata.hasPendingWrites!==false))
    throw Error("Brak aktualnych, potwierdzonych danych gangu lub sezonu. Odśwież i powtórz.");
  const revision=membershipRevision(),now=Date.now();
  // Re-read both documents in the transaction; preflight snapshots are not
  // used as authority for the roster/season comparison or for the write.
  return runTransaction(db,async tx=>{
    const [main,index]=await Promise.all([tx.get(GANG_DOC),tx.get(SEZONY_GANGOW_DOC)]);
    if(!main.exists()||!index.exists())throw Error("Brak aktualnych danych gangu lub sezonu.");
    const s=odczytSezonow(index),d=main.data();
    const seasonStart=typeof s.rozpoczeto==="number"?s.rozpoczeto:typeof s.rozpoczeto==="string"?Date.parse(s.rozpoczeto):NaN;
    const memory=planMembershipChange({main:d,source:{seasonId:s.aktywny,seasonStart,now,walki:d.walki,ready:true},request,revision});
    tx.update(GANG_DOC,MEMBERSHIP_FIELD,memory);return true;
  });
}

export async function setStructure(pole, wartosc, expected) {
  try {
    if(pole===WAR_IDENTITY_FIELD||pole===WAR_STRATEGY_FIELD)return false;
    if(pole==="aktywnaWymiana"){
      // Preserve the legacy merge behavior, but never let this generic path
      // mutate or create a versioned EVENT V4 plan.
      return await runTransaction(db,async tx=>{
        const snap=await tx.get(GANG_DOC);
        if(isGuardedEventPlan(snap.data()?.aktywnaWymiana)||isGuardedEventPlan(wartosc))return "brak";
        tx.set(GANG_DOC,{aktywnaWymiana:wartosc},{merge:true});return true;
      });
    }
    // GUARD: jeśli zapisujemy czlonkowie z domyślnymi nazwami, sprawdź czy nie nadpisujemy prawdziwych
    if (pole === "czlonkowie" && wartosc) {
      const domyslne = wartosc.filter(c => c.nazwa?.match(/^Osoba \d+$/));
      if (domyslne.length > wartosc.length / 2) {
        // Sprawdź co jest w bazie
        const snap = await getDoc(GANG_DOC);
        if (snap.exists()) {
          const obecne = snap.data().czlonkowie || [];
          const obecnePrawdziwe = obecne.filter(c => !c.nazwa?.match(/^Osoba \d+$/));
          if (obecnePrawdziwe.length > 3) {
            console.error("GUARD: Blokada zapisu domyślnych danych — w bazie są prawdziwe dane!");
            return false;
          }
        }
      }
    }
    if(pole==="czlonkowie"){
      const revision=membershipRevision();
      return await runTransaction(db,async tx=>{
        const snap=await tx.get(GANG_DOC);if(!snap.exists())return "konflikt";
        const d=snap.data();
        let fields;try{fields=planMembershipRosterChange({main:d,members:preserveRosterIdentities(d,wartosc),expected,revision});}catch(e){return "konflikt";}
        if(Object.prototype.hasOwnProperty.call(d,WAR_IDENTITY_FIELD)&&rosterIdentityChanged(d.czlonkowie,fields.czlonkowie))fields[WAR_IDENTITY_FIELD]=deleteField();
        tx.update(GANG_DOC,fields);return true;
      });
    }
    return await zapiszPoleZRewizja(GANG_DOC, "gang", pole, wartosc);
  } catch (e) {
    console.error("Błąd zapisu struktury:", e);
    return false;
  }
}

// Rozpiska: identyfikator historycznych rund to ich data publikacji.
const normNick = s => String(s||"").toLowerCase().replace(/ą/g,"a").replace(/ć/g,"c").replace(/ę/g,"e").replace(/ł/g,"l").replace(/ń/g,"n").replace(/ó/g,"o").replace(/ś/g,"s").replace(/[źż]/g,"z");
const idRozpiski = w => w?.idRozpiski || w?.data || null;
const wersjaRozpiski = w => Number(w?.wersjaRozpiski || 0);
const pasujeRozpiska = (w, ocz) => !!w && !!idRozpiski(w) && !!ocz && idRozpiski(w)===ocz.id && wersjaRozpiski(w)===ocz.wersja;
const auditId = () => doc(collection(db,"gang_backupy")).id; // tylko lokalny generator ID, bez zapisu
const auditEntry = (typ, kto, nick, extra={}) => ({typ,kto:String(kto||"nieznany"),nick:String(nick||""),czas:serverTimestamp(),...extra});
const aktualnyNick = (w,nick) => {
  const names=[...new Set((w.wymiany||[]).map(x=>x.od))];
  if(names.includes(nick)) return nick;
  const matches=names.filter(n=>normNick(n)===normNick(nick));
  return matches.length===1 ? matches[0] : null;
};
function potwPola(w,nick,wartosc) {
  const args=[new FieldPath("aktywnaWymiana","potwierdzone",nick),!!wartosc,new FieldPath("aktywnaWymiana","potwierdzoneTs",nick),serverTimestamp()];
  for(const key of Object.keys(w.potwierdzone||{})) {
    if(key!==nick && normNick(key)===normNick(nick) && !(w.wymiany||[]).some(x=>x.od===key)) {
      args.push(new FieldPath("aktywnaWymiana","potwierdzone",key),deleteField(),new FieldPath("aktywnaWymiana","potwierdzoneTs",key),deleteField());
    }
  }
  return args;
}
export async function ustawPotwierdzenie(nick, wartosc, ocz, kto) {
  const logId=auditId();
  try {
    return await runTransaction(db,async tx=>{
      const snap=await tx.get(GANG_DOC),w=snap.data()?.aktywnaWymiana;
      if(isGuardedEventPlan(w)||!pasujeRozpiska(w,ocz)) return "brak";
      const canonical=aktualnyNick(w,nick);
      if(!canonical) return "brak";
      const poprzedni=!!(w.potwierdzone?.[canonical] ?? Object.entries(w.potwierdzone||{}).find(([k])=>normNick(k)===normNick(canonical))?.[1]);
      // An already saved state is a successful no-op, even across devices.
      if(poprzedni===!!wartosc) return "bez_zmian";
      tx.update(GANG_DOC,...potwPola(w,canonical,wartosc),
        new FieldPath("aktywnaWymiana","logiPotwierdzen",logId),auditEntry(wartosc?"potwierdzenie":"cofniecie",kto,canonical,{przed:poprzedni,po:!!wartosc}));
      return true;
    });
  } catch(e) { console.error("Błąd zapisu potwierdzenia:",e); return false; }
}

export async function ustawWymianyAktywnej(wymiany, resetNick, ocz, kto, replacement) {
  const logId=auditId();
  try {
    return await runTransaction(db,async tx=>{
      const snap=await tx.get(GANG_DOC),w=snap.data()?.aktywnaWymiana;
      if(isGuardedEventPlan(w)||!pasujeRozpiska(w,ocz)) return "brak";
      const canonical=resetNick ? aktualnyNick(w,resetNick) : null;
      if(resetNick && !canonical) return "brak";
      let rows=wymiany;
      if(replacement){
        const event=w.typWymiany==="event"?(await tx.get(EVENT_DOC)).data():null;
        let checked;try{checked=checkedReplacement(snap.data(),event,w,replacement);}catch{return "brak";}
        if(checked.donor!==canonical)return "brak";rows=checked.rows;
      }
      const args=[new FieldPath("aktywnaWymiana","wymiany"),rows,new FieldPath("aktywnaWymiana","wersjaRozpiski"),wersjaRozpiski(w)+1,
        new FieldPath("aktywnaWymiana","logiPotwierdzen",logId),auditEntry(resetNick?"podmiana":"usuniecie_pozycji",kto,canonical||"",{przed:canonical?!!w.potwierdzone?.[canonical]:null,po:canonical?false:null})];
      if(canonical) args.push(...potwPola(w,canonical,false));
      tx.update(GANG_DOC,...args);
      return true;
    });
  } catch(e) { console.error("Błąd zapisu wymian:",e); return false; }
}

// Wpisy archiwalne zachowują czas serwera jako zwykłe liczby (JSON).
export function logiRozpiski(w) {
  return Object.values(w?.logiPotwierdzen||{}).map(l=>({...l,czas:typeof l.czas==="number"?l.czas:l.czas?.toMillis?.()??(typeof l.czas?.seconds==="number"?l.czas.seconds*1000:0)})).sort((a,b)=>b.czas-a.czas);
}
export function brakujaceLogiRozpiski(w) {
  const logi=logiRozpiski(w);
  return [...new Set((w?.wymiany||[]).map(x=>x.od))].filter(n=>{
    const wpis=Object.entries(w.potwierdzone||{}).find(([k])=>normNick(k)===normNick(n));
    const stan=w.potwierdzone?.[n] ?? wpis?.[1];
    if(!stan) return false;
    const klucz=Object.prototype.hasOwnProperty.call(w.potwierdzone||{},n)?n:wpis?.[0];
    const ts=w.potwierdzoneTs?.[klucz];
    const czas=typeof ts==="number"?ts:ts?.toMillis?.()??0;
    const ostatni=logi.find(l=>normNick(l.nick)===normNick(n)&&["potwierdzenie","cofniecie","podmiana"].includes(l.typ));
    return !ostatni || ostatni.typ!=="potwierdzenie" || !czas || ostatni.czas!==czas;
  });
}
export async function zapiszRozpiske(wartosc, ocz, kto, analytics) {
  const logId=auditId(),noweId=auditId(),calendarTiming=publicationTiming();
  try {
    const result=await runTransaction(db,async tx=>{
      const snap=await tx.get(GANG_DOC),w=snap.data()?.aktywnaWymiana;
      if(isGuardedEventPlan(w)||isGuardedEventPlan(wartosc)) return "brak";
      if(w ? !pasujeRozpiska(w,ocz) : !!ocz) return "brak";
      const calendar=wartosc?await planCalendarPublication(tx,wartosc.typWymiany,calendarTiming,noweId,w):null;
      let fairRound=null;
      if(wartosc&&(wartosc.typWymiany==="złote"||wartosc.typWymiany==="diamentowe")){
        const seasonSnap=await tx.get(SEZONY_GANGOW_DOC);
        try{const season=odczytSezonow(seasonSnap);fairRound=ordinaryRoundMeta({kind:wartosc.typWymiany,season:{id:season.aktywny,start:season.rozpoczeto??null},data:snap.data(),policy:wartosc.replacementPolicy});}catch{fairRound=null;}
      }
      if(w) {
        const hs=await tx.get(HISTORIA_DOC);
        const historia=JSON.parse(hs.data()?.historia||"[]");
        const wpis={id:Date.now(),idRozpiski:idRozpiski(w),data:w.data||new Date().toISOString(),typWymiany:w.typWymiany||"",wymiany:w.wymiany||[],potwierdzone:w.potwierdzone||{},potwierdzonychCount:Object.values(w.potwierdzone||{}).filter(Boolean).length,lacznieWymian:(w.wymiany||[]).length,logiPotwierdzen:logiRozpiski(w),zamknietaPrzez:String(kto||"nieznany"),powodZamkniecia:wartosc?"nowa_rozpiska":"zamkniecie",...(w.fairRound?{fairRound:w.fairRound}:{})};
        tx.set(HISTORIA_DOC,{historia:JSON.stringify([wpis,...historia.filter(x=>x.idRozpiski!==wpis.idRozpiski)].slice(0,50))});
      }
      const next=wartosc?{...wartosc,...(fairRound?{fairRound}:{}),idRozpiski:noweId,wersjaRozpiski:0,potwierdzone:{},potwierdzoneTs:{},logiPotwierdzen:{[logId]:auditEntry("publikacja",kto,"")}}:null;
      stageCalendarPublication(tx,calendar);
      tx.update(GANG_DOC,"aktywnaWymiana",next);
      return true;
    });
    if(result===true){
      if(wartosc)captureExchangeAfterCommit(noweId,wartosc.wymiany,false,analytics);
      if(ocz?.id)finalizeExchangeAfterCommit(ocz.id);
    }
    return result;
  } catch(e) { console.error("Błąd publikacji/zamknięcia rozpiski:",e); return false; }
}

// EVENT V4 staged publication API. Do not expose a production UI action until
// the dedicated edit/confirm/close lifecycle has passed its own regression.
export async function zapiszRozpiskeEventV4(request,kto,analytics){
  if(typeof kto!=="string"||!kto.trim()||kto.length>200)throw Error("Brak operatora publikacji.");
  // A server-only preflight blocks the SDK's offline path; transaction reads
  // below are the sole authority for the atomic validation and write.
  let fresh;
  try{fresh=await Promise.all([GANG_DOC,EVENT_DOC,SEZONY_GANGOW_DOC].map(ref=>getDocFromServer(ref)));}
  catch(e){throw Error("Brak potwierdzonego połączenia z serwerem.",{cause:e});}
  if(fresh.some(s=>!s.exists()||s.metadata.fromCache!==false||s.metadata.hasPendingWrites!==false))throw Error("Brak aktualnych potwierdzonych danych.");
  const logId=auditId(),noweId=auditId(),backupRef=doc(collection(db,BACKUP_COL)),timestamp=Date.now(),calendarTiming=publicationTiming(timestamp);
  const result=await runTransaction(db,async tx=>{
    const [main,event,index,history]=await Promise.all([tx.get(GANG_DOC),tx.get(EVENT_DOC),tx.get(SEZONY_GANGOW_DOC),tx.get(HISTORIA_DOC)]);
    if(!main.exists()||!event.exists()||!index.exists())throw Error("Brak danych gangu, eventu lub sezonu.");
    const s=odczytSezonow(index),seasonStart=typeof s.rozpoczeto==="number"?s.rozpoczeto:typeof s.rozpoczeto==="string"?Date.parse(s.rozpoczeto):NaN;
    const payload=planEventPublication({main:main.data(),event:event.data(),season:{seasonId:s.aktywny,seasonStart},request,now:Date.now(),ready:true});
    const calendar=await planCalendarPublication(tx,payload.typWymiany,calendarTiming,noweId,main.data().aktywnaWymiana);
    const next={...payload,idRozpiski:noweId,wersjaRozpiski:0,potwierdzone:{},potwierdzoneTs:{},logiPotwierdzen:{[logId]:auditEntry("publikacja",kto,"")}};
    stageEventRoundBackup(tx,backupRef,timestamp,"przed_publikacja_event_v4",main.data(),event.data(),history.exists()?history.data():{historia:"[]"});
    stageCalendarPublication(tx,calendar);
    tx.update(GANG_DOC,"aktywnaWymiana",next);
    return true;
  });
  if(result===true)captureExchangeAfterCommit(noweId,request.rows,true,analytics);
  await cleanupAutoBackups();
  return result;
}

// Dedicated lifecycle; staged until the new active-exchange UI is integrated.
// The actor role is the local application role, NOT server authentication.
export async function zmienRozpiskeEventV4(request,actor){
  const closing=request?.action==="close";
  const refs=closing?[GANG_DOC]:[GANG_DOC,EVENT_DOC,SEZONY_GANGOW_DOC];
  let fresh;
  try{fresh=await Promise.all(refs.map(ref=>getDocFromServer(ref)));}
  catch(e){throw Error("Brak potwierdzonego połączenia z serwerem.",{cause:e});}
  if(fresh.some(s=>!s.exists()||s.metadata.fromCache!==false||s.metadata.hasPendingWrites!==false))throw Error("Brak aktualnych potwierdzonych danych.");
  const logId=auditId(),backupRef=closing?doc(collection(db,BACKUP_COL)):null,timestamp=Date.now();
  const result=await runTransaction(db,async tx=>{
    const snaps=await Promise.all(refs.map(ref=>tx.get(ref)));
    if(snaps.some(s=>!s.exists()))throw Error("Brak danych serwera.");
    const main=snaps[0].data(),event=snaps[1]?.data();
    const s=closing?null:odczytSezonow(snaps[2]),season=s?{seasonId:s.aktywny,seasonStart:typeof s.rozpoczeto==="number"?s.rozpoczeto:typeof s.rozpoczeto==="string"?Date.parse(s.rozpoczeto):NaN}:null;
    const plan=planEventLifecycle({main,event,season,request,actor,ready:true});
    const w=main.aktywnaWymiana;
    if(plan.kind==="noop")return "bez_zmian";
    if(plan.kind==="close"){
      const [hs,eventSnap]=await Promise.all([tx.get(HISTORIA_DOC),tx.get(EVENT_DOC)]),history=JSON.parse(hs.data()?.historia||"[]");
      if(!Array.isArray(history))throw Error("Nieprawidłowa historia wymian.");
      const at=Date.now(),entry={id:at,idRozpiski:w.idRozpiski,data:w.data,typWymiany:"event",algorytm:w.algorytm,eventV4Schema:w.eventV4Schema,eventEpoch:w.eventEpoch,seasonId:w.seasonId,eventPolicy:w.eventPolicy,wymiany:w.wymiany,potwierdzone:w.potwierdzone,potwierdzonychCount:plan.completed,lacznieWymian:w.wymiany.length,logiPotwierdzen:logiRozpiski(w),zamknietaPrzez:actor.login,powodZamkniecia:plan.completed===w.wymiany.length?"zamkniecie":"zamkniecie_niepelnej"};
      const nextHistory={historia:JSON.stringify([entry,...history.filter(x=>x.idRozpiski!==w.idRozpiski)].slice(0,50))};
      stageEventRoundBackup(tx,backupRef,timestamp,"po_zamknieciu_event_v4",{...main,aktywnaWymiana:null},eventSnap.exists()?eventSnap.data():null,nextHistory);
      tx.set(HISTORIA_DOC,nextHistory);
      tx.update(GANG_DOC,"aktywnaWymiana",null);return true;
    }
    const args=[new FieldPath("aktywnaWymiana","wersjaRozpiski"),plan.revision];
    if(plan.kind==="confirm"){
      args.push(...potwPola(w,plan.row.od,true),new FieldPath("aktywnaWymiana","logiPotwierdzen",logId),auditEntry("potwierdzenie",actor.login,plan.row.od,{rowId:plan.row.rowId,przed:false,po:true}));
      // Only receiver ownership is known from the declaration; a boolean
      // duplicate flag cannot establish that the donor's last copy was sent.
      tx.update(EVENT_DOC,new FieldPath("posiadaneEvent",plan.cardKey),true);
    }else{
      args.push(new FieldPath("aktywnaWymiana","wymiany"),plan.rows,new FieldPath("aktywnaWymiana","logiPotwierdzen",logId),auditEntry(plan.kind==="replace"?"podmiana":"usuniecie_pozycji",actor.login,plan.row.od,{rowId:plan.row.rowId,przedPozycja:plan.row,poPozycja:plan.replacement}));
    }
    tx.update(GANG_DOC,...args);return true;
  });
  if(closing&&result===true){finalizeExchangeAfterCommit(request.id);await cleanupAutoBackups();}
  return result;
}

// V4-only publication: check the exact collection and season in the same transaction.
export async function zapiszRozpiskeV4(request,kto,analytics) {
  const logId=auditId(),noweId=auditId(),calendarTiming=publicationTiming();
  try {
    const result=await runTransaction(db,async tx=>{
      const snap=await tx.get(GANG_DOC),seasonSnap=await tx.get(SEZONY_GANGOW_DOC);
      if(!snap.exists())return "Brak danych gangu.";
      const data=snap.data(),season=odczytSezonow(seasonSnap);
      if(isGuardedEventPlan(data.aktywnaWymiana))return "Najpierw zakończ aktywny EVENT V4.";
      if(request.seasonId!==season.aktywny||request.seasonStart!==(season.rozpoczeto??null))return "Sezon zmienił się — przelicz rozpiski.";
      if(!Number.isFinite(request.signalAt))return "Brak aktualnego pomiaru zaangażowania.";
      const signal=signals(data.czlonkowie,data.walki,season.rozpoczeto??null,request.signalAt);
      if(JSON.stringify(signal)!==JSON.stringify(request.signal))return "Dane zaangażowania zmieniły się — przelicz rozpiski.";
      const payload=publicationPayload({...request,data});
      const calendar=await planCalendarPublication(tx,payload.typWymiany,calendarTiming,noweId,data.aktywnaWymiana);
      const fairRound=ordinaryRoundMeta({kind:payload.typWymiany,season:{id:season.aktywny,start:season.rozpoczeto??null},data,policy:payload.replacementPolicy});
      const next={...payload,...(fairRound?{fairRound}:{}),idRozpiski:noweId,wersjaRozpiski:0,potwierdzone:{},potwierdzoneTs:{},logiPotwierdzen:{[logId]:auditEntry("publikacja",kto,"")}};
      stageCalendarPublication(tx,calendar);
      tx.update(GANG_DOC,"aktywnaWymiana",next);
      return true;
    });
    if(result===true)captureExchangeAfterCommit(noweId,request.rows,false,analytics);
    return result;
  } catch(e) { console.error("Błąd publikacji V4:",e); return e.message||false; }
}

// Optional metadata-aware path for the existing App listener; no additional listener or read.
export function subscribeGangData(callback,onUnavailable) {
  const receive=snap=>{
    if (snap.exists()) zapamietajRewizje("gang", snap.data());
    if (snap.exists()) callback(snap.data(),{ready:!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites,fromCache:snap.metadata.fromCache});
    else if(onUnavailable)onUnavailable();
  };
  const error=err=>{console.error("Błąd subskrypcji:",err);if(onUnavailable)onUnavailable();};
  return onUnavailable?onSnapshot(GANG_DOC,{includeMetadataChanges:true},receive,error):onSnapshot(GANG_DOC,receive,error);
}

// === OBECNOŚĆ ONLINE ===
// Zapisuje że użytkownik jest online (timestamp ostatniej aktywności)
export async function setOnline(login) {
  if (!login) return;
  try {
    await setDoc(ONLINE_DOC, {
      [login]: Date.now()
    }, { merge: true });
  } catch (e) {
    console.error("Błąd obecności:", e);
  }
}

// Usuwa użytkownika z listy online
export async function setOffline(login) {
  if (!login) return;
  try {
    await updateDoc(ONLINE_DOC, { [login]: deleteField() });
  } catch (e) {
    console.error("Błąd offline:", e);
  }
}

// Subskrybuje listę online — callback dostaje obiekt {login: timestamp}
export function subscribeOnline(callback) {
  return onSnapshot(ONLINE_DOC, (snap) => {
    callback(snap.exists() ? snap.data() : {});
  }, (err) => console.error("Błąd subskrypcji online:", err));
}

// === LOGI LOGOWAŃ ===
const LOGI_DOC = doc(db, "gang", "logi");

// A transaction can use direct RPCs even when SDK listeners/writes are disabled.
// Require a server read through the normal client first; transaction data,
// not this preflight snapshot, remains authoritative for concurrent updates.
async function requireLoginLogConnection() {
  const snapshot = await getDocFromServer(LOGI_DOC);
  if (snapshot.metadata.fromCache) throw new Error("Brak połączenia z serwerem logów.");
}

export async function zapiszLog(wpis) {
  try {
    await requireLoginLogConnection();
    await runTransaction(db, async tx => {
      const snap = await tx.get(LOGI_DOC);
      const stare = snap.exists() && Array.isArray(snap.data().logi) ? snap.data().logi : [];
      // Preserve other fields and concurrent log entries.
      tx.set(LOGI_DOC, { logi: [wpis, ...stare].slice(0, 200) }, { merge: true });
    });
    return true;
  } catch(e) { console.error("Błąd zapisu logu:", e); return false; }
}

export function subscribeLogi(callback) {
  return onSnapshot(LOGI_DOC, (snap) => {
    if (snap.exists()) callback(snap.data().logi || []);
    else callback([]);
  });
}

// Fingerprint urządzenia — unikalny identyfikator bez IP
export function getFingerprint() {
  const parts = [
    navigator.userAgent,
    navigator.language,
    window.screen.width + "x" + window.screen.height,
    window.screen.colorDepth,
    new Date().getTimezoneOffset(),
    navigator.hardwareConcurrency || 0,
    navigator.platform || "",
  ];
  // Prosty hash
  let hash = 0;
  const str = parts.join("|");
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(16).padStart(8, "0");
}

// Pobierz znane fingerprinty dla każdego nicka
export async function pobierzFingerprinty() {
  try {
    const snap = await getDoc(LOGI_DOC);
    return snap.exists() ? (snap.data().fingerprinty || {}) : {};
  } catch { return {}; }
}

export async function zapiszFingerprint(nick, fp) {
  try {
    // Atomowy zapis - nie nadpisuje innych nicków
    await setDoc(LOGI_DOC, {
      fingerprinty: { [nick]: arrayUnion(fp) }
    }, { merge: true });
  } catch(e) { console.error(e); }
}

// Czarna lista urządzeń - zablokowane fingerprinty
export async function zablokujUrządzenie(fp, nick, powod="") {
  try {
    await requireLoginLogConnection();
    const wpis = { fp, nick, czas: Date.now(), powod };
    await runTransaction(db, async tx => {
      const snap = await tx.get(LOGI_DOC);
      const stare = snap.exists() ? (snap.data().zablokowane || []) : [];
      if (stare.some(z => z.fp === fp)) return;
      tx.set(LOGI_DOC, { zablokowane: [...stare, wpis] }, { merge: true });
    });
    return true;
  } catch(e) { console.error(e); return false; }
}

export async function odblokujUrządzenie(fp) {
  try {
    await requireLoginLogConnection();
    await runTransaction(db, async tx => {
      const snap = await tx.get(LOGI_DOC);
      if (!snap.exists()) return;
      const zablokowane = snap.data().zablokowane || [];
      tx.set(LOGI_DOC, { zablokowane: zablokowane.filter(z => z.fp !== fp) }, { merge: true });
    });
    return true;
  } catch(e) { console.error(e); return false; }
}

export async function pobierzZablokowane() {
  try {
    const snap = await getDoc(LOGI_DOC);
    return snap.exists() ? (snap.data().zablokowane || []) : [];
  } catch { return []; }
}

export function subscribeZablokowane(callback) {
  return onSnapshot(LOGI_DOC, (snap) => {
    callback(snap.exists() ? (snap.data().zablokowane || []) : []);
  });
}

// === ARCHIWUM WALK (poprzednie sezony) ===
export async function zapiszArchiwumWalk(sezon) {
  try {
    await setDoc(GANG_DOC, {
      archiwumWalk: arrayUnion(sezon)
    }, { merge: true });
    return true;
  } catch(e) { console.error("Błąd zapisu archiwum:", e); return false; }
}

export function subscribeArchiwumWalk(callback) {
  return onSnapshot(GANG_DOC, (snap) => {
    callback(snap.exists() ? (snap.data().archiwumWalk || []) : []);
  });
}

// === HISTORIA WYMIAN ===
const HISTORIA_DOC = doc(db, "gang", "historia");

export async function zapiszHistorieWymian(historia) {
  try {
    await setDoc(HISTORIA_DOC, { historia: JSON.stringify(historia) });
    return true;
  } catch(e) { console.error("Błąd zapisu historii:", e); return false; }
}

export async function pobierzHistorieWymian() {
  try {
    const snap = await getDoc(HISTORIA_DOC);
    if (!snap.exists()) return [];
    return JSON.parse(snap.data().historia || "[]");
  } catch { return []; }
}

export function subscribeHistoria(callback,onUnavailable) {
  if(!onUnavailable)return onSnapshot(HISTORIA_DOC,(snap)=>{
    if(snap.exists()){try{callback(JSON.parse(snap.data().historia||"[]"));}catch{callback([]);}}
    else callback([]);
  });
  // Same existing listener; distinguish cached, pending and malformed snapshots from known empty history.
  return onSnapshot(HISTORIA_DOC,{includeMetadataChanges:true},snap=>{
    const ready=!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites;
    if(!snap.exists()){callback([],{ready});return;}
    try{
      const history=JSON.parse(snap.data().historia||"[]");
      if(!Array.isArray(history))throw Error("Invalid history");
      callback(history,{ready});
    }catch{callback([],{ready:false});}
  },err=>{console.error("Błąd subskrypcji historii:",err);onUnavailable();});
}

// Oblicz ile razy każda osoba dostała kartę w historii
export function obliczLicznikOtrzymanych(historia) {
  const licznik = {}; // {nazwa: count}
  historia.forEach(wymiana => {
    (wymiana.wymiany || []).forEach(w => {
      if (w.do) licznik[w.do] = (licznik[w.do] || 0) + 1;
    });
  });
  return licznik;
}

// === CHAT ===
const CHAT_DOC = doc(db, "gang_data", "chat");

export async function zapiszWiadomosc(wiadomosc) {
  try {
    const snap = await getDoc(CHAT_DOC);
    const stare = snap.exists() ? (snap.data().wiadomosci || []) : [];
    const nowe = [...stare, wiadomosc].slice(-100);
    await setDoc(CHAT_DOC, { wiadomosci: nowe }, { merge: true });
    return true;
  } catch(e) { console.error(e); return false; }
}

export function subscribeChat(callback) {
  return onSnapshot(CHAT_DOC, (snap) => {
    callback(snap.exists() ? (snap.data().wiadomosci || []) : []);
  });
}

// === PEŁNY BACKUP ===
export async function pobierzPelnyBackup() {
  const wyniki = {};
  for (const [key, ref] of [["main", GANG_DOC], ["event", EVENT_DOC], ["historia", HISTORIA_DOC], ["kalendarz", KALENDARZ_DOC], ["taktyka", TAKTYKA_DOC], ["chat", CHAT_DOC], ["liga", LIGA_DOC]]) {
    const snap = await getDocFromServer(ref);
    if (snap.exists()) wyniki[key] = snap.data();
    else if (key === "main") throw new Error("Brak głównych danych gangu.");
  }
  // Reuse the standalone GANGI format, including the active and archived seasons.
  wyniki.gangi = await pobierzKopieGangow();
  return wyniki;
}

export async function przywrocPelnyBackup(backup) {
  const valid = x => x && typeof x === "object" && !Array.isArray(x);
  const main = stripRestoredIdentities(backup?.main || backup?.dane);
  if (!valid(main) || !Array.isArray(main.czlonkowie) || !Array.isArray(main.talie) || !valid(main.posiadane) || !valid(main.duplikaty)) throw new Error("Niepełny backup główny.");
  const batch = restoreWrites(main.aktywnaWymiana);
  guardEventRestore((await getDocFromServer(GANG_DOC)).data()?.aktywnaWymiana,main.aktywnaWymiana);
  const revision=membershipRevision();
  if (backup.main) batch.set(GANG_DOC, {...restoredMembership(main,revision),eventImportRestoreRevision:revision});
  else {
    const fields = {};
    for (const k of ["talie", "czlonkowie", "posiadane", "duplikaty", "walki"]) {
      if (Object.prototype.hasOwnProperty.call(main, k)) fields[k] = main[k];
    }
    fields[MEMBERSHIP_FIELD]=emptyMembership(main.czlonkowie,revision);
    fields.eventImportRestoreRevision=revision;
    fields[WAR_IDENTITY_FIELD]=deleteField();
    batch.update(GANG_DOC, fields);
  }
  for (const [key, ref] of [["event", EVENT_DOC], ["historia", HISTORIA_DOC], ["kalendarz", KALENDARZ_DOC], ["taktyka", TAKTYKA_DOC], ["chat", CHAT_DOC], ["liga", LIGA_DOC]]) {
    if (Object.prototype.hasOwnProperty.call(backup, key)) {
      if (!valid(backup[key])) throw new Error("Nieprawidłowa sekcja: " + key);
      batch.set(ref, backup[key]);
    }
  }
  if (!await zapiszAutoBackup("przed_przywracaniem")) throw new Error("Nie utworzono kopii bezpieczeństwa. Przywracanie anulowano.");
  await batch.commit();
}

// === TAKTYKA ===
const TAKTYKA_DOC = doc(db, "gang_data", "taktyka");

export function subscribeTaktyka(callback) {
  return onSnapshot(TAKTYKA_DOC, (snap) => {
    callback(snap.exists() ? snap.data() : { notatki: "", sojusznicy: [], wrogowie: [], plany: [] });
  });
}

export async function zapiszTaktyke(dane) {
  try {
    await setDoc(TAKTYKA_DOC, dane, { merge: true });
    return true;
  } catch(e) { console.error(e); return false; }
}


// === HURTOWY ZAPIS KART (import ze skanera) ===
// zmiany: [{doc:"zwykla"|"event", pole:"posiadane"|"duplikaty"|"posiadaneEvent"|"duplikatyEvent", klucz, wart:true|null}]
// Używa updateDoc + FieldPath, więc usuwa klucze naprawdę (setDoc+merge nie usuwa kluczy z mapy)
// i działa też dla nazw kart zawierających kropki.
export async function zapiszSmartImport(skan, zmiany, kregi = [], approval) {
  if (!skan||!approval?.manifest||!approval?.selection||!Array.isArray(zmiany)||!Array.isArray(kregi)||(!zmiany.length&&!kregi.length)) {
    const error=new Error("SMART IMPORT GUARD: brak raportu, zatwierdzonego zakresu lub zmian.");error.importOutcome="rejected";throw error;
  }
  // Capture immutable inputs before any asynchronous transaction work.
  skan=structuredClone(skan);zmiany=structuredClone(zmiany);kregi=structuredClone(kregi);approval=structuredClone(approval);
  const lease=importRepairSessions.begin("main");
  const receipt=await zapiszKartyHurtem(zmiany,kregi,skan,approval);
  const verification=await sprawdzSmartImport(approval.manifest);
  const repair=importRepairSessions.issue("main",lease,approval.manifest,verification,repairDeadline("main",skan),receipt.revision);
  return {total:zmiany.length+kregi.length,skipped:approval.manifest.skipped.length,verification,...(repair?{repair}:{})};
}

// GUARD 1.2: a full SDK server listener may reuse an older synchronized
// snapshot even after a transaction has been acknowledged. Its metadata is
// useful as a connectivity/pending-write gate, not proof of freshness.
// Read the actual documents via a separate transaction RPC; the SDK verifies
// read versions at commit. No document is set, updated or deleted here.
// One attempt only: a concurrent modification or failed gate is unavailable,
// never a retry-to-green. Cache inspection afterwards is metadata-only.
async function readGuardServerFresh(refs){
  // Pin the local documents only while checking. The full SDK may discard
  // an unobserved document as soon as its one-shot server listener closes.
  // Never use the pinned values as the authoritative verification result.
  const stops=[];
  let listenerError=null;
  const onListenerError=error=>{listenerError=error;};
  const onListenerSnapshot=()=>{};
  try{
    for(const ref of refs)stops.push(onSnapshot(ref,onListenerSnapshot,onListenerError));
    const gate=await Promise.all(refs.map(ref=>getDocFromServer(ref)));
    if(listenerError||gate.some(s=>s.metadata.fromCache!==false||s.metadata.hasPendingWrites!==false))throw Error("Niepotwierdzony odczyt GUARD.");
    const fresh=await runTransaction(db,tx=>Promise.all(refs.map(ref=>tx.get(ref))),{maxAttempts:1});
    const local=await Promise.all(refs.map(ref=>getDocFromCache(ref)));
    if(listenerError||local.some(s=>s.metadata.hasPendingWrites!==false))throw Error("Oczekujące zapisy lub błąd odczytu GUARD.");
    return fresh;
  }finally{for(const stop of stops)stop();}
}

export async function sprawdzSmartImport(manifest){
  const session=importRepairSessions.peek("main"),approved=structuredClone(manifest);
  const verification=await verifyMainImportServer(approved,async()=>(await readGuardServerFresh([GANG_DOC]))[0]);
  importRepairSessions.observe("main",session,approved,verification);
  return verification;
}

export async function zapiszKartyHurtem(zmiany, kregi = [], skan = null, approval = null) {
  if (!Array.isArray(zmiany) || !Array.isArray(kregi)) throw new Error("Nieprawidłowy format skanu.");
  if (!zmiany.length && !kregi.length) {
    if(skan!==null)throw new Error("SMART IMPORT GUARD: pusty plan.");
    return false;
  }
  const ids = new Set();
  for (const k of kregi) {
    if (!k || !validCircle(k.przed) || !validCircle(k.run) || k.run <= k.przed || !Array.isArray(k.karty) || ids.has(String(k.id))) throw new Error("Nieprawidłowa zmiana kręgu.");
    ids.add(String(k.id));
  }
  const seen = new Set();
  for (const z of zmiany) {
    const allowed = z.doc === "event" ? ["posiadaneEvent", "duplikatyEvent"] : z.doc === "zwykla" ? ["posiadane", "duplikaty"] : [];
    const key = JSON.stringify([z.doc, z.pole, z.klucz]);
    if (!allowed.includes(z.pole) || typeof z.klucz !== "string" || !z.klucz || ![true, null].includes(z.wart) || typeof z.przed !== "boolean" || seen.has(key)) throw new Error("Nieprawidłowa lub powtórzona zmiana skanu.");
    seen.add(key);
  }
  const backupRef = doc(collection(db, BACKUP_COL));
  const eventRef = doc(db, BACKUP_COL, backupRef.id + "_event");
  const timestamp = Date.now();
  let writeQueued=false,receipt;
  try { receipt=await runTransaction(db, async tx => {
    const main = await tx.get(GANG_DOC);
    const event = await tx.get(EVENT_DOC);
    if (!main.exists() || czyDomyslneDane(main.data())) throw new Error("Brak wiarygodnych danych głównych.");
    if (!event.exists() && zmiany.some(z => z.doc === "event")) throw new Error("Brak danych eventu.");
    const mainData = main.data();
    if (skan !== null) validateSmartWrites(skan,mainData,zmiany,kregi,Date.now(),approval);
    const members = mainData.czlonkowie || [];
    for (const k of kregi) {
      const member = members.find(c => String(c.id) === String(k.id));
      if (!member || member.nazwa !== k.nazwa || Number(member.krag || 1) !== k.przed) throw new Error("Krąg lub gracz zmienił się po podglądzie.");
      const expected = (mainData.talie || []).flatMap(t => (t.karty || []).map(c => JSON.stringify([String(t.id),c.nazwa])));
      const seenCards = new Set();
      for (const c of k.karty) {
        const cardId = JSON.stringify([String(c.taliaId),c.karta]);
        const key = `${member.id}_${c.taliaId}_${c.karta}`;
        if (!expected.includes(cardId) || seenCards.has(cardId) || typeof c.mam !== "boolean" || typeof c.dup !== "boolean" || typeof c.nowyDup !== "boolean" || !["posiada","brak"].includes(c.status) || (c.status === "brak" && c.nowyDup) || !!mainData.posiadane?.[key] !== c.mam || !!mainData.duplikaty?.[key] !== c.dup) throw new Error("Kolekcja zmieniła się po podglądzie lub jest nieprawidłowa.");
        seenCards.add(cardId);
        for (const [pole,old,next] of [["posiadane",c.mam,c.status==="posiada"],["duplikaty",c.dup,c.nowyDup]]) {
          const change = zmiany.find(z => z.doc === "zwykla" && z.pole === pole && z.klucz === key);
          if ((old !== next && (!change || (change.wart === true) !== next)) || (old === next && change)) throw new Error("Zmiana kręgu wymaga kompletnej zgodnej kolekcji.");
        }
      }
      if (!expected.length || seenCards.size !== expected.length) throw new Error("Niepełna kolekcja przy zmianie kręgu.");
    }
    for (const [ref, snap, typ] of [[GANG_DOC, main, "zwykla"], [EVENT_DOC, event, "event"]]) {
      const lista = zmiany.filter(z => z.doc === typ);
      const data = snap.data() || {};
      for (const z of lista) {
        const k = z.kontrola;
        const member = (main.data().czlonkowie || []).find(c => String(c.id) === String(k?.osobaId));
        const deck = (data[typ === "event" ? "talieEvent" : "talie"] || []).find(t => String(t.id) === String(k?.taliaId));
        const p = typ === "event" ? "posiadaneEvent" : "posiadane";
        const d = typ === "event" ? "duplikatyEvent" : "duplikaty";
        if (!k || !member || member.nazwa !== k.osoba || !deck || !deck.karty?.some(c => c.nazwa === k.karta) ||
            z.klucz !== `${member.id}_${deck.id}_${k.karta}` || (k.krag !== undefined && Number(member[typ === "event" ? "kragEvent" : "krag"] || 1) !== k.krag) || !!data[p]?.[z.klucz] !== k.mam ||
            !!data[d]?.[z.klucz] !== k.dup || !!data[z.pole]?.[z.klucz] !== z.przed) {
          throw new Error("Dane lub katalog zmieniły się po podglądzie. Wczytaj skan ponownie.");
        }
      }
      if (lista.length || (typ === "zwykla" && kregi.length)) {
        const fields = {};
        if (typ === "zwykla" && kregi.length) fields.czlonkowie = members.map(c => { const k = kregi.find(k => String(k.id) === String(c.id)); return k ? {...c,krag:k.run} : c; });
        for (const z of lista) {
          if (!fields[z.pole]) fields[z.pole] = { ...(data[z.pole] || {}) };
          if (z.wart === null) delete fields[z.pole][z.klucz];
          else fields[z.pole][z.klucz] = true;
        }
        writeQueued=true;tx.update(ref, fields);
      }
    }
    writeQueued=true;tx.set(backupRef, {timestamp, powod: "przed_importem_skanu", data: new Date(timestamp).toLocaleString("pl-PL"), main: main.data(), eventBackupId: event.exists() ? eventRef.id : null});
    if (event.exists()) tx.set(eventRef, {timestamp, kind: "event", event: event.data()});
    return {revision:repairContext(mainData)};
  }); }catch(error){if(skan!==null&&!error.importOutcome)error.importOutcome=writeQueued?"unknown":"rejected";throw error;}
  return skan!==null?receipt:true;
}

// SMART IMPORT EVENT: independent transaction. No arbitrary client write plan.
// Never changes ordinary card maps, ordinary circles, rewards or round state.
export async function zapiszSmartImportEvent(skan, selection, approvedManifest) {
  skan=structuredClone(skan);selection=structuredClone(selection);approvedManifest=structuredClone(approvedManifest);
  const lease=importRepairSessions.begin("event");
  const backupRef=doc(collection(db,BACKUP_COL));
  const eventRef=doc(db,BACKUP_COL,backupRef.id+"_event");
  const timestamp=Date.now();
  let attempts=0, result, writeQueued=false;
  try { result=await runTransaction(db,async tx=>{
    attempts++;
    const main=await tx.get(GANG_DOC),event=await tx.get(EVENT_DOC);
    if(!main.exists()||czyDomyslneDane(main.data())||!event.exists())throw new Error("Brak wiarygodnych danych eventu.");
    const m=main.data(),e=event.data();
    let chosen,manifest;
    try{
      const plan=planEventImport(skan,m,e);
      chosen=selectEventImport(plan,selection);
      manifest=eventImportManifest(skan,selection);
      assertEventImportManifest(manifest,approvedManifest,chosen);
    }catch(error){if(attempts===1)error.importOutcome="rejected";throw error;}
    if(!chosen.total)return {total:0,skipped:chosen.skipped};
    writeQueued=true;
    if(chosen.changes.length){
      const fields={};
      for(const field of ["posiadaneEvent","duplikatyEvent"]){
        const changes=chosen.changes.filter(z=>z.pole===field);
        if(!changes.length)continue;
        const map=new Map(Object.entries(e[field]));
        for(const z of changes)if(z.value)map.set(z.key,true);else map.delete(z.key);
        fields[field]=Object.fromEntries(map);
      }
      tx.update(EVENT_DOC,fields);
    }
    if(chosen.circles.length){
      const circles=new Map(chosen.circles.map(c=>[c.id,c.run]));
      tx.update(GANG_DOC,"czlonkowie",m.czlonkowie.map(c=>circles.has(String(c.id))?{...c,kragEvent:circles.get(String(c.id))}:c));
    }
    tx.set(backupRef,{timestamp,powod:"przed_importem_skanu_event",data:new Date(timestamp).toLocaleString("pl-PL"),main:m,eventBackupId:eventRef.id});
    tx.set(eventRef,{timestamp,kind:"event",event:e});
    return {total:chosen.total,skipped:chosen.skipped,manifest,revision:repairContext(m)};
  }); }catch(error){if(!error.importOutcome)error.importOutcome=(!writeQueued||(attempts===1&&error.code==="permission-denied"))?"rejected":"unknown";throw error;}
  if(!result.total)return {...result,verification:null};
  const {manifest,revision,...counts}=result;
  const verification=await sprawdzSmartImportEvent(manifest);
  const repair=importRepairSessions.issue("event",lease,manifest,verification,repairDeadline("event",skan),revision);
  return {...counts,verification,...(repair?{repair}:{})};
}

// Read-only, including explicit rechecks. Never calls the importer again.
export async function sprawdzSmartImportEvent(manifest){
  const session=importRepairSessions.peek("event"),approved=structuredClone(manifest);
  // Both document versions are checked in one read-only transaction.
  // The actual repair still revalidates both documents in its write transaction.
  const verification=await verifyEventImportServer(approved,()=>readGuardServerFresh([GANG_DOC,EVENT_DOC]));
  importRepairSessions.observe("event",session,approved,verification);
  return verification;
}

// Volatile, one outstanding receipt per collection; never persisted or shared.
// An acknowledged import and its first server observation are prerequisites.
const importRepairSessions=createImportRepairSessions();
export async function naprawSmartImport(kind,token,request){
 const session=importRepairSessions.take(kind,token);
 if(!session)throw Error("Brak aktualnego potwierdzonego importu. Wykonaj nowy skan.");
 request=structuredClone(request);
 // Consumed before the first await: no automatic replay.
 const backupRef=doc(collection(db,BACKUP_COL)),eventRef=doc(db,BACKUP_COL,backupRef.id+"_event"),timestamp=Date.now();
 let queued=false;
 let result;
 try{
  result=await runTransaction(db,async tx=>{
   const main=await tx.get(GANG_DOC),event=await tx.get(EVENT_DOC);
   if(!main.exists()||czyDomyslneDane(main.data())||(kind==="event"&&!event.exists()))throw Error("Brak wiarygodnych danych.");
   const m=main.data(),e=event.exists()?event.data():null;
   if(!importRepairSessions.current(kind,session.lease))throw Error("Nowsza sesja importu. Naprawa anulowana.");
   const plan=planImportRepair(session,m,e,request);
   const fields={},source=kind==="event"?e:m;
   for(const z of plan.changes){
    if(!fields[z.pole])fields[z.pole]={...(source[z.pole]||{})};
    fields[z.pole][z.key]=true;
   }
   queued=true;
   tx.update(kind==="event"?EVENT_DOC:GANG_DOC,fields);
   tx.set(backupRef,{timestamp,powod:"przed_naprawa_importu_"+kind,data:new Date(timestamp).toLocaleString("pl-PL"),main:m,eventBackupId:event.exists()?eventRef.id:null});
   if(event.exists())tx.set(eventRef,{timestamp,kind:"event",event:e});
   return {repairedCards:plan.cards,repairedFlags:plan.changes.length};
  },{maxAttempts:1});
 }catch(error){error.importOutcome=queued?"unknown":"rejected";throw error;}
 const verification=await (kind==="event"?sprawdzSmartImportEvent(session.manifest):sprawdzSmartImport(session.manifest));
 // Only allow a second explicit partial repair if the remaining report equals
 // the original report minus the deliberately repaired cards.
 const remaining=session.report.mismatches.filter(d=>!request.keys.includes(d.key));
 const repair=verification.status==="mismatch"&&JSON.stringify(verification.mismatches)===JSON.stringify(remaining)?importRepairSessions.issue(kind,session.lease,session.manifest,verification,session.deadline,session.revision):null;
 return {...result,verification,repair};
}

// === GANGI 2.0: aktywny sezon i odrębne archiwa ===
const POROWNANIE_DOC = doc(db, "gang", "porownanie");
const SEZONY_GANGOW_DOC = doc(db, "gang", "porownanie_sezony");
const LEGACY_SEZON = "legacy";
const sezonRef = id => doc(db, "gang", "porownanie_sezon_" + id);
const aktywnyRef = id => id === LEGACY_SEZON ? POROWNANIE_DOC : sezonRef(id);
const odczytSezonow = snap => {
  if (!snap.exists()) return {aktywny: LEGACY_SEZON, historia: []};
  const d = snap.data();
  const poprawneId = id => typeof id==="string" && /^[a-zA-Z0-9_-]{1,128}$/.test(id);
  if (!poprawneId(d.aktywny) || !Array.isArray(d.historia) ||
    d.historia.some(s=>!poprawneId(s?.id)||s.id===d.aktywny||!Number.isSafeInteger(s.zakonczono)||s.zakonczono<=0||s.zakonczono>8640000000000000||!Number.isSafeInteger(s.gangow)||s.gangow<0) ||
    new Set(d.historia.map(s=>s.id)).size!==d.historia.length) throw new Error("Nieprawidłowy indeks sezonów GANGI.");
  return d;
};
export function subscribeSezonyGangow(callback, onError) {
  return onSnapshot(SEZONY_GANGOW_DOC, {includeMetadataChanges:true}, snap => {
    try { callback(odczytSezonow(snap),{ready:snap.exists()&&!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites,fromCache:snap.metadata.fromCache}); } catch(e) { onError?.(e); }
  }, onError);
}
export function subscribePorownanieSezon(id, archiwalny, callback, onError) {
  return onSnapshot(archiwalny ? sezonRef(id) : aktywnyRef(id), snap => {
    if (!snap.exists() && (archiwalny || id !== LEGACY_SEZON)) {
      onError?.(new Error("Brak dokumentu sezonu GANGI.")); return;
    }
    callback(snap.data()?.gangi || {});
  }, onError);
}

// Porównanie całego oczekiwanego rekordu chroni również przed równoległą edycją
// tego samego gangu. Zmiany innych gangów nie są nadpisywane.
async function zmienGangPorownanie(id, nowy, sezon, przed) {
  try {
    return await runTransaction(db, async tx => {
      const index = odczytSezonow(await tx.get(SEZONY_GANGOW_DOC));
      if (index.aktywny !== sezon) return false;
      const ref = aktywnyRef(sezon), snap = await tx.get(ref);
      if (!snap.exists() && sezon !== LEGACY_SEZON) return false;
      const gangi = {...(snap.data()?.gangi || {})};
      if (rowSignature(gangi[id] || null) !== rowSignature(przed || null)) return false;
      if (nowy) {
        if (nowy.nasz) for (const [k,g] of Object.entries(gangi)) {
          if (k !== id && g.nasz) gangi[k] = {...g, nasz:false};
        }
        gangi[id] = nowy;
      } else delete gangi[id];
      if (snap.exists()) tx.update(ref, "gangi", gangi);
      else tx.set(ref, {gangi});
      return true;
    });
  } catch(e) { console.error("Błąd zapisu GANGI:",e); return false; }
}
export const zapiszGangPorownanie = (gang, sezon, przed) => zmienGangPorownanie(gang.id, gang, sezon, przed);
export const usunGangPorownanie = (id, sezon, przed) => zmienGangPorownanie(id, null, sezon, przed);

// Jawna korekta interpretacji OCR; surowe pomiary archiwalne nadal tylko do odczytu.
// Sprawdzenie oczekiwanego rekordu chroni przed zmianami z innego urządzenia.
export async function zapiszDecyzjeNickow(id,sezon,archiwalny,przed,a,b,typ){
 return runTransaction(db,async tx=>{
   const index=odczytSezonow(await tx.get(SEZONY_GANGOW_DOC));
   if(archiwalny?!index.historia.some(s=>s.id===sezon):index.aktywny!==sezon)throw Error("Sezon się zmienił. Odśwież widok.");
   const ref=archiwalny?sezonRef(sezon):aktywnyRef(sezon),snap=await tx.get(ref);
   const aktualny=snap.data()?.gangi?.[id];
   if(!aktualny||rowSignature(aktualny)!==rowSignature(przed))throw Error("Dane gangu się zmieniły. Odśwież widok.");
   const decyzje=zmienDecyzjeNickow(aktualny,a,b,typ);
   tx.update(ref,new FieldPath("gangi",id,"decyzjeNickow"),decyzje);
   return true;
 });
}

// Wszystkie dotychczasowe operacje resetu oraz przełączenie GANGI w jednej transakcji.
// Nie używać stanu React jako źródła archiwum. Identyfikator oczekiwany blokuje ponowienie
// operacji po sukcesie oraz reset z drugiego, nieodświeżonego widoku.
// Only the dedicated transaction changes the current strategy; stale clients
// cannot overwrite a newer choice, reset or restored backup.
export async function saveWarStrategy(request){
  const now=Date.now(),newEpoch=doc(collection(db,"gang")).id;
  return runTransaction(db,async tx=>{
    const snap=await tx.get(GANG_DOC);
    if(!snap.exists())throw Error("Brak danych gangu.");
    const plan=planWarStrategyChange({...request,main:snap.data(),now,newEpoch});
    if(plan.changed)tx.update(GANG_DOC,{[WAR_STRATEGY_FIELD]:plan.next});
    return true;
  });
}
export async function resetSezonAtomowo(oczekiwany, kto) {
  const nowyId = doc(collection(db,"gang")).id;
  const data = Date.now(), dzien = new Date(data).toLocaleDateString("pl-PL");
  const result=await runTransaction(db, async tx => {
    const main = await tx.get(GANG_DOC);
    const index = odczytSezonow(await tx.get(SEZONY_GANGOW_DOC));
    if (!main.exists() || !Array.isArray(main.data().talie)) throw new Error("Brak wiarygodnych danych głównych.");
    if (index.aktywny !== oczekiwany) throw new Error("Sezon już się zmienił. Odśwież widok.");
    const staryRef = aktywnyRef(index.aktywny);
    const stary = await tx.get(staryRef);
    if (!stary.exists() && index.aktywny !== LEGACY_SEZON) throw new Error("Brak dokumentu aktywnego sezonu.");
    const d = main.data(), gangi = stary.data()?.gangi || {}, w = d.aktywnaWymiana;
    if(isGuardedEventPlan(w))throw Error("Najpierw zakończ EVENT V4 w dedykowanym module.");
    const hs = w ? await tx.get(HISTORIA_DOC) : null;
    const maDane = Object.keys(gangi).length || (d.walki||[]).length || d[WAR_STRATEGY_FIELD]?.changes?.length || w ||
      Object.keys(d.posiadane||{}).length || Object.keys(d.duplikaty||{}).length ||
      d.talie.some(t => t.nazwa || (t.karty||[]).length);
    if (!maDane) throw new Error("Bieżący sezon jest pusty. Nie wykonano ponownego resetu.");
    const talie = d.talie.map(t => {
      const wynik = {id:t.id,numer:t.numer,nazwa:"",nagroda_amunicja:t.nagroda_amunicja||0,karty:[]};
      for (const k of rewardFields(t).slice(1)) if (t[k] !== undefined) wynik[k]=t[k];
      return Object.fromEntries(Object.entries(wynik).filter(([,v])=>v!==undefined));
    });
    const historia = [...index.historia];
    if (Object.keys(gangi).length) {
      // Legacy copy is detached from the path written by older app versions.
      // Later seasons already have an independent document: no duplicate copy.
      if (index.aktywny === LEGACY_SEZON) tx.set(sezonRef(LEGACY_SEZON), {gangi});
      historia.unshift({id:index.aktywny, zakonczono:data, gangow:Object.keys(gangi).length});
    }
    if (w) {
      const poprzednie = JSON.parse(hs.data()?.historia||"[]");
      const wpis={id:data,idRozpiski:idRozpiski(w),data:w.data||new Date(data).toISOString(),typWymiany:w.typWymiany||"",wymiany:w.wymiany||[],potwierdzone:w.potwierdzone||{},potwierdzonychCount:Object.values(w.potwierdzone||{}).filter(Boolean).length,lacznieWymian:(w.wymiany||[]).length,logiPotwierdzen:logiRozpiski(w),zamknietaPrzez:String(kto||"nieznany"),powodZamkniecia:"zamkniecie",...(w.fairRound?{fairRound:w.fairRound}:{})};
      tx.set(HISTORIA_DOC,{historia:JSON.stringify([wpis,...poprzednie.filter(x=>x.idRozpiski!==wpis.idRozpiski)].slice(0,50))});
    }
    const archiwumWalk = [...(d.archiwumWalk||[])];
    if ((d.walki||[]).length||d[WAR_STRATEGY_FIELD]?.changes?.length) archiwumWalk.push({sezon:dzien,data,walki:d.walki||[],...(d[WAR_STRATEGY_FIELD]!=null?{[WAR_STRATEGY_FIELD]:d[WAR_STRATEGY_FIELD]}:{})});
    const fields={posiadane:{},duplikaty:{},aktywnaWymiana:null,walki:[],talie,archiwumWalk,[WAR_STRATEGY_FIELD]:{...emptyWarStrategy(nowyId),...(["asia","europe"].includes(d[WAR_STRATEGY_FIELD]?.region)?{region:d[WAR_STRATEGY_FIELD].region}:{})}};
    if(Object.prototype.hasOwnProperty.call(d,MEMBERSHIP_FIELD))fields[MEMBERSHIP_FIELD]=emptyMembership(d.czlonkowie,nowyId);
    if(Object.prototype.hasOwnProperty.call(d,WAR_IDENTITY_FIELD))fields[WAR_IDENTITY_FIELD]=deleteField();
    tx.update(GANG_DOC,fields);
    tx.set(sezonRef(nowyId),{gangi:{}});
    tx.set(SEZONY_GANGOW_DOC,{aktywny:nowyId,historia,rozpoczeto:data});
    return {nowyId,closedId:w?idRozpiski(w):null};
  });
  if(result.closedId)finalizeExchangeAfterCommit(result.closedId);
  return result.nowyId;
}


// Niezależna kopia GANGI: zawiera bieżący sezon i wszystkie zakończone sezony.
// Odczyt transakcyjny, bez zapisu. Format samodzielnej kopii pozostaje bez zmian.
export async function pobierzKopieGangow() {
  const data = Date.now();
  return runTransaction(db, async tx => {
    const index = odczytSezonow(await tx.get(SEZONY_GANGOW_DOC));
    const active = await tx.get(aktywnyRef(index.aktywny));
    if (!active.exists() && index.aktywny !== LEGACY_SEZON) throw new Error("Brak bieżącego sezonu.");
    const historia = [];
    for (const s of index.historia) {
      const snap = await tx.get(sezonRef(s.id));
      if (!snap.exists()) throw new Error("Niepełne archiwum: " + s.id);
      historia.push({...s,gangi:snap.data().gangi || {}});
    }
    return {typ:"family-gangi",wersja:1,data,aktualny:{id:index.aktywny,gangi:active.data()?.gangi || {}},historia};
  });
}

// Przywrócenie z kopii jest celowo NIEDESTRUKCYJNE: wyłącznie jako dodatkowe
// archiwa. Nie zastępuje aktywnego sezonu ani nie usuwa istniejącej historii.
export async function przywrocKopieGangowDoHistorii(kopia) {
  // The combined JSON can also be selected in the existing GANGI importer.
  if (kopia?.wersja === "2.0" && kopia.gangi?.typ === "family-gangi") kopia = kopia.gangi;
  const mapa = x => x && typeof x === "object" && !Array.isArray(x);
  const idOk = x => typeof x === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(x);
  const znacznikOk = n => Number.isSafeInteger(n) && n > 0 && n <= 8640000000000000;
  if (kopia?.typ !== "family-gangi" || kopia.wersja !== 1 || !znacznikOk(kopia.data) || !mapa(kopia.aktualny) || !Array.isArray(kopia.historia) || kopia.historia.length > 100) throw new Error("Nieprawidłowa lub zbyt duża kopia GANGI.");
  const sezony = [{...kopia.aktualny,zakonczono:kopia.data},...kopia.historia];
  if (new Set(sezony.map(s=>s?.id)).size !== sezony.length || sezony.some(s=>!idOk(s?.id) || !znacznikOk(s.zakonczono) || !mapa(s.gangi) || Object.entries(s.gangi).some(([id,g])=>typeof id!=="string" || !id || id.length>200 || ["__proto__","constructor","prototype"].includes(id) || !mapa(g) || g.id!==id || typeof g.nazwa!=="string" || !Array.isArray(g.snapshoty) || g.snapshoty.some(x=>!mapa(x)||typeof x.data!=="string"||!Array.isArray(x.gracze))))) throw new Error("Nieprawidłowe dane sezonów w kopii.");
  const doImportu = sezony.filter(s=>Object.keys(s.gangi).length).map(s=>({
    ...s, nowyId:doc(collection(db,"gang")).id, importKey:kopia.data+":"+s.id
  }));
  return runTransaction(db, async tx => {
    const index = odczytSezonow(await tx.get(SEZONY_GANGOW_DOC));
    const historia = [...index.historia];
    let liczba=0;
    for (const s of doImportu) {
      if (historia.some(h=>h.importKey===s.importKey)) continue;
      tx.set(sezonRef(s.nowyId),{gangi:s.gangi});
      historia.push({id:s.nowyId,zakonczono:s.zakonczono,gangow:Object.keys(s.gangi).length,importKey:s.importKey,odzyskany:true});
      liczba++;
    }
    if (liczba) tx.set(SEZONY_GANGOW_DOC,{...index,historia:historia.sort((a,b)=>b.zakonczono-a.zakonczono)});
    return liczba;
  });
}

// === GANGI CLASSIC: strictly independent namespace. Never fall back to modern GANGI. ===
const CLASSIC_INDEX_DOC = doc(db,"gang","porownanie_classic_sezony");
const CLASSIC_ACTIVE_DOC = doc(db,"gang","porownanie_classic");
const classicSeasonRef = id => doc(db,"gang","porownanie_classic_sezon_"+id);
const classicActiveRef = id => id===LEGACY_SEZON ? CLASSIC_ACTIVE_DOC : classicSeasonRef(id);
function subscribeClassicSeasons(callback, onError) {
  return onSnapshot(CLASSIC_INDEX_DOC, {includeMetadataChanges:true}, snap => {
    try { callback(odczytSezonow(snap)); } catch(e) { onError?.(e); }
  }, onError);
}
function subscribeClassicSeason(id, archiwalny, callback, onError) {
  return onSnapshot(archiwalny ? classicSeasonRef(id) : classicActiveRef(id), snap => {
    if (!snap.exists() && (archiwalny || id !== LEGACY_SEZON)) {
      onError?.(new Error("Brak dokumentu sezonu GANGI.")); return;
    }
    callback(snap.data()?.gangi || {});
  }, onError);
}

// Porównanie całego oczekiwanego rekordu chroni również przed równoległą edycją
// tego samego gangu. Zmiany innych gangów nie są nadpisywane.
async function zmienClassicGang(id, nowy, sezon, przed) {
  try {
    return await runTransaction(db, async tx => {
      const index = odczytSezonow(await tx.get(CLASSIC_INDEX_DOC));
      if (index.aktywny !== sezon) return false;
      const ref = classicActiveRef(sezon), snap = await tx.get(ref);
      if (!snap.exists() && sezon !== LEGACY_SEZON) return false;
      const gangi = {...(snap.data()?.gangi || {})};
      if (rowSignature(gangi[id] || null) !== rowSignature(przed || null)) return false;
      if (nowy) {
        if (nowy.nasz) for (const [k,g] of Object.entries(gangi)) {
          if (k !== id && g.nasz) gangi[k] = {...g, nasz:false};
        }
        gangi[id] = nowy;
      } else delete gangi[id];
      if (snap.exists()) tx.update(ref, "gangi", gangi);
      else tx.set(ref, {gangi});
      return true;
    });
  } catch(e) { console.error("Błąd zapisu GANGI CLASSIC:",e); return false; }
}
const saveClassicGang = (gang, sezon, przed) => zmienClassicGang(gang.id, gang, sezon, przed);
const deleteClassicGang = (id, sezon, przed) => zmienClassicGang(id, null, sezon, przed);


async function exportClassicGangs() {
  const data = Date.now();
  return runTransaction(db, async tx => {
    const index = odczytSezonow(await tx.get(CLASSIC_INDEX_DOC));
    const active = await tx.get(classicActiveRef(index.aktywny));
    if (!active.exists() && index.aktywny !== LEGACY_SEZON) throw new Error("Brak bieżącego sezonu.");
    const historia = [];
    for (const s of index.historia) {
      const snap = await tx.get(classicSeasonRef(s.id));
      if (!snap.exists()) throw new Error("Niepełne archiwum: " + s.id);
      historia.push({...s,gangi:snap.data().gangi || {}});
    }
    return {typ:"family-gangi-classic",wersja:1,data,aktualny:{id:index.aktywny,gangi:active.data()?.gangi || {}},historia};
  });
}

// Przywrócenie z kopii jest celowo NIEDESTRUKCYJNE: wyłącznie jako dodatkowe
// archiwa. Nie zastępuje aktywnego sezonu ani nie usuwa istniejącej historii.
async function importClassicGangs(kopia) {
  // Reject modern and combined exports. Classic imports are explicit and isolated.
  const mapa = x => x && typeof x === "object" && !Array.isArray(x);
  const idOk = x => typeof x === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(x);
  const znacznikOk = n => Number.isSafeInteger(n) && n > 0 && n <= 8640000000000000;
  if (kopia?.typ !== "family-gangi-classic" || kopia.wersja !== 1 || !znacznikOk(kopia.data) || !mapa(kopia.aktualny) || !Array.isArray(kopia.historia) || kopia.historia.length > 100) throw new Error("Nieprawidłowa lub zbyt duża kopia GANGI.");
  const sezony = [{...kopia.aktualny,zakonczono:kopia.data},...kopia.historia];
  if (new Set(sezony.map(s=>s?.id)).size !== sezony.length || sezony.some(s=>!idOk(s?.id) || !znacznikOk(s.zakonczono) || !mapa(s.gangi) || Object.entries(s.gangi).some(([id,g])=>typeof id!=="string" || !id || id.length>200 || ["__proto__","constructor","prototype"].includes(id) || !mapa(g) || g.id!==id || typeof g.nazwa!=="string" || !Array.isArray(g.snapshoty) || g.snapshoty.some(x=>!mapa(x)||typeof x.data!=="string"||!Array.isArray(x.gracze))))) throw new Error("Nieprawidłowe dane sezonów w kopii.");
  const doImportu = sezony.filter(s=>Object.keys(s.gangi).length).map(s=>({
    ...s, nowyId:doc(collection(db,"gang")).id, importKey:kopia.data+":"+s.id
  }));
  return runTransaction(db, async tx => {
    const index = odczytSezonow(await tx.get(CLASSIC_INDEX_DOC));
    const historia = [...index.historia];
    let liczba=0;
    for (const s of doImportu) {
      if (historia.some(h=>h.importKey===s.importKey)) continue;
      tx.set(classicSeasonRef(s.nowyId),{gangi:s.gangi});
      historia.push({id:s.nowyId,zakonczono:s.zakonczono,gangow:Object.keys(s.gangi).length,importKey:s.importKey,odzyskany:true});
      liczba++;
    }
    if (liczba) tx.set(CLASSIC_INDEX_DOC,{...index,historia:historia.sort((a,b)=>b.zakonczono-a.zakonczono)});
    return liczba;
  });
}


async function resetClassicSeason(expected){
  const next=doc(collection(db,"gang")).id, data=Date.now();
  return runTransaction(db,async tx=>{
    const index=odczytSezonow(await tx.get(CLASSIC_INDEX_DOC));
    if(index.aktywny!==expected)throw Error("Sezon starej wersji już się zmienił. Odśwież widok.");
    const snap=await tx.get(classicActiveRef(expected));
    if(!snap.exists()&&expected!==LEGACY_SEZON)throw Error("Brak dokumentu aktywnego sezonu.");
    const gangi=snap.data()?.gangi||{};
    if(!Object.keys(gangi).length)throw Error("Bieżący sezon starej wersji jest pusty.");
    if(expected===LEGACY_SEZON)tx.set(classicSeasonRef(expected),{gangi});
    const historia=[{id:expected,zakonczono:data,gangow:Object.keys(gangi).length},...index.historia];
    tx.set(classicSeasonRef(next),{gangi:{}});
    tx.set(CLASSIC_INDEX_DOC,{aktywny:next,historia,rozpoczeto:data});
    return next;
  });
}
export const gangiClassicStorage=Object.freeze({
  seasons:subscribeClassicSeasons,season:subscribeClassicSeason,
  save:saveClassicGang,remove:deleteClassicGang,export:exportClassicGangs,
  import:importClassicGangs,reset:resetClassicSeason
});

// === TALIE: uzupełnianie pustego miejsca po resecie, bez zmiany nagród ===
export const polaNagrodTalii = ["nagroda_amunicja","nagroda_amunicja_k2","nagroda_amunicja_k3","nagroda_amunicja_k4","nagroda_amunicja_k5"];
const numerTaliiSezonowej = v => {
  if (typeof v !== "string" && typeof v !== "number") return null;
  if (!String(v).trim() || !/^\d+$/.test(String(v).trim())) return null;
  const n=Number(v);
  return Number.isSafeInteger(n)&&n>0?n:null;
};
const pustaTaliaSezonowa = t => typeof t.nazwa==="string" && !t.nazwa.trim() && Array.isArray(t.karty) && !t.karty.length;
export function celTaliiSezonowej(talie,numer) {
  const n=numerTaliiSezonowej(numer);
  if(n===null)return {typ:"nieprawidlowy"};
  const matches=(talie||[]).filter(t=>numerTaliiSezonowej(t.numer)===n);
  if(matches.length>1)return {typ:"duplikat",numer:n};
  if(!matches.length)return {typ:"nowa",numer:n};
  const talia=matches[0];
  return {typ:pustaTaliaSezonowa(talia)?"pusta":"zajeta",numer:n,talia};
}
// Porównujemy strukturę (nie nagrody). Jeżeli w trakcie zapisu ktoś edytował
// nagrody, zachowujemy najnowsze wartości z serwera, nie kopię z formularza.
const strukturaTalii = t => t ? {id:t.id,numer:t.numer,nazwa:t.nazwa,karty:t.karty} : null;
export async function zapiszTalieSezonowa({numer,nazwa,karty,id,noweNagrody={},oczekiwana=null,tryb="ocr",potwierdzono=false,eventowy=false,oczekiwanyEvent}) {
  const n=numerTaliiSezonowej(numer), name=typeof nazwa==="string"?nazwa.trim():"";
  if(n===null||!name||!["ocr","recznie"].includes(tryb)||!Array.isArray(karty)||
    (tryb==="ocr"&&(!karty.length||(eventowy&&karty.length!==9)))||(tryb==="recznie"&&karty.length)||
    karty.some(k=>typeof k?.nazwa!=="string"||!k.nazwa.trim()||!["złota","diamentowa"].includes(k.typ)||(eventowy&&k.typ!=="diamentowa"))||
    new Set(karty.map(k=>normNick(k.nazwa).trim())).size!==karty.length) throw new Error("Nieprawidłowy numer, nazwa lub lista kart.");
  return runTransaction(db,async tx=>{
    const ref=eventowy?EVENT_DOC:GANG_DOC,pole=eventowy?"talieEvent":"talie";
    const snap=await tx.get(ref),d=snap.data()||{};
    if(eventowy&&epokaEventu(d)!==oczekiwanyEvent)throw new Error("Event się zmienił. Wczytaj screen ponownie.");
    if((!eventowy&&!snap.exists())||(snap.exists()&&!Array.isArray(d[pole])))throw new Error("Brak wiarygodnych danych talii.");
    const talie=d[pole]||[],cel=celTaliiSezonowej(talie,n);
    if(cel.typ==="duplikat")throw new Error("Numer talii jest powielony. Najpierw rozwiąż konflikt.");
    if(rowSignature(strukturaTalii(cel.talia))!==rowSignature(strukturaTalii(oczekiwana)))throw new Error("Talia zmieniła się na innym urządzeniu. Sprawdź dane i spróbuj ponownie.");
    if(talie.some(t=>t.id!==cel.talia?.id&&normNick(t.nazwa).trim()===normNick(name).trim()))throw new Error("Talia o tej nazwie istnieje pod innym numerem.");
    let wynik, next;
    if(cel.talia){
      const stara=cel.talia;
      if(cel.typ==="zajeta"){
        if(tryb!=="ocr"||!potwierdzono||normNick(stara.nazwa).trim()!==normNick(name).trim())throw new Error("Numer zajęty przez istniejącą talię. Nie nadpisano danych.");
        // Zostaw nazwę i identyfikator istniejącej talii. Zmiana kart z zapisanym
        // stanem kolekcji wymaga osobnego, świadomego procesu migracji kart.
        const maKarty=Object.keys(d[eventowy?"posiadaneEvent":"posiadane"]||{}).concat(Object.keys(d[eventowy?"duplikatyEvent":"duplikaty"]||{})).some(k=>k.includes("_"+stara.id+"_"));
        if(maKarty&&rowSignature(stara.karty)!==rowSignature(karty))throw new Error("Talia ma już zapisane karty graczy. Nie zastępujemy jej listy przez OCR.");
        wynik={...stara,karty};
      }else{
        wynik={...stara,nazwa:name,karty};
      }
      next=talie.map(t=>t.id===stara.id?wynik:t);
      if(talie.filter(t=>t.id===stara.id).length!==1)throw new Error("Powielony identyfikator talii.");
    }else{
      if(typeof id!=="string"||!id||talie.some(t=>t.id===id))throw new Error("Nieprawidłowy identyfikator nowej talii.");
      const nagrody={nagroda_amunicja:0};
      for(const pole of rewardFields(noweNagrody)){
        const val=noweNagrody[pole];
        if(val===undefined||val===null||val==="")continue;
        if(!/^\d+$/.test(String(val).trim())||!Number.isSafeInteger(Number(val)))throw new Error("Nagroda musi być nieujemną liczbą całkowitą.");
        nagrody[pole]=Number(val);
      }
      wynik={id,numer:n,nazwa:name,karty,...nagrody};
      next=[...talie,wynik];
    }
    if(snap.exists())tx.update(ref,pole,next);
    else tx.set(ref,{talieEvent:next,posiadaneEvent:{},duplikatyEvent:{},eventEpoch:oczekiwanyEvent});
    return wynik;
  });
}

// Event ma własny cykl życia, niezależny od zwykłego sezonu.
// Brak archiwum eventów; przed resetem właściciel pobiera zwykły backup.
export const epokaEventu=d=>typeof d?.eventEpoch==="string"&&d.eventEpoch?d.eventEpoch:"legacy";
export async function resetEventAtomowo(oczekiwanyEvent,oczekiwaneTalie,{zwrocDane=false}={}){
  const next=doc(collection(db,"gang")).id;
  return runTransaction(db,async tx=>{
    const main=await tx.get(GANG_DOC),event=await tx.get(EVENT_DOC);
    if(!main.exists()||!event.exists())throw new Error("Brak danych eventu.");
    const m=main.data(),e=event.data(),talie=e.talieEvent;
    if(epokaEventu(e)!==oczekiwanyEvent||rowSignature(talie)!==rowSignature(oczekiwaneTalie))throw new Error("Dane eventu zmieniły się. Odśwież i sprawdź ponownie.");
    if(!Array.isArray(talie)||!talie.length||!Array.isArray(m.czlonkowie))throw new Error("Brak wiarygodnego katalogu eventu.");
    if(m.aktywnaWymiana?.typWymiany==="event"||isGuardedEventPlan(m.aktywnaWymiana))throw new Error("Najpierw zakończ aktywną wymianę eventową.");
    const numery=talie.map(t=>numerTaliiSezonowej(t.numer));
    if(numery.includes(null)||new Set(numery).size!==talie.length||new Set(talie.map(t=>t.id)).size!==talie.length||talie.some(t=>!t.id||!Array.isArray(t.karty)))throw new Error("Konflikt numerów lub identyfikatorów talii eventowych.");
    if(!talie.some(t=>t.nazwa||t.karty.length)&&!Object.keys(e.posiadaneEvent||{}).length&&!Object.keys(e.duplikatyEvent||{}).length)throw new Error("Event jest już pusty.");
    const fields={talieEvent:talie.map(t=>({...t,nazwa:"",karty:[]})),posiadaneEvent:{},duplikatyEvent:{},eventEpoch:next};
    tx.update(EVENT_DOC,fields);
    // Krąg zwykłego sezonu i wszystkie inne pola pozostają bez zmian.
    tx.update(GANG_DOC,"czlonkowie",m.czlonkowie.map(c=>Object.prototype.hasOwnProperty.call(c,"kragEvent")?{...c,kragEvent:1}:c));
    return zwrocDane?{...e,...fields}:next;
  });
}
