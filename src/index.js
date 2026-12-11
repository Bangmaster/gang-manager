import React from "react";
import ReactDOM from "react-dom/client";
import PlayerProfileDemo from "./PlayerProfileDemo";
import VersionGate from "./VersionGate";
ReactDOM.createRoot(document.getElementById("root")).render(<VersionGate><PlayerProfileDemo/></VersionGate>);
