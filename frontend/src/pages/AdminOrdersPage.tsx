import { useEffect, useState, type FormEvent } from 'react'
import { apiFetch } from '../api'
import { statusLabel } from './AdminCommercePage'
import AdminOrderEditPage, { type EditableOrder } from './AdminOrderEditPage'
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  IndianRupeeIcon,
  PencilIcon,
  TrashIcon,
} from '../components/Icons'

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
  customer: {
    firstName: string
    lastName: string
    email: string
    phone: string
    address?: string
    city?: string
    state?: string
    pin?: string
    country?: string
  }
  items: { name: string; quantity: number; pricePaise?: number; variantLabel?: string }[]
  created_at: string
  customer_id?: string | null
  razorpay_order_id?: string | null
  razorpay_payment_id?: string | null
  customer_ip?: string
  trashed?: boolean
  billing?: Order['customer'] | null
  custom_fields?: { name: string; value: string }[]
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
  const [statusFilter, setStatusFilter] = useState('all')
  const [orderSearch, setOrderSearch] = useState('')
  const [appliedSearch, setAppliedSearch] = useState('')
  const [dateFilter, setDateFilter] = useState('')
  const [customerFilter, setCustomerFilter] = useState('')
  const [bulkAction, setBulkAction] = useState('')
  const [selectedOrders, setSelectedOrders] = useState<string[]>([])
  const [orderPage, setOrderPage] = useState(1)
  const [openOrderId, setOpenOrderId] = useState<string | null>(null)
  const orderPageSize = 20

  const orderViews = [
    { id: 'all', label: 'All', match: () => true },
    {
      id: 'processing',
      label: 'Processing',
      match: (order: Order) => order.status === 'paid' || order.status === 'cod_confirmed',
    },
    { id: 'pending', label: 'Pending payment', match: (order: Order) => order.status === 'pending' },
    { id: 'cancelled', label: 'Cancelled', match: (order: Order) => order.status === 'cancelled' },
    { id: 'refunded', label: 'Refunded', match: (order: Order) => order.status === 'refunded' },
    { id: 'failed', label: 'Failed', match: (order: Order) => !order.trashed && order.status === 'failed' },
    { id: 'bin', label: 'Bin', match: (order: Order) => Boolean(order.trashed) },
  ].map((view) =>
    view.id === 'bin'
      ? view
      : {
          ...view,
          match: (order: Order) => !order.trashed && view.match(order),
        },
  )

  const customerOptions = Array.from(
    new Map(
      orders.map((order) => {
        const email = (order.customer.email || '').toLowerCase()
        const name = `${order.customer.firstName || ''} ${order.customer.lastName || ''}`.trim()
        return [email || order.id, { email: email || order.id, label: name || email || order.id }]
      }),
    ).values(),
  ).sort((a, b) => a.label.localeCompare(b.label))

  const filteredOrders = orders.filter((order) => {
    const view = orderViews.find((item) => item.id === statusFilter)
    if (view && !view.match(order)) return false
    if (dateFilter) {
      const created = new Date(order.created_at)
      const month = `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(2, '0')}`
      if (month !== dateFilter) return false
    }
    if (customerFilter && (order.customer.email || '').toLowerCase() !== customerFilter && order.id !== customerFilter) {
      return false
    }
    const query = appliedSearch.trim().toLowerCase()
    if (!query) return true
    return [
      order.id,
      order.customer.firstName,
      order.customer.lastName,
      order.customer.email,
      order.customer.phone,
      order.customer.pin,
      order.razorpay_payment_id,
      ...order.items.map((item) => item.name),
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query)
  })

  const orderMonths = Array.from(
    new Set(
      orders.map((order) => {
        const created = new Date(order.created_at)
        return `${created.getFullYear()}-${String(created.getMonth() + 1).padStart(2, '0')}`
      }),
    ),
  ).sort((a, b) => b.localeCompare(a))

  const orderPageCount = Math.max(1, Math.ceil(filteredOrders.length / orderPageSize))
  const currentOrderPage = Math.min(orderPage, orderPageCount)
  const pagedOrders = filteredOrders.slice(
    (currentOrderPage - 1) * orderPageSize,
    currentOrderPage * orderPageSize,
  )
  const openOrder = orders.find((order) => order.id === openOrderId) ?? null

  const applyBulkAction = async () => {
    if (!bulkAction) return
    if (selectedOrders.length === 0) {
      setError('Select at least one order.')
      return
    }
    try {
      const response = await apiFetch('/admin/orders/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: selectedOrders, status: bulkAction }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setOrders((current) =>
        current.map((order) =>
          selectedOrders.includes(order.id) ? { ...order, status: bulkAction } : order,
        ),
      )
      setNotice(`Updated ${selectedOrders.length} order${selectedOrders.length === 1 ? '' : 's'}.`)
      setSelectedOrders([])
      setBulkAction('')
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the selected orders.')
    }
  }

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
                  <ArrowLeftIcon /> Back to list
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
                              <button
                                type="button"
                                className="admin-text-button"
                                aria-label="Edit coupon"
                                title="Edit"
                                onClick={() => editCoupon(coupon)}
                              >
                                <PencilIcon />
                              </button>
                              <span className="products-table-sep" aria-hidden="true">
                                |
                              </span>
                              <button
                                type="button"
                                className="admin-delete-button"
                                aria-label="Delete coupon"
                                title="Delete"
                                onClick={() => void removeCoupon(coupon)}
                              >
                                <TrashIcon />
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
              <span className="dashboard-stat-icon red">
                <ArrowUpRightIcon />
              </span>
              <div>
                <small>Total orders</small>
                <strong>{orders.length}</strong>
              </div>
            </article>
            <article>
              <span className="dashboard-stat-icon green">
                <IndianRupeeIcon />
              </span>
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

          {openOrder ? (
            <AdminOrderEditPage
              order={openOrder as EditableOrder}
              allOrders={orders as EditableOrder[]}
              onBack={() => setOpenOrderId(null)}
              onSaved={(saved) =>
                setOrders((current) =>
                  current.map((item) =>
                    item.id === saved.id ? ({ ...item, ...saved } as Order) : item,
                  ),
                )
              }
              onNotice={setNotice}
              onError={setError}
            />
          ) : (
            <article className="dashboard-card orders-card wc-orders">
              <div className="wc-orders-head">
                <h2>Orders</h2>
                <form
                  className="wc-order-search"
                  onSubmit={(event) => {
                    event.preventDefault()
                    setAppliedSearch(orderSearch)
                    setOrderPage(1)
                  }}
                >
                  <input
                    type="search"
                    value={orderSearch}
                    placeholder="Search orders"
                    aria-label="Search orders"
                    onChange={(event) => setOrderSearch(event.target.value)}
                  />
                  <button type="submit">Search orders</button>
                </form>
              </div>
              <ul className="wc-status-links">
                {orderViews.map((view, index) => (
                  <li key={view.id}>
                    {index > 0 ? <span aria-hidden="true">|</span> : null}
                    <button
                      type="button"
                      className={statusFilter === view.id ? 'current' : undefined}
                      onClick={() => {
                        setStatusFilter(view.id)
                        setOrderPage(1)
                      }}
                    >
                      {view.label} <span>({orders.filter(view.match).length})</span>
                    </button>
                  </li>
                ))}
              </ul>
              <div className="wc-orders-toolbar">
                <select
                  value={bulkAction}
                  aria-label="Bulk actions"
                  onChange={(event) => setBulkAction(event.target.value)}
                >
                  <option value="">Bulk actions</option>
                  <option value="paid">Change status to processing (paid)</option>
                  <option value="cod_confirmed">Change status to COD confirmed</option>
                  <option value="pending">Change status to pending payment</option>
                  <option value="cancelled">Change status to cancelled</option>
                  <option value="refunded">Change status to refunded</option>
                  <option value="failed">Change status to failed</option>
                </select>
                <button type="button" onClick={() => void applyBulkAction()}>Apply</button>
                <select
                  value={dateFilter}
                  aria-label="Filter by date"
                  onChange={(event) => {
                    setDateFilter(event.target.value)
                    setOrderPage(1)
                  }}
                >
                  <option value="">All dates</option>
                  {orderMonths.map((month) => (
                    <option key={month} value={month}>
                      {new Date(`${month}-01T00:00:00`).toLocaleDateString('en-IN', {
                        month: 'long',
                        year: 'numeric',
                      })}
                    </option>
                  ))}
                </select>
                <select
                  value={customerFilter}
                  aria-label="Filter by registered customer"
                  onChange={(event) => {
                    setCustomerFilter(event.target.value)
                    setOrderPage(1)
                  }}
                >
                  <option value="">Filter by customer</option>
                  {customerOptions.map((customer) => (
                    <option key={customer.email} value={customer.email}>
                      {customer.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => {
                    setOrderPage(1)
                  }}
                >
                  Filter
                </button>
                <div className="wc-pagination">
                  <span>{filteredOrders.length} items</span>
                  <button
                    type="button"
                    disabled={currentOrderPage <= 1}
                    onClick={() => setOrderPage(currentOrderPage - 1)}
                    aria-label="Previous page"
                  >
                    ‹
                  </button>
                  <span>
                    {currentOrderPage} of {orderPageCount}
                  </span>
                  <button
                    type="button"
                    disabled={currentOrderPage >= orderPageCount}
                    onClick={() => setOrderPage(currentOrderPage + 1)}
                    aria-label="Next page"
                  >
                    ›
                  </button>
                </div>
              </div>
              {pagedOrders.length === 0 ? (
                <p className="admin-empty">No orders found.</p>
              ) : (
                <div className="orders-table-wrap">
                  <table className="orders-table wc-table">
                    <thead>
                      <tr>
                        <th>
                          <input
                            type="checkbox"
                            aria-label="Select all orders on this page"
                            checked={
                              pagedOrders.length > 0 &&
                              pagedOrders.every((order) => selectedOrders.includes(order.id))
                            }
                            onChange={(event) => {
                              const ids = pagedOrders.map((order) => order.id)
                              setSelectedOrders((current) =>
                                event.target.checked
                                  ? Array.from(new Set([...current, ...ids]))
                                  : current.filter((id) => !ids.includes(id)),
                              )
                            }}
                          />
                        </th>
                        <th>Order</th>
                        <th>Date</th>
                        <th>Status</th>
                        <th>Total</th>
                        <th>Payment</th>
                        <th>Origin</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pagedOrders.map((order) => (
                        <tr key={order.id}>
                          <td>
                            <input
                              type="checkbox"
                              aria-label={`Select order ${order.id}`}
                              checked={selectedOrders.includes(order.id)}
                              onChange={(event) =>
                                setSelectedOrders((current) =>
                                  event.target.checked
                                    ? [...current, order.id]
                                    : current.filter((id) => id !== order.id),
                                )
                              }
                            />
                          </td>
                          <td>
                            <button
                              type="button"
                              className="wc-order-link"
                              onClick={() => setOpenOrderId(order.id)}
                            >
                              {order.id} {order.customer.firstName} {order.customer.lastName}
                            </button>
                            <button
                              type="button"
                              className="wc-preview"
                              aria-label={`View order ${order.id}`}
                              onClick={() => setOpenOrderId(order.id)}
                            >
                              ◉
                            </button>
                            <small>{order.customer.email}</small>
                          </td>
                          <td>
                            {new Date(order.created_at).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              year: 'numeric',
                            })}
                          </td>
                          <td>
                            <span className={`wc-status wc-status-${order.status}`}>
                              {statusLabel(order.status)}
                            </span>
                          </td>
                          <td>
                            {formatMoney(order.amount_paise)}
                            {order.coupon_code ? (
                              <small>
                                {order.coupon_code} · -{formatMoney(order.discount_paise)}
                              </small>
                            ) : null}
                          </td>
                          <td>{order.payment_method === 'razorpay' ? 'Razorpay' : 'Cash on delivery'}</td>
                          <td>{order.customer_id ? 'Registered' : 'Direct'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </article>
          )}
        </>
      )}
    </section>
  )
}
