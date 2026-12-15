import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv, type ProxyOptions } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  const apiTarget = env.VITE_DEV_API_PROXY || 'http://localhost:4000'
  const isLiveProxy = /^https:\/\//i.test(apiTarget)

  const liveProxy: ProxyOptions = {
    target: apiTarget,
    changeOrigin: true,
    secure: true,
    configure(proxy) {
      // Live CORS rejects Origin: http://localhost:5173 → Express 500.
      // Pretend the request came from the live site while proxying.
      proxy.on('proxyReq', (proxyReq) => {
        try {
          const liveOrigin = new URL(apiTarget).origin
          proxyReq.setHeader('origin', liveOrigin)
          proxyReq.setHeader('referer', `${liveOrigin}/`)
        } catch {
          proxyReq.removeHeader('origin')
        }
      })

      // Production cookies are Secure; localhost is http, so strip Secure
      // and relax SameSite so the admin session cookie sticks in local Vite.
      proxy.on('proxyRes', (proxyRes) => {
        const raw = proxyRes.headers['set-cookie']
        if (!raw) return
        const cookies = (Array.isArray(raw) ? raw : [raw]).map((cookie) =>
          cookie
            .replace(/;\s*Secure/gi, '')
            .replace(/;\s*SameSite=Strict/gi, '; SameSite=Lax')
            .replace(/;\s*SameSite=None/gi, '; SameSite=Lax')
            .replace(/;\s*Domain=[^;]+/gi, ''),
        )
        proxyRes.headers['set-cookie'] = cookies
      })
    },
  }

  const localProxy: ProxyOptions = {
    target: apiTarget,
    changeOrigin: true,
  }

  const apiProxy = isLiveProxy ? liveProxy : localProxy

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/api': apiProxy,
        '/robots.txt': apiProxy,
        '/sitemap.xml': {
          ...apiProxy,
          rewrite: () => '/api/sitemap.xml',
        },
      },
    },
  }
})
