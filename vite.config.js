import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// نفس منفذ Laravel الافتراضي: php artisan serve → 8000
// إذا شغّلت الباكند على منفذ آخر: أنشئ .env في الفرونت بـ VITE_DEV_API_ORIGIN=http://127.0.0.1:PORT
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_DEV_API_ORIGIN || 'http://127.0.0.1:8000'

  return {
    plugins: [react()],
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
      },
    },
  }
})
