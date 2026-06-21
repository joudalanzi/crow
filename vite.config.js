import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { seoInjectPlugin } from './plugins/vite-plugin-seo-inject.js'

// يطابق backend_c: composer run serve → 8001 (أو عيّن VITE_DEV_API_ORIGIN في .env)
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_DEV_API_ORIGIN || 'http://127.0.0.1:8001'
  const frontendOrigin = env.VITE_FRONTEND_URL || 'http://localhost:5173'

  return {
    plugins: [
      react(),
      seoInjectPlugin({
        apiOrigin: apiTarget,
        frontendOrigin,
      }),
    ],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/storage': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/sitemap.xml': {
          target: apiTarget,
          changeOrigin: true,
        },
        '/robots.txt': {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
  }
})
