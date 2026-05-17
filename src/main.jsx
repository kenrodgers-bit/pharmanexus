import { StrictMode } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import App from './App.jsx';
import './index.css';
import { syncPendingSales } from './services/sync.js';

registerSW({ immediate: true });

ReactDOM.createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

window.addEventListener('online', () => {
  syncPendingSales().catch((error) => console.warn('Online sync failed', error));
});
