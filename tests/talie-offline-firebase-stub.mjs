// Offline tester: no backend. Slot rules are the real ones, lifted from src/firebase.js at build time.
export * from "./talie-offline-reguly.gen.mjs";
const brak=async()=>{throw new Error("Tester nie ma bazy.");};
export const zapiszTalieSezonowa=brak,resetEventAtomowo=brak;
