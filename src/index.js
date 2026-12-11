import React from "react";
import ReactDOM from "react-dom/client";
import GangiDualView from "./GangiDualView";
import VersionGate from "./VersionGate";
import "./gangStyles.css";
const theme={"--accent":"#ffd700","--muted":"#a0a0ad","--text":"#ddd","--border":"#363646","--bg":"#0a0a12","--card":"#15151e","--card-solid":"#24242d"};
ReactDOM.createRoot(document.getElementById("root")).render(<VersionGate><main style={{...theme,color:"var(--text)",background:"var(--bg)",maxWidth:1000,margin:"auto",padding:12,fontFamily:"Arial,sans-serif",minHeight:"100vh",boxSizing:"border-box"}}>
 <header style={{color:"var(--accent)",fontWeight:900,fontSize:19,marginBottom:8}}>🛡 FAMILY | GANGI 3.1</header>
 <aside style={{fontSize:12,lineHeight:1.55,background:"#312710",border:"1px solid #8a7026",borderRadius:8,padding:10,marginBottom:12}}><b>PODGLĄD TESTOWY — bez Firebase i Gemini.</b><br/>Nowa wersja ma fikcyjne dane, stara zaczyna pusta. Wybierz dowolny obraz: OCR zwróci demonstracyjny odczyt, nie analizuje zdjęcia. Pomiary są lokalne w pamięci, znikają po odświeżeniu. Import kopii wyłączony.</aside>
 <GangiDualView isAdmin/>
</main></VersionGate>);
