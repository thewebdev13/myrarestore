import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { apiFetch } from '../api'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useAccount, type Customer } from '../context/AccountContext'
import '../styles/account.css'

type Order = {
  id: string
  amount_paise: number
  subtotal_paise: number
  shipping_paise: number
  discount_paise: number
  coupon_code: string | null
  currency: string
  payment_method: 'razorpay' | 'cod'
  status: string
  fulfillment_status: string
  shipping_provider: string
  tracking_number: string | null
  items: { name: string; quantity: number }[]
  created_at: string
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function formatMoney(paise: number) {
  return `₹${(paise / 100).toLocaleString('en-IN')}`
}

export default function AccountPage() {
  const { customer, loading, logout, setCustomer } = useAccount()
  const [orders, setOrders] = useState<Order[]>([])
  const [profile, setProfile] = useState<Customer | null>(customer)
  const [section, setSection] = useState<'dashboard' | 'orders' | 'profile'>('dashboard')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!customer) return
    setProfile(customer)
    let active = true
    apiFetch('/account/orders')
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response))
        if (active) setOrders((await response.json()) as Order[])
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load orders.')
      })
    return () => {
      active = false
    }
  }, [customer])

  if (!loading && !customer) return <Navigate to="/login" replace />
  if (!customer || !profile) return null

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch('/account/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: profile.firstName,
          lastName: profile.lastName,
          phone: profile.phone,
          address: profile.address ?? '',
          city: profile.city ?? '',
          state: profile.state ?? '',
          pin: profile.pin ?? '',
          country: profile.country ?? 'India',
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const updated = (await response.json()) as Customer
      setProfile(updated)
      setCustomer(updated)
      setNotice('Account details updated.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update account.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SiteHeader />
      <main className="account-shell">
        <div className="account-heading">
          <div>
            <span className="account-eyebrow">MY ACCOUNT</span>
            <h1>Hello, {customer.firstName || customer.email}.</h1>
            <p>Manage your details, view orders and keep shopping rare.</p>
          </div>
          <button type="button" onClick={() => void logout()}>Sign out</button>
        </div>

        <div className="account-layout">
          <aside className="account-sidebar">
            <div className="account-avatar">
              {(customer.firstName || customer.email).slice(0, 1).toUpperCase()}
            </div>
            <strong>
              {customer.firstName || customer.lastName
                ? `${customer.firstName} ${customer.lastName}`.trim()
                : customer.email}
            </strong>
            <small>{customer.email}</small>
            <nav>
              <button type="button" className={section === 'dashboard' ? 'active' : undefined} onClick={() => setSection('dashboard')}>Dashboard</button>
              <button type="button" className={section === 'orders' ? 'active' : undefined} onClick={() => setSection('orders')}>My orders</button>
              <button type="button" className={section === 'profile' ? 'active' : undefined} onClick={() => setSection('profile')}>Account details</button>
            </nav>
          </aside>

          <section className="account-content">
            {error && <div className="account-alert" role="alert">{error}</div>}
            {notice && <div className="account-success" role="status">{notice}</div>}

            {section === 'dashboard' && (
              <>
                <div className="account-welcome-card">
                  <span>WELCOME BACK</span>
                  <h2>Everything you need, all in one place.</h2>
                  <p>Track orders, update personal details and discover more rare finds.</p>
                  <Link to="/shop">Continue shopping →</Link>
                </div>
                <div className="account-stat-grid">
                  <article><small>Total orders</small><strong>{orders.length}</strong></article>
                  <article><small>Latest status</small><strong>{orders[0]?.status.replace('_', ' ') ?? 'No orders yet'}</strong></article>
                  <article><small>Member</small><strong>{customer.firstName}</strong></article>
                </div>
              </>
            )}

            {section === 'orders' && (
              <article className="account-panel">
                <div className="account-panel-heading">
                  <div><span className="account-eyebrow">ORDER HISTORY</span><h2>My orders</h2></div>
                </div>
                {orders.length === 0 ? (
                  <div className="account-empty">
                    <strong>No orders yet</strong>
                    <p>Your purchases will appear here.</p>
                    <Link to="/shop">Start shopping</Link>
                  </div>
                ) : (
                  <div className="account-orders">
                    {orders.map((order) => (
                      <article key={order.id}>
                        <div>
                          <strong>{order.id}</strong>
                          <small>{new Date(order.created_at).toLocaleDateString('en-IN')}</small>
                        </div>
                        <div>
                          <span>{order.items.map((item) => `${item.quantity}× ${item.name}`).join(', ')}</span>
                          {order.coupon_code && <small>Coupon {order.coupon_code} · saved {formatMoney(order.discount_paise)}</small>}
                        </div>
                        <div>
                          <strong>{formatMoney(order.amount_paise)}</strong>
                          <span className={`account-status ${order.status}`}>{order.status.replace('_', ' ')}</span>
                          <small>
                            {order.fulfillment_status === 'shipped' && order.tracking_number
                              ? `Shipped · Tracking ${order.tracking_number}`
                              : order.fulfillment_status.replace('_', ' ')}
                          </small>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </article>
            )}

            {section === 'profile' && (
              <article className="account-panel">
                <div className="account-panel-heading">
                  <div><span className="account-eyebrow">PERSONAL DETAILS</span><h2>Account details</h2></div>
                </div>
                <form className="account-profile-form" onSubmit={saveProfile}>
                  <label>
                    Email address
                    <input value={profile.email} disabled />
                  </label>
                  <div className="account-field-grid">
                    <label>
                      First name
                      <input
                        required
                        value={profile.firstName}
                        onChange={(event) => setProfile({ ...profile, firstName: event.target.value })}
                      />
                    </label>
                    <label>
                      Last name
                      <input
                        required
                        value={profile.lastName}
                        onChange={(event) => setProfile({ ...profile, lastName: event.target.value })}
                      />
                    </label>
                  </div>
                  <label>
                    Phone
                    <input
                      value={profile.phone}
                      onChange={(event) => setProfile({ ...profile, phone: event.target.value })}
                    />
                  </label>
                  <label>
                    Address
                    <input
                      value={profile.address ?? ''}
                      autoComplete="street-address"
                      onChange={(event) => setProfile({ ...profile, address: event.target.value })}
                    />
                  </label>
                  <div className="account-field-grid">
                    <label>
                      City
                      <input
                        value={profile.city ?? ''}
                        onChange={(event) => setProfile({ ...profile, city: event.target.value })}
                      />
                    </label>
                    <label>
                      State
                      <input
                        value={profile.state ?? ''}
                        onChange={(event) => setProfile({ ...profile, state: event.target.value })}
                      />
                    </label>
                    <label>
                      PIN code
                      <input
                        value={profile.pin ?? ''}
                        inputMode="numeric"
                        maxLength={6}
                        onChange={(event) => setProfile({ ...profile, pin: event.target.value })}
                      />
                    </label>
                    <label>
                      Country
                      <input
                        value={profile.country ?? 'India'}
                        onChange={(event) => setProfile({ ...profile, country: event.target.value })}
                      />
                    </label>
                  </div>
                  <button type="submit" className="account-primary-button" disabled={busy}>
                    {busy ? 'Saving…' : 'Save changes'}
                  </button>
                </form>
              </article>
            )}
          </section>
        </div>
      </main>
      <SiteFooter />
    </>
  )
}
