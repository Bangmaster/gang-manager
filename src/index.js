import React from "react";
import ReactDOM from "react-dom/client";
import IntelligenceDemo from "./IntelligenceDemo";
import ReportVisualDemo from "./ReportVisualDemo";
import VersionGate from "./VersionGate";
const intel=new URLSearchParams(window.location.search).get("view")==="intelligence";
ReactDOM.createRoot(document.getElementById("root")).render(<VersionGate>{intel?<IntelligenceDemo/>:<ReportVisualDemo/>}</VersionGate>);
