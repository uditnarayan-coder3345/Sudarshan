import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { registerSW } from 'virtual:pwa-register';

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Application root element was not found.");
}

createRoot(rootElement).render(<App />);

// Defer IndexedDB/Supabase work until after the first paint.
window.setTimeout(() => {
  void import('./utils/offlineDisasterStore')
    .then(({ startOutboxAutoFlush }) => startOutboxAutoFlush())
    .catch((error) => {
      console.error('Offline outbox startup failed:', error);
    });

  void import('./services/emergencyContactsService')
    .then(({ syncEmergencyContacts }) => syncEmergencyContacts())
    .catch((error) => {
      console.error('Emergency contact sync failed:', error);
    });
}, 1500);

// Register service worker
registerSW({ 
  immediate: true,
  onRegistered(r) {
    if (r) {
      setInterval(() => {
        r.update();
      }, 60 * 60 * 1000); // Check for updates every hour
    }
  }
});
