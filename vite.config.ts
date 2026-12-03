import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: ['.lhr.life', '.localhost.run'],
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8787',
        configure: (proxy) => {
          proxy.on('proxyReq', (proxyReq, req) => {
            const origin = req.headers.origin
            const host = req.headers.host
            if (!origin || !host) return
            try {
              const originUrl = new URL(origin)
              if (new URL(`${originUrl.protocol}//${host}`).host === originUrl.host) {
                proxyReq.removeHeader('origin')
              }
            } catch {
              // Keep malformed Origin so the backend rejects it.
            }
          })
        },
      },
    },
  },
})
