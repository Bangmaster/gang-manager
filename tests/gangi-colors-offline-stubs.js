// This file is used only through the dedicated offline webpack aliases.
const blocked=()=>{throw Error("Operacja niedostępna w testerze offline.");};
const reject=async()=>blocked();
export const gangiClassicStorage={seasons:blocked,season:blocked,save:reject,remove:reject,reset:reject,export:reject,import:reject};
export const subscribeSezonyGangow=blocked,subscribePorownanieSezon=blocked;
export const zapiszGangPorownanie=reject,usunGangPorownanie=reject,pobierzKopieGangow=reject,przywrocKopieGangowDoHistorii=reject,zapiszDecyzjeNickow=reject;
export const wolajGeminiObraz=reject,nastepnyKlucz=()=>{};
export const pendingConfirmationWrites=()=>0,withProtectedOperation=reject;
