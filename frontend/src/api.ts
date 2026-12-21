// In local Vite, always call same-origin /api so the dev proxy handles live/local backends.
// Absolute VITE_API_URL (e.g. https://myrarestore.com/api) from the browser hits CORS and 500s.
const API_BASE_URL = (
  import.meta.env.DEV ? '/api' : import.meta.env.VITE_API_URL || '/api'
).replace(/\/+$/, '')

export function apiUrl(path: string) {
  return `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`
}

let adminUnauthorizedHandler: (() => void) | null = null

/** Register a callback invoked when an admin API call returns 401 (expired session). */
export function setAdminUnauthorizedHandler(handler: (() => void) | null) {
  adminUnauthorizedHandler = handler
}

export async function apiFetch(path: string, init?: RequestInit) {
  const response = await fetch(apiUrl(path), {
    ...init,
    credentials: 'include',
  })
  if (response.status === 401 && path.startsWith('/admin/')) {
    adminUnauthorizedHandler?.()
  }
  return response
}

export function apiResourceUrl(url: string) {
  if (!url) return url
  if (url.startsWith('/api/media/')) return apiUrl(url.slice('/api'.length))
  return url
}
