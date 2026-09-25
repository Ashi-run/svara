import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // DEMO NOTE (Saturday, phone testing over an ngrok tunnel):
    //
    // 1. `host: true` binds Vite to 0.0.0.0 instead of just localhost, so
    //    ngrok (or a phone on the same wifi hitting your LAN IP) can reach
    //    the dev server at all.
    //
    // 2. `allowedHosts: true` disables Vite's built-in Host-header check.
    //    By default Vite 5+ REJECTS requests whose Host header isn't
    //    localhost/127.0.0.1/a name you've explicitly allow-listed, with a
    //    "Blocked request. This host is not allowed." error page. An ngrok
    //    URL's hostname (random-word-1234.ngrok-free.app) will always trip
    //    this unless it's allowed - this is the single most common reason
    //    "it works on localhost but the ngrok link just shows an error
    //    page" happens. `true` allows any host, which is fine for a
    //    time-boxed demo tunnel; for anything longer-lived, replace this
    //    with an explicit array of the specific ngrok hostname(s) instead.
    host: true,
    allowedHosts: true,
  },
  preview: {
    // Same reasoning as above, for `vite preview` (serves the production
    // build) in case that's what you tunnel instead of the dev server.
    host: true,
    allowedHosts: true,
  },
})
