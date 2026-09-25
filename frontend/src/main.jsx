import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Register the PWA service worker - see public/service-worker.js for what
// it does (and deliberately doesn't do). Guarded by the standard
// feature-check + `PROD` so a local `npm run dev` session doesn't register
// a service worker that can interfere with Vite's own dev server/HMR;
// it activates on the built app served over the ngrok HTTPS tunnel, which
// is exactly the "Add to Home Screen on the demo phone" case this is for.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch((err) => {
      console.warn('Service worker registration failed (PWA install may not work):', err);
    });
  });
}
