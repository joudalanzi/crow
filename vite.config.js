import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// يطابق backend_c: composer run serve → 8001 (أو عيّن VITE_DEV_API_ORIGIN في .env)
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_DEV_API_ORIGIN || 'http://127.0.0.1:8001'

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
