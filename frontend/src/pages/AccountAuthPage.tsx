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

export default function AccountAuthPage() {
  const { customer, setCustomer } = useAccount()
  const location = useLocation()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'login' | 'register'>(
    location.pathname === '/register' ? 'register' : 'login',
  )
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setMode(location.pathname === '/register' ? 'register' : 'login')
    setShowPassword(false)
    setError(null)
  }, [location.pathname])

  if (customer) return <Navigate to="/account" replace />

  const switchMode = (next: 'login' | 'register') => {
    setMode(next)
    setError(null)
    navigate(next === 'register' ? '/register' : '/login')
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    const formData = new FormData(event.currentTarget)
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

    try {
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

  return (
    <>
      <SiteHeader />
      <main className="account-auth-page">
        <section className="account-auth-card">
          <div className="account-auth-intro">
            <span className="account-eyebrow">MY RARE STORE ACCOUNT</span>
            <h1>{mode === 'login' ? 'Welcome back.' : 'Join the rare side.'}</h1>
            <p>
              {mode === 'login'
                ? 'Sign in to view your orders and manage your details.'
                : 'Create an account for faster checkout and order tracking.'}
            </p>
          </div>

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

          {error && <div className="account-alert" role="alert">{error}</div>}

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
            <button type="submit" className="account-primary-button" disabled={busy}>
              {busy ? 'Please wait…' : mode === 'login' ? 'Login' : 'Create account'}
            </button>
          </form>

          <Link to="/" className="account-back">
            ← Continue shopping
          </Link>
        </section>
      </main>
      <SiteFooter />
    </>
  )
}
