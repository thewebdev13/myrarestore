import { useMemo, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api'
import { useAccount } from '../context/AccountContext'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { EyeIcon, EyeOffIcon } from '../components/Icons'
import '../styles/account.css'

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

export default function ResetPasswordPage() {
  const { customer } = useAccount()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = useMemo(() => searchParams.get('token')?.trim() || '', [searchParams])
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  if (customer) return <Navigate to="/account" replace />

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setSuccess(null)

    const formData = new FormData(event.currentTarget)
    const password = String(formData.get('password') ?? '')
    const confirmPassword = String(formData.get('confirmPassword') ?? '')

    if (password !== confirmPassword) {
      setBusy(false)
      setError('Passwords do not match.')
      return
    }

    try {
      const response = await apiFetch('/account/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const result = (await response.json()) as { message?: string }
      setSuccess(result.message ?? 'Your password has been updated.')
      window.setTimeout(() => navigate('/login'), 1600)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not reset your password.')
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
            <h1>Choose a new password.</h1>
            <p>Use at least 12 characters. After saving, you can sign in again.</p>
          </div>

          {!token && (
            <div className="account-alert" role="alert">
              This reset link is missing or invalid. Request a new one from the login page.
            </div>
          )}
          {error && <div className="account-alert" role="alert">{error}</div>}
          {success && <div className="account-success" role="status">{success}</div>}

          {token && !success && (
            <form className="account-auth-form" onSubmit={submit}>
              <label className="account-password-field">
                New password
                <span className="account-password-input">
                  <input
                    required
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    minLength={12}
                    maxLength={72}
                    autoComplete="new-password"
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
                <small>Use at least 12 characters.</small>
              </label>
              <label>
                Confirm password
                <input
                  required
                  type={showPassword ? 'text' : 'password'}
                  name="confirmPassword"
                  minLength={12}
                  maxLength={72}
                  autoComplete="new-password"
                />
              </label>
              <button type="submit" className="account-primary-button" disabled={busy}>
                {busy ? 'Please wait…' : 'Update password'}
              </button>
            </form>
          )}

          <Link to="/login" className="account-back">
            ← Back to login
          </Link>
        </section>
      </main>
      <SiteFooter />
    </>
  )
}
