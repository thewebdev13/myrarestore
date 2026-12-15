import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_DEV_API_PROXY || 'http://localhost:4000'

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
          secure: true,
        },
        '/robots.txt': {
          target: apiTarget,
          changeOrigin: true,
          secure: true,
        },
        '/sitemap.xml': {
          target: apiTarget,
          changeOrigin: true,
          secure: true,
          rewrite: () => '/api/sitemap.xml',
        },
      },
    },
  }
})
