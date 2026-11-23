import { defineConfig } from 'vite'

// In development the lens client calls /api on its own origin and Vite proxies to the server,
// so the WebView needs no CORS and no extra network whitelist entry.
export default defineConfig({
  server: { host: true, port: 5173, proxy: { '/api': 'http://127.0.0.1:8787' } },
  build: { target: 'esnext' },
})
