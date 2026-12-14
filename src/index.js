import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import VersionGate from "./VersionGate";
import { register } from "./serviceWorkerRegistration";

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<VersionGate><App /></VersionGate>);

// Zarejestruj Service Worker — włącza PWA i cache
register();
