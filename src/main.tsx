import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// Después de publicar una versión nueva, una pestaña vieja puede no encontrar partes del juego
// (por ejemplo la vista 3D): se recarga sola (el partido en curso se retoma donde iba).
window.addEventListener('vite:preloadError', (ev) => {
  try {
    const last = Number(sessionStorage.getItem('fcm-reloaded') ?? 0);
    if (Date.now() - last < 30_000) return;
    sessionStorage.setItem('fcm-reloaded', String(Date.now()));
  } catch {
    /* sin almacenamiento */
  }
  ev.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
