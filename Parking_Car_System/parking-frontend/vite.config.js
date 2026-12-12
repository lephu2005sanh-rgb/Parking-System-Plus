import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

const projectRoot = fileURLToPath(new URL('./', import.meta.url))
// Trong Docker: proxy sang service backend; thư mục mount từ Windows cần polling để nhận thay đổi.
const apiTarget = process.env.VITE_PROXY_TARGET || 'http://localhost:8080'
const poll = process.env.VITE_POLL ? { usePolling: true, interval: 300 } : undefined

export default defineConfig({
  root: projectRoot,
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
  server: {
    host: '0.0.0.0',
    allowedHosts: true,
    watch: poll,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
      '/uploads': {
        target: apiTarget,
        changeOrigin: true,
      },
      // Kênh STOMP realtime của bản đồ 3D (dùng khi VITE_API_URL là đường dẫn tương đối, vd. /api/v1)
      '/ws': {
        target: apiTarget,
        changeOrigin: true,
        ws: true,
      }
    }
  }
})
