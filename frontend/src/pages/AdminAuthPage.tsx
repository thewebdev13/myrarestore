import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch, setAdminUnauthorizedHandler } from '../api'
import { ArrowLeftIcon, EyeIcon, EyeOffIcon } from '../components/Icons'
import AdminDashboardPage from './AdminDashboardPage'
import '../styles/admin.css'

type AdminUser = {
  id: string
  email: string
  role: 'admin' | 'manager'
}

type AuthStatus = {
  needsAdminSetup: boolean
  user: AdminUser | null
}

async function responseError(response: Response) {
  const body = (await response.json().catch(() => null)) as { error?: string } | null
  return body?.error ?? `Request failed (${response.status}).`
}

export default function AdminAuthPage() {
  const [status, setStatus] = useState<AuthStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [setupKey, setSetupKey] = useState('')
  const [showPassword, setShowPassword] = useState(false)

  const loadStatus = useCallback(async () => {
    try {
      const response = await apiFetch('/auth/status')
      if (!response.ok) throw new Error(await responseError(response))
      setStatus((await response.json()) as AuthStatus)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reach the authentication API.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadStatus()
  }, [loadStatus])

  // Drop the admin session when any admin API call reports an expired/absent token.
  useEffect(() => {
    setAdminUnauthorizedHandler(() => {
      setStatus((current) => (current?.user ? { ...current, user: null } : current))
    })
    return () => setAdminUnauthorizedHandler(null)
  }, [])

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!status) return
    setBusy(true)
    setError(null)
    const isSetup = status.needsAdminSetup

    try {
      const response = await apiFetch(
        isSetup ? '/auth/register-admin' : '/auth/login',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(isSetup ? { 'x-admin-setup-key': setupKey } : {}),
          },
          body: JSON.stringify({ email, password }),
        },
      )
      if (!response.ok) throw new Error(await responseError(response))
      const result = (await response.json()) as { user: AdminUser }
      setStatus({ needsAdminSetup: false, user: result.user })
      setPassword('')
      setSetupKey('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not authenticate.')
    } finally {
      setBusy(false)
    }
  }

  const logout = async () => {
    const response = await apiFetch('/auth/logout', { method: 'POST' })
    if (!response.ok) throw new Error(await responseError(response))
    setStatus((current) => (current ? { ...current, user: null } : current))
  }

  if (status?.user) return <AdminDashboardPage user={status.user} onLogout={logout} />

  return (
    <main className="admin-auth-shell">
      <section className="admin-auth-card">
        <Link to="/" className="admin-back"><ArrowLeftIcon /> Back to storefront</Link>
        <span className="admin-kicker">MY RARE STORE · ADMIN</span>
        <h1>{status?.needsAdminSetup ? 'Set up your admin account' : 'Admin sign in'}</h1>
        <p className="admin-auth-intro">
          {status?.needsAdminSetup
            ? 'Create the first administrator using the one-time setup key from your API environment.'
            : 'Sign in to manage your product catalog.'}
        </p>

        {error && <div className="admin-alert" role="alert">{error}</div>}

        {loading ? (
          <p className="admin-empty">Checking admin setup…</p>
        ) : !status ? (
          <button type="button" className="admin-secondary-button" onClick={() => void loadStatus()}>
            Retry connection
          </button>
        ) : (
          <form className="admin-form" onSubmit={submit}>
            {status.needsAdminSetup && (
              <label>
                One-time admin setup key
                <input
                  required
                  type="password"
                  autoComplete="off"
                  value={setupKey}
                  onChange={(event) => setSetupKey(event.target.value)}
                />
              </label>
            )}
            <label>
              Admin email
              <input
                required
                type="email"
                autoComplete="email"
                maxLength={254}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label className="admin-password-field">
              Password
              <span className="admin-password-input">
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={status.needsAdminSetup ? 'new-password' : 'current-password'}
                  minLength={12}
                  maxLength={72}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                />
                <button
                  type="button"
                  className="admin-password-toggle"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((value) => !value)}
                >
                  {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  <span>{showPassword ? 'Hide' : 'Show'}</span>
                </button>
              </span>
              {status.needsAdminSetup && <span>Use at least 12 characters.</span>}
            </label>
            <button type="submit" className="admin-primary-button" disabled={busy}>
              {busy
                ? 'Please wait…'
                : status.needsAdminSetup
                  ? 'Create admin account'
                  : 'Sign in'}
            </button>
          </form>
        )}
      </section>
    </main>
  )
}
