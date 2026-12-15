import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { apiFetch } from '../api'
import { useAccount, type Customer } from '../context/AccountContext'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { EyeIcon, EyeOffIcon } from '../components/Icons'
import '../styles/account.css'

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

type AuthMode = 'login' | 'register' | 'forgot'

export default function AccountAuthPage() {
  const { customer, setCustomer } = useAccount()
  const location = useLocation()
  const navigate = useNavigate()
  const [mode, setMode] = useState<AuthMode>(
    location.pathname === '/register' ? 'register' : 'login',
  )
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    setMode(location.pathname === '/register' ? 'register' : 'login')
    setShowPassword(false)
    setError(null)
    setSuccess(null)
  }, [location.pathname])

  if (customer) return <Navigate to="/account" replace />

  const switchMode = (next: AuthMode) => {
    setMode(next)
    setError(null)
    setSuccess(null)
    setShowPassword(false)
    if (next === 'forgot') return
    navigate(next === 'register' ? '/register' : '/login')
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setSuccess(null)
    const formData = new FormData(event.currentTarget)

    try {
      if (mode === 'forgot') {
        const response = await apiFetch('/account/forgot-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: String(formData.get('email') ?? '').trim(),
          }),
        })
        if (!response.ok) throw new Error(await readError(response))
        const result = (await response.json()) as { message?: string }
        setSuccess(
          result.message ??
            'If an account exists for that email, we sent a password reset link.',
        )
        return
      }

      const payload = {
        email: String(formData.get('email') ?? '').trim(),
        password: String(formData.get('password') ?? ''),
        ...(mode === 'register'
          ? {
              firstName: String(formData.get('firstName') ?? '').trim(),
              lastName: String(formData.get('lastName') ?? '').trim(),
              phone: String(formData.get('phone') ?? '').trim(),
            }
          : {}),
      }

      const response = await apiFetch(
        mode === 'login' ? '/account/login' : '/account/register',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      )
      if (!response.ok) throw new Error(await readError(response))
      const result = (await response.json()) as { user: Customer }
      setCustomer(result.user)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not access your account.')
    } finally {
      setBusy(false)
    }
  }

  const intro =
    mode === 'forgot'
      ? {
          title: 'Forgot password?',
          text: 'Enter your account email and we will send a reset link if it exists.',
        }
      : mode === 'login'
        ? {
            title: 'Welcome back.',
            text: 'Sign in to view your orders and manage your details.',
          }
        : {
            title: 'Join the rare side.',
            text: 'Create an account for faster checkout and order tracking.',
          }

  return (
    <>
      <SiteHeader />
      <main className="account-auth-page">
        <section className="account-auth-card">
          <div className="account-auth-intro">
            <span className="account-eyebrow">MY RARE STORE ACCOUNT</span>
            <h1>{intro.title}</h1>
            <p>{intro.text}</p>
          </div>

          {mode !== 'forgot' && (
            <div className="account-tabs" role="tablist" aria-label="Account access">
              <button
                type="button"
                className={mode === 'login' ? 'active' : undefined}
                onClick={() => switchMode('login')}
              >
                Login
              </button>
              <button
                type="button"
                className={mode === 'register' ? 'active' : undefined}
                onClick={() => switchMode('register')}
              >
                Register
              </button>
            </div>
          )}

          {error && <div className="account-alert" role="alert">{error}</div>}
          {success && <div className="account-success" role="status">{success}</div>}

          <form className="account-auth-form" onSubmit={submit}>
            {mode === 'register' && (
              <div className="account-field-grid">
                <label>
                  First name
                  <input required name="firstName" autoComplete="given-name" />
                </label>
                <label>
                  Last name
                  <input required name="lastName" autoComplete="family-name" />
                </label>
              </div>
            )}
            <label>
              Email address
              <input required type="email" name="email" autoComplete="email" />
            </label>
            {mode === 'register' && (
              <label>
                Phone <small>(optional)</small>
                <input type="tel" name="phone" autoComplete="tel" />
              </label>
            )}
            {mode !== 'forgot' && (
              <label className="account-password-field">
                Password
                <span className="account-password-input">
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    minLength={12}
                    maxLength={72}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  />
                  <button
                    type="button"
                    className="account-password-toggle"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((value) => !value)}
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                    <span>{showPassword ? 'Hide' : 'Show'}</span>
                  </button>
                </span>
                {mode === 'register' && <small>Use at least 12 characters.</small>}
              </label>
            )}
            {mode === 'login' && (
              <div className="account-auth-actions">
                <button
                  type="button"
                  className="account-text-link"
                  onClick={() => switchMode('forgot')}
                >
                  Forgot password?
                </button>
              </div>
            )}
            <button type="submit" className="account-primary-button" disabled={busy}>
              {busy
                ? 'Please wait…'
                : mode === 'forgot'
                  ? 'Send reset link'
                  : mode === 'login'
                    ? 'Login'
                    : 'Create account'}
            </button>
          </form>

          {mode === 'forgot' ? (
            <button type="button" className="account-back" onClick={() => switchMode('login')}>
              ← Back to login
            </button>
          ) : (
            <Link to="/" className="account-back">
              ← Continue shopping
            </Link>
          )}
        </section>
      </main>
      <SiteFooter />
    </>
  )
}
