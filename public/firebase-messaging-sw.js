importScripts('https://www.gstatic.com/firebasejs/10.7.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: "AIzaSyBFkrpSF7BX4VNbbNRPYg5I30T0OZmODbs",
  authDomain: "gang-wymiana.firebaseapp.com",
  projectId: "gang-wymiana",
  storageBucket: "gang-wymiana.firebasestorage.app",
  messagingSenderId: "563645431220",
  appId: "1:563645431220:web:f5a98aff554858737dc6e1"
});

const messaging = firebase.messaging();

// FCM displays notification payloads in the background itself.
// Only data-only messages need an explicit notification here.
messaging.onBackgroundMessage(function(payload) {
  if (payload.notification || !payload.data?.title) return;
  return self.registration.showNotification(payload.data.title, {
    body: payload.data.body || '',
    icon: '/logo192.png', badge: '/logo192.png',
    vibrate: [200, 100, 200],
  });
});
