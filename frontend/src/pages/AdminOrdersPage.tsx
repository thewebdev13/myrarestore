import { useEffect, useState, type FormEvent } from 'react'
import { apiFetch } from '../api'

type Coupon = {
  id: number
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minSubtotal: number
  maxDiscount: number | null
  usageLimit: number | null
  usedCount: number
  active: boolean
  expiresAt: string | null
}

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
  customer: { firstName: string; lastName: string; email: string; phone: string }
  items: { name: string; quantity: number }[]
  created_at: string
}

type CouponDraft = {
  code: string
  type: 'percentage' | 'fixed'
  value: number
  minSubtotal: number
  maxDiscount: number | null
  usageLimit: number | null
  active: boolean
  expiresAt: string | null
}

const EMPTY_COUPON: CouponDraft = {
  code: '',
  type: 'percentage',
  value: 10,
  minSubtotal: 0,
  maxDiscount: null as number | null,
  usageLimit: null as number | null,
  active: true,
  expiresAt: null,
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function formatMoney(paise: number) {
  return `₹${(paise / 100).toLocaleString('en-IN')}`
}

export default function AdminOrdersPage({
  section = 'orders',
}: {
  section?: 'orders' | 'coupons'
}) {
  const [orders, setOrders] = useState<Order[]>([])
  const [coupons, setCoupons] = useState<Coupon[]>([])
  const [draft, setDraft] = useState(EMPTY_COUPON)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [showCouponForm, setShowCouponForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [fulfillmentDrafts, setFulfillmentDrafts] = useState<
    Record<string, { status: string; trackingNumber: string }>
  >({})
  const [trackingResults, setTrackingResults] = useState<Record<string, string>>({})

  const load = async () => {
    setLoading(true)
    try {
      const [ordersResponse, couponsResponse] = await Promise.all([
        apiFetch('/admin/orders'),
        apiFetch('/admin/coupons'),
      ])
      if (!ordersResponse.ok) throw new Error(await readError(ordersResponse))
      if (!couponsResponse.ok) throw new Error(await readError(couponsResponse))
      const loadedOrders = (await ordersResponse.json()) as Order[]
      setOrders(loadedOrders)
      setFulfillmentDrafts(
        Object.fromEntries(
          loadedOrders.map((order) => [
            order.id,
            {
              status: order.fulfillment_status,
              trackingNumber: order.tracking_number ?? '',
            },
          ]),
        ),
      )
      setCoupons((await couponsResponse.json()) as Coupon[])
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load orders and coupons.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  useEffect(() => {
    if (section !== 'coupons') {
      setShowCouponForm(false)
      setEditingId(null)
      setDraft(EMPTY_COUPON)
    }
  }, [section])

  const saveCoupon = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch(
        editingId ? `/admin/coupons/${editingId}` : '/admin/coupons',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...draft,
            code: draft.code.toUpperCase(),
            value: Number(draft.value),
            minSubtotal: Number(draft.minSubtotal),
            maxDiscount: draft.maxDiscount === null ? null : Number(draft.maxDiscount),
            usageLimit: draft.usageLimit === null ? null : Number(draft.usageLimit),
          }),
        },
      )
      if (!response.ok) throw new Error(await readError(response))
      const saved = (await response.json()) as Coupon
      setCoupons((current) =>
        editingId
          ? current.map((coupon) => (coupon.id === editingId ? saved : coupon))
          : [saved, ...current],
      )
      setNotice(editingId ? 'Coupon updated.' : 'Coupon created.')
      setDraft(EMPTY_COUPON)
      setEditingId(null)
      setShowCouponForm(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save coupon.')
    } finally {
      setSaving(false)
    }
  }

  const startCreateCoupon = () => {
    setDraft(EMPTY_COUPON)
    setEditingId(null)
    setShowCouponForm(true)
    setError(null)
    setNotice(null)
  }

  const editCoupon = (coupon: Coupon) => {
    setDraft({
      code: coupon.code,
      type: coupon.type,
      value: coupon.value,
      minSubtotal: coupon.minSubtotal,
      maxDiscount: coupon.maxDiscount,
      usageLimit: coupon.usageLimit,
      active: coupon.active,
      expiresAt: coupon.expiresAt ? coupon.expiresAt.slice(0, 10) : null,
    })
    setEditingId(coupon.id)
    setShowCouponForm(true)
    setError(null)
    setNotice(null)
  }

  const cancelCouponForm = () => {
    setDraft(EMPTY_COUPON)
    setEditingId(null)
    setShowCouponForm(false)
    setError(null)
  }

  const removeCoupon = async (coupon: Coupon) => {
    if (!window.confirm(`Delete coupon "${coupon.code}"?`)) return
    try {
      const response = await apiFetch(`/admin/coupons/${coupon.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response))
      setCoupons((current) => current.filter((item) => item.id !== coupon.id))
      if (editingId === coupon.id) cancelCouponForm()
      setNotice('Coupon deleted.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete coupon.')
    }
  }

  const updateOrderStatus = async (order: Order, status: string) => {
    try {
      const response = await apiFetch(`/admin/orders/${order.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setOrders((current) =>
        current.map((item) => (item.id === order.id ? { ...item, status } : item)),
      )
      setNotice(`Order ${order.id} updated.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update order.')
    }
  }

  const updateFulfillment = async (order: Order) => {
    const draft = fulfillmentDrafts[order.id]
    if (!draft) return
    try {
      const response = await apiFetch(`/admin/orders/${order.id}/fulfillment`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      if (!response.ok) throw new Error(await readError(response))
      const updated = (await response.json()) as {
        fulfillment_status: string
        tracking_number: string | null
      }
      setOrders((current) =>
        current.map((item) =>
          item.id === order.id
            ? {
                ...item,
                fulfillment_status: updated.fulfillment_status,
                tracking_number: updated.tracking_number,
              }
            : item,
        ),
      )
      setNotice(`Fulfillment for ${order.id} updated.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update fulfillment.')
    }
  }

  const createShipment = async (order: Order) => {
    try {
      const response = await apiFetch(`/admin/orders/${order.id}/ship`, { method: 'POST' })
      if (!response.ok) throw new Error(await readError(response))
      const updated = (await response.json()) as {
        fulfillment_status: string
        shipping_provider: string
        tracking_number: string
      }
      setOrders((current) =>
        current.map((item) =>
          item.id === order.id
            ? {
                ...item,
                fulfillment_status: updated.fulfillment_status,
                shipping_provider: updated.shipping_provider,
                tracking_number: updated.tracking_number,
              }
            : item,
        ),
      )
      setFulfillmentDrafts((current) => ({
        ...current,
        [order.id]: {
          status: updated.fulfillment_status,
          trackingNumber: updated.tracking_number,
        },
      }))
      setNotice(`Shipment created for ${order.id}.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create shipment.')
    }
  }

  const loadTracking = async (order: Order) => {
    try {
      const response = await apiFetch(`/admin/orders/${order.id}/tracking`)
      if (!response.ok) throw new Error(await readError(response))
      const result = (await response.json()) as {
        trackingNumber: string
        provider: string
        tracking?: unknown
      }
      const summary =
        result.provider === 'manual'
          ? `Manual tracking: ${result.trackingNumber}`
          : `Shiprocket: ${result.trackingNumber}`
      setTrackingResults((current) => ({ ...current, [order.id]: summary }))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load tracking.')
    }
  }

  return (
    <section className="commerce-section">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">
            {section === 'orders' ? 'SALES' : 'MARKETING'}
          </span>
          <h2>{section === 'orders' ? 'Orders' : 'Coupons'}</h2>
          <p>
            {section === 'orders'
              ? 'Track payments, fulfillment, and tracking for customer orders.'
              : 'Create and manage discount codes for your storefront.'}
          </p>
        </div>
      </div>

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

      {loading ? (
        <p className="admin-empty">Loading…</p>
      ) : section === 'coupons' ? (
        <>
          <div className="dashboard-stats commerce-stats">
            <article>
              <span className="dashboard-stat-icon amber">%</span>
              <div>
                <small>Active coupons</small>
                <strong>{coupons.filter((coupon) => coupon.active).length}</strong>
              </div>
            </article>
            <article>
              <span className="dashboard-stat-icon green">#</span>
              <div>
                <small>Total coupons</small>
                <strong>{coupons.length}</strong>
              </div>
            </article>
          </div>

          {showCouponForm ? (
            <article className="dashboard-card coupon-editor-card">
              <div className="dashboard-card-heading">
                <div>
                  <span className="dashboard-eyebrow">COUPONS</span>
                  <h2>{editingId ? 'Edit coupon' : 'Add new coupon'}</h2>
                  <p>
                    {editingId
                      ? 'Update this discount code and its usage rules.'
                      : 'Create a discount code customers can apply at checkout.'}
                  </p>
                </div>
                <button type="button" className="admin-secondary-button" onClick={cancelCouponForm}>
                  ← Back to list
                </button>
              </div>
              <form className="dashboard-home-form" onSubmit={saveCoupon}>
                <div className="dashboard-field-grid">
                  <label>
                    Coupon code
                    <input
                      required
                      maxLength={30}
                      value={draft.code}
                      onChange={(event) => setDraft({ ...draft, code: event.target.value })}
                    />
                  </label>
                  <label>
                    Discount type
                    <select
                      value={draft.type}
                      onChange={(event) =>
                        setDraft({ ...draft, type: event.target.value as 'percentage' | 'fixed' })
                      }
                    >
                      <option value="percentage">Percentage</option>
                      <option value="fixed">Fixed amount</option>
                    </select>
                  </label>
                  <label>
                    Value ({draft.type === 'percentage' ? '%' : '₹'})
                    <input
                      required
                      type="number"
                      min="1"
                      max={draft.type === 'percentage' ? 100 : undefined}
                      value={draft.value}
                      onChange={(event) =>
                        setDraft({ ...draft, value: Number(event.target.value) })
                      }
                    />
                  </label>
                  <label>
                    Minimum order (₹)
                    <input
                      type="number"
                      min="0"
                      value={draft.minSubtotal / 100}
                      onChange={(event) =>
                        setDraft({ ...draft, minSubtotal: Number(event.target.value) * 100 })
                      }
                    />
                  </label>
                  <label>
                    Maximum discount (₹)
                    <input
                      type="number"
                      min="1"
                      value={draft.maxDiscount === null ? '' : draft.maxDiscount / 100}
                      placeholder="No limit"
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          maxDiscount: event.target.value
                            ? Number(event.target.value) * 100
                            : null,
                        })
                      }
                    />
                  </label>
                  <label>
                    Usage limit
                    <input
                      type="number"
                      min="1"
                      value={draft.usageLimit ?? ''}
                      placeholder="Unlimited"
                      onChange={(event) =>
                        setDraft({
                          ...draft,
                          usageLimit: event.target.value ? Number(event.target.value) : null,
                        })
                      }
                    />
                  </label>
                  <label>
                    Expiration date
                    <input
                      type="date"
                      value={draft.expiresAt ?? ''}
                      onChange={(event) =>
                        setDraft({ ...draft, expiresAt: event.target.value || null })
                      }
                    />
                  </label>
                  <label className="settings-checkbox">
                    <input
                      type="checkbox"
                      checked={draft.active}
                      onChange={(event) => setDraft({ ...draft, active: event.target.checked })}
                    />
                    Coupon is active
                  </label>
                </div>
                <div className="dashboard-form-actions">
                  <button type="submit" className="admin-primary-button" disabled={saving}>
                    {saving ? 'Saving…' : editingId ? 'Update coupon' : 'Create coupon'}
                  </button>
                  <button type="button" className="admin-secondary-button" onClick={cancelCouponForm}>
                    Cancel
                  </button>
                </div>
              </form>
            </article>
          ) : (
            <article className="dashboard-card coupon-list-card">
              <div className="dashboard-card-heading">
                <div>
                  <span className="dashboard-eyebrow">ACTIVE OFFERS</span>
                  <h2>
                    All coupons <span className="admin-count">{coupons.length}</span>
                  </h2>
                  <p>Discount codes available for checkout on your storefront.</p>
                </div>
                <button type="button" className="admin-primary-button" onClick={startCreateCoupon}>
                  + Add new coupon
                </button>
              </div>

              {coupons.length === 0 ? (
                <div className="admin-empty-state">
                  <p className="admin-empty">No coupons created yet.</p>
                  <button type="button" className="admin-primary-button" onClick={startCreateCoupon}>
                    Create your first coupon
                  </button>
                </div>
              ) : (
                <div className="products-table-wrap">
                  <table className="products-table">
                    <thead>
                      <tr>
                        <th>Code</th>
                        <th>Discount</th>
                        <th>Usage</th>
                        <th>Expires</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {coupons.map((coupon) => (
                        <tr key={coupon.id}>
                          <td>
                            <strong>{coupon.code}</strong>
                          </td>
                          <td>
                            {coupon.type === 'percentage'
                              ? `${coupon.value}%`
                              : formatMoney(coupon.value * 100)}
                            {coupon.minSubtotal > 0
                              ? ` · min ${formatMoney(coupon.minSubtotal)}`
                              : ''}
                          </td>
                          <td>
                            {coupon.usedCount}/{coupon.usageLimit ?? '∞'}
                          </td>
                          <td>
                            {coupon.expiresAt
                              ? new Date(coupon.expiresAt).toLocaleDateString('en-IN')
                              : 'No expiry'}
                          </td>
                          <td>
                            <span className={`status-pill ${coupon.active ? 'success' : 'muted'}`}>
                              {coupon.active ? 'Active' : 'Disabled'}
                            </span>
                          </td>
                          <td>
                            <div className="products-table-actions">
                              <button type="button" onClick={() => editCoupon(coupon)}>
                                Edit
                              </button>
                              <button
                                type="button"
                                className="danger-link"
                                onClick={() => void removeCoupon(coupon)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          )}
        </>
      ) : (
        <>
          <div className="dashboard-stats commerce-stats">
            <article>
              <span className="dashboard-stat-icon red">↗</span>
              <div>
                <small>Total orders</small>
                <strong>{orders.length}</strong>
              </div>
            </article>
            <article>
              <span className="dashboard-stat-icon green">₹</span>
              <div>
                <small>Paid revenue</small>
                <strong>
                  {formatMoney(
                    orders
                      .filter((order) => ['paid', 'cod_confirmed'].includes(order.status))
                      .reduce((sum, order) => sum + order.amount_paise, 0),
                  )}
                </strong>
              </div>
            </article>
          </div>

          <article className="dashboard-card orders-card">
            <div className="dashboard-card-heading">
              <div>
                <span className="dashboard-eyebrow">RECENT SALES</span>
                <h2>Orders</h2>
              </div>
            </div>
            {orders.length === 0 ? (
              <p className="admin-empty">No orders yet.</p>
            ) : (
              <div className="orders-table-wrap">
                <table className="orders-table">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Items</th>
                      <th>Total</th>
                      <th>Payment</th>
                      <th>Status</th>
                      <th>Fulfillment</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.map((order) => (
                      <tr key={order.id}>
                        <td>
                          <strong>{order.id}</strong>
                          <small>{new Date(order.created_at).toLocaleDateString('en-IN')}</small>
                        </td>
                        <td>
                          <strong>
                            {order.customer.firstName} {order.customer.lastName}
                          </strong>
                          <small>{order.customer.email}</small>
                        </td>
                        <td>
                          {order.items
                            .map((item) => `${item.quantity}× ${item.name}`)
                            .join(', ')}
                        </td>
                        <td>
                          <strong>{formatMoney(order.amount_paise)}</strong>
                          {order.coupon_code && (
                            <small>
                              {order.coupon_code} · -{formatMoney(order.discount_paise)}
                            </small>
                          )}
                        </td>
                        <td>{order.payment_method === 'razorpay' ? 'Razorpay' : 'COD'}</td>
                        <td>
                          <select
                            value={order.status}
                            onChange={(event) => void updateOrderStatus(order, event.target.value)}
                          >
                            <option value="pending">Pending</option>
                            <option value="paid">Paid</option>
                            <option value="cod_confirmed">COD confirmed</option>
                            <option value="failed">Failed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </td>
                        <td className="fulfillment-cell">
                          <select
                            value={fulfillmentDrafts[order.id]?.status ?? order.fulfillment_status}
                            onChange={(event) =>
                              setFulfillmentDrafts((current) => ({
                                ...current,
                                [order.id]: {
                                  status: event.target.value,
                                  trackingNumber:
                                    current[order.id]?.trackingNumber ??
                                    order.tracking_number ??
                                    '',
                                },
                              }))
                            }
                          >
                            <option value="unfulfilled">Unfulfilled</option>
                            <option value="processing">Processing</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                          <input
                            value={
                              fulfillmentDrafts[order.id]?.trackingNumber ??
                              order.tracking_number ??
                              ''
                            }
                            placeholder="Tracking / AWB"
                            onChange={(event) =>
                              setFulfillmentDrafts((current) => ({
                                ...current,
                                [order.id]: {
                                  status:
                                    current[order.id]?.status ?? order.fulfillment_status,
                                  trackingNumber: event.target.value,
                                },
                              }))
                            }
                          />
                          <div>
                            <button type="button" onClick={() => void updateFulfillment(order)}>
                              Save
                            </button>
                            {order.tracking_number && (
                              <button type="button" onClick={() => void loadTracking(order)}>
                                Track
                              </button>
                            )}
                            {order.shipping_provider === 'shiprocket' && (
                              <button type="button" onClick={() => void createShipment(order)}>
                                Create shipment
                              </button>
                            )}
                          </div>
                          {trackingResults[order.id] && (
                            <small className="tracking-result">{trackingResults[order.id]}</small>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </>
      )}
    </section>
  )
}
