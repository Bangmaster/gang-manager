import React from "react";
import WalkiViewContent from "./WalkiViewContent";
import {zapiszAutoBackup} from "./firebase";
// Legacy entry retains its original backup behavior. Secure shell imports the presentation directly.
export {wolajGeminiObraz,nastepnyKlucz,obliczPodsumowanieSezonu,obliczDaneKartowe} from "./WalkiViewContent";
export default function WalkiView(props){return <WalkiViewContent {...props} zapiszAutoBackup={zapiszAutoBackup}/>;}
