// The Authentic Sunnah — Production Firebase SDK Logging Configuration
const firebaseConfig = {
  apiKey: "AIzaSyBpJH1QSNru-5zfVJO85JCHwSPaBECDB9I",
  authDomain: "the-authentic-sunnah-877dd.firebaseapp.com",
  projectId: "the-authentic-sunnah-877dd",
  storageBucket: "the-authentic-sunnah-877dd.firebasestorage.app",
  messagingSenderId: "501066890046",
  appId: "1:501066890046:web:d2a93b0c49760e49fe4a6f",
  measurementId: "G-8B6QR4QPZN"
};

// Initialize Firebase Web App Service Configuration bindings cleanly on startup
try {
  if (typeof firebase !== 'undefined') {
    if (!firebase.apps || !firebase.apps.length) {
      firebase.initializeApp(firebaseConfig);
    }
    if (typeof firebase.analytics === 'function') {
      firebase.analytics();
    }
  }
} catch (error) {
  // Asynchronous non-blocking safety guard so background telemetry never blocks UI or microphone speech capture
  console.warn('Firebase analytics initialization non-blocking notice:', error);
}
