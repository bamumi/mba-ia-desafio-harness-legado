import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const proxyTarget = process.env.BALCAO_API_PROXY_TARGET

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: proxyTarget ? { '/api': { target: proxyTarget } } : undefined,
  },
})
