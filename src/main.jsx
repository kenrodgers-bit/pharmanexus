import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import { syncPendingSales } from './services/sync.js'

ReactDOM.createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then((registration) => {
      if ('sync' in registration && navigator.onLine) {
        registration.sync.register('kemistpos-sync').catch(() => {});
      }
    }).catch((error) => {
      console.warn('Service worker registration failed', error);
    });
  });

  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data?.type === 'SYNC_REQUESTED') {
      syncPendingSales().catch((error) => console.warn('Background sync failed', error));
    }
  });
}

window.addEventListener('online', () => {
  syncPendingSales().catch((error) => console.warn('Online sync failed', error));
});
