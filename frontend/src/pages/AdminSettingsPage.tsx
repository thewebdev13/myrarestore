import { useEffect, useState, type FormEvent } from 'react'
import { apiFetch } from '../api'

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

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<PaymentSettings | null>(null)
  const [shipping, setShipping] = useState<ShippingSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([apiFetch('/admin/settings/payment'), apiFetch('/admin/settings/shipping')])
      .then(async ([paymentResponse, shippingResponse]) => {
        if (!paymentResponse.ok) throw new Error(await readError(paymentResponse))
        if (!shippingResponse.ok) throw new Error(await readError(shippingResponse))
        if (active) {
          setSettings((await paymentResponse.json()) as PaymentSettings)
          setShipping((await shippingResponse.json()) as ShippingSettings)
        }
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
  }, [])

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

  if (loading) return <p className="admin-empty">Loading payment settings…</p>

  return (
    <section>
      {error && <div className="admin-alert" role="alert">{error}</div>}
      {notice && <div className="admin-success" role="status">{notice}</div>}

      {settings && (
        <section className="settings-section">
          <div className="dashboard-section-heading">
            <div>
              <span className="dashboard-eyebrow">PAYMENTS</span>
              <h2>Payment gateways</h2>
              <p>Choose which payment methods customers can use at checkout.</p>
            </div>
          </div>
          <form className="dashboard-card settings-card" onSubmit={save}>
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
                  onChange={(event) =>
                    setSettings({ ...settings, codEnabled: event.target.checked })
                  }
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
        </section>
      )}

      {shipping && (
        <section className="settings-section">
          <div className="dashboard-section-heading">
            <div>
              <span className="dashboard-eyebrow">DELIVERY</span>
              <h2>Shipping configuration</h2>
              <p>Configure delivery charges, serviceable areas, and shipment automation.</p>
            </div>
          </div>
          <form className="dashboard-card settings-card shipping-settings-card" onSubmit={saveShipping}>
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
                  onChange={(event) =>
                    setShipping({ ...shipping, enabled: event.target.checked })
                  }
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
                  onChange={(event) =>
                    setShipping({ ...shipping, pickupPostcode: event.target.value })
                  }
                />
              </label>
              <label>
                Pickup location name
                <input
                  required={shipping.provider === 'shiprocket'}
                  maxLength={100}
                  value={shipping.pickupLocation}
                  onChange={(event) =>
                    setShipping({ ...shipping, pickupLocation: event.target.value })
                  }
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
                      shipping.shiprocketConfigured
                        ? 'Saved securely ••••••••••'
                        : 'Enter password'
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
        </section>
      )}
    </section>
  )
}
