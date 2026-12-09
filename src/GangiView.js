import React from "react";
import { subscribeSezonyGangow, subscribePorownanieSezon, zapiszGangPorownanie, usunGangPorownanie, pobierzKopieGangow, przywrocKopieGangowDoHistorii, zapiszDecyzjeNickow } from "./firebase";
import GangiViewContent from "./GangiViewContent";
const liveSubscriptions={seasons:subscribeSezonyGangow,season:subscribePorownanieSezon};
const services={zapiszGangPorownanie,usunGangPorownanie,pobierzKopieGangow,przywrocKopieGangowDoHistorii,zapiszDecyzjeNickow};
export default function GangiView({subscriptions=liveSubscriptions,...props}){return <GangiViewContent {...props} subscriptions={subscriptions} services={services}/>;}
