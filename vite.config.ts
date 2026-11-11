import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base relativa: funciona en GitHub Pages, en Electron/Tauri (Windows) y en Capacitor (Android)
export default defineConfig({
  base: './',
  plugins: [react()],
});
