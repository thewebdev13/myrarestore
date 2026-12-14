import { useEffect, useState, type FormEvent } from 'react'
import { apiFetch } from '../api'
import MediaPicker from '../components/MediaPicker'

type SettingsSection = 'payment' | 'shipping' | 'email' | 'seo'

type PaymentSettings = {
  razorpayEnabled: boolean
  codEnabled: boolean
  razorpayConfigured: boolean
  keyIdConfigured: boolean
  maskedKeyId: string
}

type ShippingSettings = {
  enabled: boolean
  provider: 'manual' | 'shiprocket'
  flatFeePaise: number
  freeThresholdPaise: number
  serviceablePins: string[]
  pickupPostcode: string
  pickupLocation: string
  defaultWeightGrams: number
  defaultLengthCm: number
  defaultWidthCm: number
  defaultHeightCm: number
  autoCreateShipment: boolean
  shiprocketEmail: string
  shiprocketConfigured: boolean
}

type EmailSettings = {
  enabled: boolean
  fromEmail: string
  fromName: string
  smtpHost: string
  smtpPort: number
  smtpSecure: boolean
  smtpUser: string
  smtpPasswordConfigured: boolean
}

type SeoSettings = {
  siteTitle: string
  metaDescription: string
  metaKeywords: string
  ogImage: string
  twitterHandle: string
  organizationName: string
  organizationUrl: string
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

/** Loads a single settings endpoint and exposes the usual page state. */
function useSectionSettings<T>(endpoint: string) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setData(null)
    setError(null)
    setNotice(null)
    apiFetch(endpoint)
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response))
        const result = (await response.json()) as T
        if (active) setData(result)
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load settings.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [endpoint])

  return { data, setData, loading, saving, setSaving, error, setError, notice, setNotice }
}

function Feedback({ error, notice }: { error: string | null; notice: string | null }) {
  return (
    <>
      {error && (
        <div className="admin-alert" role="alert">
          {error}
        </div>
      )}
      {notice && (
        <div className="admin-success" role="status">
          {notice}
        </div>
      )}
    </>
  )
}

/* ------------------------------------------------------------------ */
/* Payment                                                            */
/* ------------------------------------------------------------------ */

function PaymentSection() {
  const { data: settings, setData: setSettings, loading, saving, setSaving, error, setError, notice, setNotice } =
    useSectionSettings<PaymentSettings>('/admin/settings/payment')

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!settings) return
    setSaving(true)
    setError(null)
    setNotice(null)
    const formData = new FormData(event.currentTarget)
    try {
      const response = await apiFetch('/admin/settings/payment', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          razorpayEnabled: settings.razorpayEnabled,
          codEnabled: settings.codEnabled,
          keyId: String(formData.get('keyId') ?? '').trim(),
          keySecret: String(formData.get('keySecret') ?? '').trim(),
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setSettings((await response.json()) as PaymentSettings)
      setNotice('Payment settings saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">PAYMENTS</span>
          <h2>Payment gateways</h2>
          <p>Choose which payment methods customers can use at checkout.</p>
        </div>
      </div>
      <Feedback error={error} notice={notice} />
      {loading && <p className="admin-empty">Loading settings…</p>}

      {settings && (
        <form className="dashboard-card settings-card settings-page-card" onSubmit={save}>
          <div className="settings-row">
            <div>
              <span className="settings-icon">R</span>
              <div>
                <h3>Razorpay online payments</h3>
                <p>UPI, cards, netbanking and wallets.</p>
                {!settings.razorpayConfigured && (
                  <small className="settings-warning">
                    Add the Razorpay key ID and secret below before enabling online payments.
                  </small>
                )}
              </div>
            </div>
            <label className="settings-switch">
              <input
                type="checkbox"
                checked={settings.razorpayEnabled}
                disabled={!settings.razorpayConfigured}
                onChange={(event) =>
                  setSettings({ ...settings, razorpayEnabled: event.target.checked })
                }
              />
              <span />
              <b>{settings.razorpayEnabled ? 'Enabled' : 'Disabled'}</b>
            </label>
          </div>

          <div className="settings-credentials">
            <div>
              <span className="dashboard-eyebrow">SECURE CREDENTIALS</span>
              <h3>Razorpay API keys</h3>
              <p>
                Credentials are encrypted in PostgreSQL and are never returned to the browser.
                Leave a field blank to keep its saved value.
              </p>
            </div>
            <label>
              Key ID
              <input
                name="keyId"
                placeholder={settings.maskedKeyId || 'rzp_test_...'}
                autoComplete="off"
              />
            </label>
            <label>
              Key secret
              <input
                name="keySecret"
                type="password"
                placeholder={
                  settings.keyIdConfigured ? 'Saved securely ••••••••••' : 'Enter secret key'
                }
                autoComplete="new-password"
              />
            </label>
          </div>

          <div className="settings-row">
            <div>
              <span className="settings-icon cod">₹</span>
              <div>
                <h3>Cash on delivery</h3>
                <p>Customers pay when their order arrives.</p>
              </div>
            </div>
            <label className="settings-switch">
              <input
                type="checkbox"
                checked={settings.codEnabled}
                onChange={(event) => setSettings({ ...settings, codEnabled: event.target.checked })}
              />
              <span />
              <b>{settings.codEnabled ? 'Enabled' : 'Disabled'}</b>
            </label>
          </div>

          <div className="settings-security-note">
            <strong>Secure configuration</strong>
            <p>
              Razorpay secret keys are encrypted in PostgreSQL and are never sent back to the
              browser.
            </p>
          </div>

          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : 'Save payment settings'}
          </button>
        </form>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Shipping                                                           */
/* ------------------------------------------------------------------ */

function ShippingSection() {
  const { data: shipping, setData: setShipping, loading, saving, setSaving, error, setError, notice, setNotice } =
    useSectionSettings<ShippingSettings>('/admin/settings/shipping')

  const saveShipping = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!shipping) return
    setSaving(true)
    setError(null)
    setNotice(null)
    const formData = new FormData(event.currentTarget)
    try {
      const response = await apiFetch('/admin/settings/shipping', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...shipping,
          serviceablePins: String(formData.get('serviceablePins') ?? '')
            .split(/[\s,]+/)
            .map((pin) => pin.trim())
            .filter(Boolean),
          shiprocketEmail: String(formData.get('shiprocketEmail') ?? '').trim(),
          shiprocketPassword: String(formData.get('shiprocketPassword') ?? '').trim(),
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setShipping((await response.json()) as ShippingSettings)
      setNotice('Shipping settings saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save shipping settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">DELIVERY</span>
          <h2>Shipping configuration</h2>
          <p>Configure delivery charges, serviceable areas, and shipment automation.</p>
        </div>
      </div>
      <Feedback error={error} notice={notice} />
      {loading && <p className="admin-empty">Loading settings…</p>}

      {shipping && (
        <form className="dashboard-card settings-card settings-page-card" onSubmit={saveShipping}>
          <div className="settings-row">
            <div>
              <span className="settings-icon shipping">S</span>
              <div>
                <h3>Enable shipping</h3>
                <p>Allow customers to place orders for delivery.</p>
              </div>
            </div>
            <label className="settings-switch">
              <input
                type="checkbox"
                checked={shipping.enabled}
                onChange={(event) => setShipping({ ...shipping, enabled: event.target.checked })}
              />
              <span />
              <b>{shipping.enabled ? 'Enabled' : 'Disabled'}</b>
            </label>
          </div>

          <div className="settings-credentials shipping-fields">
            <label>
              Shipping provider
              <select
                value={shipping.provider}
                onChange={(event) =>
                  setShipping({
                    ...shipping,
                    provider: event.target.value as 'manual' | 'shiprocket',
                  })
                }
              >
                <option value="manual">Manual shipping / tracking</option>
                <option value="shiprocket">Shiprocket</option>
              </select>
            </label>
            <label>
              Flat shipping fee (₹)
              <input
                type="number"
                min="0"
                step="1"
                value={shipping.flatFeePaise / 100}
                onChange={(event) =>
                  setShipping({
                    ...shipping,
                    flatFeePaise: Number(event.target.value) * 100,
                  })
                }
              />
            </label>
            <label>
              Free shipping threshold (₹)
              <input
                type="number"
                min="0"
                step="1"
                value={shipping.freeThresholdPaise / 100}
                onChange={(event) =>
                  setShipping({
                    ...shipping,
                    freeThresholdPaise: Number(event.target.value) * 100,
                  })
                }
              />
            </label>
            <label>
              Serviceable PIN codes
              <textarea
                name="serviceablePins"
                rows={3}
                defaultValue={shipping.serviceablePins.join(', ')}
                placeholder="Leave blank to serve all PIN codes"
              />
            </label>
            <label>
              Pickup postcode
              <input
                required={shipping.provider === 'shiprocket'}
                maxLength={6}
                value={shipping.pickupPostcode}
                onChange={(event) => setShipping({ ...shipping, pickupPostcode: event.target.value })}
              />
            </label>
            <label>
              Pickup location name
              <input
                required={shipping.provider === 'shiprocket'}
                maxLength={100}
                value={shipping.pickupLocation}
                onChange={(event) => setShipping({ ...shipping, pickupLocation: event.target.value })}
              />
            </label>
          </div>

          {shipping.provider === 'shiprocket' && (
            <div className="settings-credentials shipping-provider-fields">
              <div>
                <span className="dashboard-eyebrow">SHIPROCKET CREDENTIALS</span>
                <h3>Provider account</h3>
                <p>
                  Credentials are encrypted in PostgreSQL and are never returned to the browser.
                </p>
              </div>
              <label>
                Account email
                <input
                  name="shiprocketEmail"
                  type="email"
                  placeholder={shipping.shiprocketEmail || 'you@company.com'}
                  autoComplete="off"
                />
              </label>
              <label>
                Account password
                <input
                  name="shiprocketPassword"
                  type="password"
                  placeholder={
                    shipping.shiprocketConfigured ? 'Saved securely ••••••••••' : 'Enter password'
                  }
                  autoComplete="new-password"
                />
              </label>
            </div>
          )}

          <div className="settings-credentials shipping-fields">
            <label>
              Package weight (grams)
              <input
                type="number"
                min="1"
                value={shipping.defaultWeightGrams}
                onChange={(event) =>
                  setShipping({
                    ...shipping,
                    defaultWeightGrams: Number(event.target.value),
                  })
                }
              />
            </label>
            <label>
              Length (cm)
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={shipping.defaultLengthCm}
                onChange={(event) =>
                  setShipping({
                    ...shipping,
                    defaultLengthCm: Number(event.target.value),
                  })
                }
              />
            </label>
            <label>
              Width (cm)
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={shipping.defaultWidthCm}
                onChange={(event) =>
                  setShipping({
                    ...shipping,
                    defaultWidthCm: Number(event.target.value),
                  })
                }
              />
            </label>
            <label>
              Height (cm)
              <input
                type="number"
                min="0.1"
                step="0.1"
                value={shipping.defaultHeightCm}
                onChange={(event) =>
                  setShipping({
                    ...shipping,
                    defaultHeightCm: Number(event.target.value),
                  })
                }
              />
            </label>
          </div>

          <label className="settings-checkbox shipping-auto">
            <input
              type="checkbox"
              checked={shipping.autoCreateShipment}
              onChange={(event) =>
                setShipping({ ...shipping, autoCreateShipment: event.target.checked })
              }
            />
            Automatically create Shiprocket shipments after payment or COD confirmation
          </label>

          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : 'Save shipping settings'}
          </button>
        </form>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Email                                                              */
/* ------------------------------------------------------------------ */

function EmailSection() {
  const { data: email, setData: setEmail, loading, saving, setSaving, error, setError, notice, setNotice } =
    useSectionSettings<EmailSettings>('/admin/settings/email')
  const [testing, setTesting] = useState(false)
  const [testTo, setTestTo] = useState('')

  const saveEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!email) return
    setSaving(true)
    setError(null)
    setNotice(null)
    const formData = new FormData(event.currentTarget)
    try {
      const response = await apiFetch('/admin/settings/email', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled: email.enabled,
          fromEmail: email.fromEmail,
          fromName: email.fromName,
          smtpHost: email.smtpHost,
          smtpPort: email.smtpPort,
          smtpSecure: email.smtpSecure,
          smtpUser: email.smtpUser,
          smtpPassword: String(formData.get('smtpPassword') ?? '').trim(),
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setEmail((await response.json()) as EmailSettings)
      setNotice('Email settings saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save email settings.')
    } finally {
      setSaving(false)
    }
  }

  const sendTest = async () => {
    if (!email) return
    setTesting(true)
    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch('/admin/settings/email/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ to: testTo.trim() || email.fromEmail }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setNotice('Test email sent.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not send test email.')
    } finally {
      setTesting(false)
    }
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">EMAIL</span>
          <h2>Email delivery</h2>
          <p>Configure SMTP and the sender address used for store emails.</p>
        </div>
      </div>
      <Feedback error={error} notice={notice} />
      {loading && <p className="admin-empty">Loading settings…</p>}

      {email && (
        <form className="dashboard-card settings-card settings-page-card" onSubmit={saveEmail}>
          <div className="settings-row">
            <div>
              <span className="settings-icon">@</span>
              <div>
                <h3>Transactional email</h3>
                <p>Send welcome messages and other store mail via SMTP.</p>
                <small>Manage email templates under Marketing → Email Templates.</small>
              </div>
            </div>
            <label className="settings-switch">
              <input
                type="checkbox"
                checked={email.enabled}
                onChange={(event) => setEmail({ ...email, enabled: event.target.checked })}
              />
              <span />
              <b>{email.enabled ? 'Enabled' : 'Disabled'}</b>
            </label>
          </div>

          <div className="settings-credentials shipping-fields">
            <label>
              From name
              <input
                value={email.fromName}
                onChange={(event) => setEmail({ ...email, fromName: event.target.value })}
                maxLength={120}
              />
            </label>
            <label>
              From email
              <input
                type="email"
                required={email.enabled}
                value={email.fromEmail}
                onChange={(event) => setEmail({ ...email, fromEmail: event.target.value })}
                placeholder="noreply@myrarestore.com"
              />
            </label>
            <label>
              SMTP host
              <input
                required={email.enabled}
                value={email.smtpHost}
                onChange={(event) => setEmail({ ...email, smtpHost: event.target.value })}
                placeholder="smtp.example.com"
              />
            </label>
            <label>
              SMTP port
              <input
                type="number"
                min={1}
                max={65535}
                value={email.smtpPort}
                onChange={(event) =>
                  setEmail({ ...email, smtpPort: Number(event.target.value) || 587 })
                }
              />
            </label>
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={email.smtpSecure}
                onChange={(event) => setEmail({ ...email, smtpSecure: event.target.checked })}
              />
              Use TLS/SSL (usually on for port 465)
            </label>
            <label>
              SMTP username
              <input
                value={email.smtpUser}
                onChange={(event) => setEmail({ ...email, smtpUser: event.target.value })}
                autoComplete="off"
              />
            </label>
            <label>
              SMTP password
              <input
                name="smtpPassword"
                type="password"
                placeholder={
                  email.smtpPasswordConfigured ? 'Saved securely ••••••••••' : 'Enter SMTP password'
                }
                autoComplete="new-password"
              />
            </label>
          </div>

          <div className="settings-security-note">
            <strong>Email templates</strong>
            <p>
              The welcome email and other message templates are managed under Marketing →
              Email Templates.
            </p>
          </div>

          <div className="settings-credentials shipping-fields">
            <div>
              <span className="dashboard-eyebrow">TEST</span>
              <h3>Send a test email</h3>
              <p>Uses the saved SMTP settings (save first if you just changed them).</p>
            </div>
            <label>
              Recipient
              <input
                type="email"
                value={testTo}
                onChange={(event) => setTestTo(event.target.value)}
                placeholder={email.fromEmail || 'you@example.com'}
              />
            </label>
            <button
              type="button"
              className="admin-secondary-button"
              disabled={testing || saving}
              onClick={() => void sendTest()}
            >
              {testing ? 'Sending…' : 'Send test email'}
            </button>
          </div>

          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : 'Save email settings'}
          </button>
        </form>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* SEO                                                                */
/* ------------------------------------------------------------------ */

function SeoSection() {
  const { data: seo, setData: setSeo, loading, saving, setSaving, error, setError, notice, setNotice } =
    useSectionSettings<SeoSettings>('/admin/settings/seo')

  const update = <K extends keyof SeoSettings>(key: K, value: SeoSettings[K]) => {
    setSeo((current) => (current ? { ...current, [key]: value } : current))
  }

  const saveSeo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!seo) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch('/admin/settings/seo', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteTitle: seo.siteTitle,
          metaDescription: seo.metaDescription,
          metaKeywords: seo.metaKeywords,
          ogImage: seo.ogImage,
          twitterHandle: seo.twitterHandle,
          organizationName: seo.organizationName,
          organizationUrl: seo.organizationUrl,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setSeo((await response.json()) as SeoSettings)
      setNotice('SEO settings saved.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save SEO settings.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">SEO</span>
          <h2>Search &amp; social sharing</h2>
          <p>Control how your store appears in search results and when links are shared.</p>
        </div>
      </div>
      <Feedback error={error} notice={notice} />
      {loading && <p className="admin-empty">Loading settings…</p>}

      {seo && (
        <form className="dashboard-card settings-card settings-page-card" onSubmit={saveSeo}>
          <div className="settings-credentials shipping-fields">
            <label>
              Site title
              <input
                value={seo.siteTitle ?? ''}
                onChange={(event) => update('siteTitle', event.target.value)}
                maxLength={120}
              />
            </label>
            <label>
              Meta keywords
              <input
                value={seo.metaKeywords ?? ''}
                onChange={(event) => update('metaKeywords', event.target.value)}
                placeholder="rare, collectibles, handmade"
              />
            </label>
            <label>
              Meta description
              <textarea
                rows={3}
                value={seo.metaDescription ?? ''}
                onChange={(event) => update('metaDescription', event.target.value)}
                maxLength={320}
              />
            </label>
            <div className="admin-media-field">
              <MediaPicker
                label="Social sharing image (og:image)"
                value={seo.ogImage ?? ''}
                onChange={(url) => update('ogImage', url)}
              />
            </div>
            <label>
              Twitter / X handle
              <input
                value={seo.twitterHandle ?? ''}
                onChange={(event) => update('twitterHandle', event.target.value)}
                placeholder="@myrarestore"
                autoComplete="off"
              />
            </label>
            <label>
              Organization name
              <input
                value={seo.organizationName ?? ''}
                onChange={(event) => update('organizationName', event.target.value)}
                maxLength={120}
              />
            </label>
            <label>
              Organization URL
              <input
                type="url"
                value={seo.organizationUrl ?? ''}
                onChange={(event) => update('organizationUrl', event.target.value)}
                placeholder="https://www.example.com"
              />
            </label>
          </div>

          <div className="settings-security-note">
            <strong>Sitemap &amp; robots.txt</strong>
            <p>
              Your XML sitemap is generated automatically at <code>/api/sitemap.xml</code>, and a
              <code> robots.txt</code> file is also available for search engine crawlers.
            </p>
          </div>

          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : 'Save SEO settings'}
          </button>
        </form>
      )}
    </section>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */

export default function AdminSettingsPage({ section = 'payment' }: { section?: SettingsSection }) {
  switch (section) {
    case 'shipping':
      return <ShippingSection />
    case 'email':
      return <EmailSection />
    case 'seo':
      return <SeoSection />
    case 'payment':
    default:
      return <PaymentSection />
  }
}
