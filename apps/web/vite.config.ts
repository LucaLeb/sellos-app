import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const apiProxyTarget =
  process.env.VITE_API_PROXY_TARGET ?? 'http://localhost:3000';
const proxy = {
  '/api': {
    target: apiProxyTarget,
    changeOrigin: true,
  },
};

const allowedHosts = ['sellos.kravix.com.ar'];

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    allowedHosts,
    proxy,
  },
  preview: {
    port: 4173,
    strictPort: true,
    allowedHosts,
    proxy,
  },
});
