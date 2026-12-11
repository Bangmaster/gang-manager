import React from 'react';
import ReactDOM from 'react-dom/client';
import VersionGate from './VersionGate';
import {EventV4Demo} from './EventV4Preview';
// Synthetic-only lab. No App, Firebase, service worker, upload or publication.
ReactDOM.createRoot(document.getElementById('root')).render(<VersionGate><EventV4Demo/></VersionGate>);
