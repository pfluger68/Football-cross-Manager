import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relativa: funciona en GitHub Pages, en Electron/Tauri (Windows) y en Capacitor (Android)
export default defineConfig({
  base: './',
  plugins: [react()],
  // three.js se usa sólo en la vista 3D (carga diferida); se pre-optimiza para que el servidor de desarrollo no recargue la página
  optimizeDeps: { include: ['three'] },
});
