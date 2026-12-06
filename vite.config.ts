import { defineConfig } from 'vite';
// base './' so the build works from any folder (web hosting, Capacitor app)
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 1200 } });
