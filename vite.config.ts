import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // `npm run dev` needs `npm run dev:api` running next to it for the shared data.
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:8787' } },
});
