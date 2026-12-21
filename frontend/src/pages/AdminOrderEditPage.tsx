import { useEffect, useMemo, useState } from 'react'
import { apiFetch, apiResourceUrl } from '../api'
import { statusLabel } from './AdminCommercePage'

export type OrderAddress = {
  firstName?: string
  lastName?: string
  email?: string
  phone?: string
  address?: string
  city?: string
  state?: string
  pin?: string
  country?: string
}

export type EditableOrder = {
  id: string
  amount_paise: number
  subtotal_paise: number
  shipping_paise: number
  discount_paise: number
  coupon_code: string | null
  payment_method: 'razorpay' | 'cod'
  status: string
  customer: OrderAddress
  billing?: OrderAddress | null
  items: {
    name: string
    quantity: number
    pricePaise?: number
    image?: string
    slug?: string
  }[]
  created_at: string
  customer_id?: string | null
  razorpay_order_id?: string | null
  razorpay_payment_id?: string | null
  customer_ip?: string
  trashed?: boolean
}

type Note = {
  id: string
  content: string
  visibility: 'private' | 'customer'
  author: string
  created_at: string
}

type CustomerOption = {
  id: string | null
  email: string
  firstName: string
  lastName: string
  registered: boolean
  orders: number
  spentPaise: number
}

function formatMoney(paise: number) {
  return `₹${(paise / 100).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function pad(value: number) {
  return String(value).padStart(2, '0')
}

function dateParts(value: string) {
  const date = new Date(value)
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    hour: pad(date.getHours()),
    minute: pad(date.getMinutes()),
  }
}

function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function addressLines(address: OrderAddress) {
  const name = `${address.firstName ?? ''} ${address.lastName ?? ''}`.trim()
  const locality = [address.city, address.state, address.pin].filter(Boolean).join(', ')
  return [name, address.address, locality, address.country].filter(Boolean)
}

const ADDRESS_FIELDS: { key: keyof OrderAddress; label: string }[] = [
  { key: 'firstName', label: 'First name' },
  { key: 'lastName', label: 'Last name' },
  { key: 'address', label: 'Address' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'pin', label: 'PIN code' },
  { key: 'country', label: 'Country' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
]

export default function AdminOrderEditPage({
  order,
  allOrders,
  onBack,
  onSaved,
  onNotice,
  onError,
}: {
  order: EditableOrder
  allOrders: EditableOrder[]
  onBack: () => void
  onSaved: (order: EditableOrder) => void
  onNotice: (message: string) => void
  onError: (message: string) => void
}) {
  const initialDate = dateParts(order.created_at)
  const [status, setStatus] = useState(order.status)
  const [orderDate, setOrderDate] = useState(initialDate.date)
  const [hour, setHour] = useState(initialDate.hour)
  const [minute, setMinute] = useState(initialDate.minute)
  const [customerId, setCustomerId] = useState(order.customer_id ? String(order.customer_id) : '')
  const [shipping, setShipping] = useState<OrderAddress>({ ...order.customer })
  const [billing, setBilling] = useState<OrderAddress>({ ...(order.billing || order.customer) })
  const [editingBilling, setEditingBilling] = useState(false)
  const [editingShipping, setEditingShipping] = useState(false)
  const [customers, setCustomers] = useState<CustomerOption[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [noteText, setNoteText] = useState('')
  const [noteVisibility, setNoteVisibility] = useState<'private' | 'customer'>('private')
  const [action, setAction] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const parts = dateParts(order.created_at)
    setStatus(order.status)
    setOrderDate(parts.date)
    setHour(parts.hour)
    setMinute(parts.minute)
    setCustomerId(order.customer_id ? String(order.customer_id) : '')
    setShipping({ ...order.customer })
    setBilling({ ...(order.billing || order.customer) })
    setEditingBilling(false)
    setEditingShipping(false)
  }, [order])

  useEffect(() => {
    let active = true
    Promise.all([apiFetch(`/admin/orders/${order.id}/notes`), apiFetch('/admin/customers')])
      .then(async ([notesResponse, customersResponse]) => {
        if (!active) return
        if (notesResponse.ok) setNotes((await notesResponse.json()) as Note[])
        if (customersResponse.ok) setCustomers((await customersResponse.json()) as CustomerOption[])
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [order.id])

  const registeredCustomers = customers.filter((customer) => customer.registered && customer.id)
  const history = useMemo(() => {
    const email = (order.customer.email || '').toLowerCase()
    const related = allOrders.filter(
      (item) => !item.trashed && (item.customer.email || '').toLowerCase() === email,
    )
    const paid = related.filter((item) => ['paid', 'cod_confirmed', 'completed'].includes(item.status))
    return {
      orders: related.length,
      spent: paid.reduce((sum, item) => sum + item.amount_paise, 0),
    }
  }, [allOrders, order.customer.email])

  const saveOrder = async (overrides: { status?: string; trashed?: boolean } = {}) => {
    setSaving(true)
    try {
      const original = dateParts(order.created_at)
      const dateUnchanged =
        orderDate === original.date &&
        pad(Number(hour) || 0) === original.hour &&
        pad(Number(minute) || 0) === original.minute
      const createdAt = dateUnchanged
        ? new Date(order.created_at)
        : new Date(`${orderDate}T${pad(Number(hour) || 0)}:${pad(Number(minute) || 0)}:00`)
      const response = await apiFetch(`/admin/orders/${order.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: overrides.status ?? status,
          createdAt: Number.isNaN(createdAt.getTime()) ? order.created_at : createdAt.toISOString(),
          customerId: customerId || null,
          customer: shipping,
          billing,
          ...(typeof overrides.trashed === 'boolean' ? { trashed: overrides.trashed } : {}),
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const saved = (await response.json()) as EditableOrder
      onSaved(saved)
      if (overrides.status) setStatus(overrides.status)
      const notesResponse = await apiFetch(`/admin/orders/${order.id}/notes`)
      if (notesResponse.ok) setNotes((await notesResponse.json()) as Note[])
      onNotice(
        overrides.trashed
          ? `Order ${order.id} moved to the bin.`
          : overrides.trashed === false
            ? `Order ${order.id} restored.`
            : `Order ${order.id} updated.`,
      )
      if (overrides.trashed) onBack()
      return true
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : 'Could not update the order.')
      return false
    } finally {
      setSaving(false)
    }
  }

  const addNote = async () => {
    if (!noteText.trim()) {
      onError('Enter a note before adding it.')
      return
    }
    try {
      const response = await apiFetch(`/admin/orders/${order.id}/notes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content: noteText, visibility: noteVisibility }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const note = (await response.json()) as Note
      setNotes((current) => [note, ...current])
      setNoteText('')
      onNotice('Order note added.')
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : 'Could not add the note.')
    }
  }

  const deleteNote = async (note: Note) => {
    if (!window.confirm('Delete this order note?')) return
    const response = await apiFetch(`/admin/orders/${order.id}/notes/${note.id}`, {
      method: 'DELETE',
    })
    if (!response.ok) {
      onError(await readError(response))
      return
    }
    setNotes((current) => current.filter((item) => item.id !== note.id))
  }

  const printOrderSlip = () => {
    const slipWindow = window.open('', '_blank', 'width=820,height=900')
    if (!slipWindow) {
      onError('Allow pop-ups for this site to print the order slip.')
      return
    }

    const paymentName = order.payment_method === 'razorpay' ? 'Razorpay' : 'Cash on Delivery'
    const addressHtml = (address: OrderAddress) => {
      const lines = [
        ...addressLines(address),
        address.email ? `Email: ${address.email}` : '',
        address.phone ? `Phone: ${address.phone}` : '',
      ].filter(Boolean)
      return lines.length
        ? lines.map((line) => `<div>${escapeHtml(line)}</div>`).join('')
        : '<div>—</div>'
    }
    const itemRows = order.items
      .map((item) => {
        const price = typeof item.pricePaise === 'number' ? item.pricePaise : null
        return `<tr>
          <td>${escapeHtml(item.name)}</td>
          <td>${price === null ? '—' : escapeHtml(formatMoney(price))}</td>
          <td>${escapeHtml(item.quantity)}</td>
          <td>${price === null ? '—' : escapeHtml(formatMoney(price * item.quantity))}</td>
        </tr>`
      })
      .join('')
    const customerNotes = notes
      .filter((note) => note.visibility === 'customer')
      .map((note) => `<li>${escapeHtml(note.content)}</li>`)
      .join('')

    slipWindow.document.open()
    slipWindow.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Order slip ${escapeHtml(order.id)}</title>
  <style>
    body { font-family: Arial, sans-serif; color: #171717; margin: 32px; font-size: 14px; }
    header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #171717; padding-bottom: 16px; margin-bottom: 20px; }
    h1 { margin: 0; font-size: 26px; }
    h2 { margin: 0 0 8px; font-size: 16px; }
    .meta { text-align: right; line-height: 1.6; }
    .addresses { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
    th, td { border: 1px solid #ccc; padding: 8px 10px; text-align: left; }
    th { background: #f4f4f4; }
    td:nth-child(n+2), th:nth-child(n+2) { text-align: right; }
    .totals { width: 320px; margin-left: auto; }
    .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
    .totals .grand { border-top: 1px solid #171717; font-weight: 700; margin-top: 4px; padding-top: 8px; }
    .notes { margin-top: 24px; }
    .toolbar { margin-bottom: 20px; }
    .toolbar button { padding: 8px 16px; cursor: pointer; }
    @media print { .toolbar { display: none; } body { margin: 0; } }
  </style>
</head>
<body>
  <div class="toolbar"><button type="button" onclick="window.print()">Print</button></div>
  <header>
    <div>
      <h1>My Rare Store</h1>
      <div>Order slip</div>
    </div>
    <div class="meta">
      <div><strong>Order #${escapeHtml(order.id)}</strong></div>
      <div>Date: ${escapeHtml(new Date(order.created_at).toLocaleString('en-IN'))}</div>
      <div>Status: ${escapeHtml(statusLabel(status))}</div>
      <div>Payment: ${escapeHtml(paymentName)}</div>
      ${order.razorpay_payment_id ? `<div>Transaction ID: ${escapeHtml(order.razorpay_payment_id)}</div>` : ''}
    </div>
  </header>
  <section class="addresses">
    <div>
      <h2>Billing address</h2>
      ${addressHtml(billing)}
    </div>
    <div>
      <h2>Shipping address</h2>
      ${addressHtml(shipping)}
    </div>
  </section>
  <table>
    <thead>
      <tr><th>Product</th><th>Price</th><th>Qty</th><th>Total</th></tr>
    </thead>
    <tbody>${itemRows || '<tr><td colspan="4">No items.</td></tr>'}</tbody>
  </table>
  <div class="totals">
    <div><span>Items subtotal</span><span>${escapeHtml(formatMoney(order.subtotal_paise))}</span></div>
    <div><span>Shipping</span><span>${escapeHtml(formatMoney(order.shipping_paise))}</span></div>
    ${order.discount_paise > 0 ? `<div><span>Discount${order.coupon_code ? ` (${escapeHtml(order.coupon_code)})` : ''}</span><span>-${escapeHtml(formatMoney(order.discount_paise))}</span></div>` : ''}
    <div class="grand"><span>Order total</span><span>${escapeHtml(formatMoney(order.amount_paise))}</span></div>
  </div>
  ${customerNotes ? `<section class="notes"><h2>Customer notes</h2><ul>${customerNotes}</ul></section>` : ''}
</body>
</html>`)
    slipWindow.document.close()
    slipWindow.focus()
    slipWindow.setTimeout(() => slipWindow.print(), 250)
    setAction('')
  }

  const runAction = async () => {
    if (!action) {
      onError('Choose an action.')
      return
    }
    if (action === 'print_slip') {
      printOrderSlip()
      return
    }
    try {
      const response = await apiFetch(`/admin/orders/${order.id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const result = (await response.json()) as { message: string; note: Note }
      setNotes((current) => [result.note, ...current])
      onNotice(result.message)
      setAction('')
    } catch (cause) {
      onError(cause instanceof Error ? cause.message : 'Could not run the order action.')
    }
  }

  const paymentName = order.payment_method === 'razorpay' ? 'Razorpay' : 'Cash on Delivery'
  const created = new Date(order.created_at)

  const renderAddressEditor = (
    value: OrderAddress,
    onChange: (next: OrderAddress) => void,
    includeContact: boolean,
  ) => (
    <div className="wc-address-form">
      {ADDRESS_FIELDS.filter(
        (field) => includeContact || (field.key !== 'email' && field.key !== 'phone'),
      ).map((field) => (
        <label key={field.key}>
          {field.label}
          <input
            value={value[field.key] ?? ''}
            onChange={(event) => onChange({ ...value, [field.key]: event.target.value })}
          />
        </label>
      ))}
    </div>
  )

  return (
    <div className="wc-edit-order">
      <div className="wc-edit-top">
        <h2>Edit order</h2>
        <button type="button" className="wc-secondary-button" onClick={onBack}>
          ← Back to orders
        </button>
      </div>

      <div className="wc-edit-layout">
        <div className="wc-edit-main">
          <section className="wc-panel">
            <h3>
              Order #{order.id}
            </h3>
            <p className="wc-order-meta">
              Payment via {paymentName} ({order.id})
              {order.razorpay_payment_id ? `. Transaction ID: ${order.razorpay_payment_id}` : ''}.
              Paid on {created.toLocaleString('en-IN')}. Customer IP: {order.customer_ip || '—'}
            </p>

            <div className="wc-order-columns">
              <div>
                <h4>General</h4>
                <label>
                  Date created:
                  <div className="wc-date-fields">
                    <input
                      type="date"
                      value={orderDate}
                      onChange={(event) => setOrderDate(event.target.value)}
                    />
                    <input
                      type="number"
                      min={0}
                      max={23}
                      aria-label="Hour"
                      value={hour}
                      onChange={(event) => setHour(event.target.value)}
                    />
                    <input
                      type="number"
                      min={0}
                      max={59}
                      aria-label="Minute"
                      value={minute}
                      onChange={(event) => setMinute(event.target.value)}
                    />
                  </div>
                </label>
                <label>
                  Status:
                  <select value={status} onChange={(event) => setStatus(event.target.value)}>
                    <option value="pending">Pending payment</option>
                    <option value="paid">Processing</option>
                    <option value="cod_confirmed">Processing (COD confirmed)</option>
                    <option value="completed">Completed</option>
                    <option value="failed">Failed</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="refunded">Refunded</option>
                  </select>
                </label>
                <label>
                  Customer:
                  <select
                    value={customerId}
                    onChange={(event) => setCustomerId(event.target.value)}
                  >
                    <option value="">Guest</option>
                    {registeredCustomers.map((customer) => (
                      <option key={customer.id} value={String(customer.id)}>
                        {`${customer.firstName} ${customer.lastName}`.trim() || customer.email} (
                        {customer.email})
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div>
                <div className="wc-column-heading">
                  <h4>Billing</h4>
                  <button
                    type="button"
                    className="wc-edit-pencil"
                    aria-label="Edit billing address"
                    onClick={() => setEditingBilling((value) => !value)}
                  >
                    ✎
                  </button>
                </div>
                {editingBilling ? (
                  renderAddressEditor(billing, setBilling, true)
                ) : (
                  <>
                    <p>{`${billing.firstName ?? ''} ${billing.lastName ?? ''}`.trim() || '—'}</p>
                    <p>
                      <strong>Email address:</strong>
                      <br />
                      {billing.email ? <a href={`mailto:${billing.email}`}>{billing.email}</a> : '—'}
                    </p>
                    <p>
                      <strong>Phone:</strong>
                      <br />
                      {billing.phone || '—'}
                    </p>
                    {addressLines(billing).slice(1).map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </>
                )}
                <p className="wc-muted">
                  {customerId ? 'Customer account linked to this order.' : 'Guest checkout.'}
                </p>
              </div>

              <div>
                <div className="wc-column-heading">
                  <h4>Shipping</h4>
                  <button
                    type="button"
                    className="wc-edit-pencil"
                    aria-label="Edit shipping address"
                    onClick={() => setEditingShipping((value) => !value)}
                  >
                    ✎
                  </button>
                </div>
                {editingShipping ? (
                  renderAddressEditor(shipping, setShipping, true)
                ) : addressLines(shipping).length > 0 ? (
                  addressLines(shipping).map((line) => <p key={line}>{line}</p>)
                ) : (
                  <p>No shipping address set.</p>
                )}
              </div>
            </div>
          </section>

          <section className="wc-panel wc-items-panel">
            <table className="wc-items-table">
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Price</th>
                  <th>Qty</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {order.items.map((item, index) => (
                  <tr key={`${item.name}-${index}`}>
                    <td>
                      <div className="wc-product-cell">
                        {item.image ? (
                          <img src={apiResourceUrl(item.image)} alt="" />
                        ) : (
                          <span className="wc-product-placeholder" aria-hidden="true" />
                        )}
                        <span>
                          {item.slug ? (
                            <a href={`/product/${item.slug}`} target="_blank" rel="noreferrer">
                              {item.name}
                            </a>
                          ) : (
                            item.name
                          )}
                        </span>
                      </div>
                    </td>
                    <td>{typeof item.pricePaise === 'number' ? formatMoney(item.pricePaise) : '—'}</td>
                    <td>× {item.quantity}</td>
                    <td>
                      {typeof item.pricePaise === 'number'
                        ? formatMoney(item.pricePaise * item.quantity)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="wc-items-totals">
              <p><span>Items Subtotal:</span><span>{formatMoney(order.subtotal_paise)}</span></p>
              <p><span>Shipping:</span><span>{formatMoney(order.shipping_paise)}</span></p>
              {order.discount_paise > 0 ? (
                <p>
                  <span>Discount{order.coupon_code ? ` (${order.coupon_code})` : ''}:</span>
                  <span>-{formatMoney(order.discount_paise)}</span>
                </p>
              ) : null}
              <p><span>Order Total:</span><span>{formatMoney(order.amount_paise)}</span></p>
              <p className="wc-paid-line">
                <span>{['paid', 'cod_confirmed', 'completed'].includes(order.status) ? 'Paid:' : 'Order status:'}</span>
                <span>
                  {['paid', 'cod_confirmed', 'completed'].includes(order.status)
                    ? formatMoney(order.amount_paise)
                    : statusLabel(order.status)}
                </span>
                <small>
                  {created.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })} via{' '}
                  {paymentName}
                </small>
              </p>
            </div>
            <div className="wc-items-footer">
              <button
                type="button"
                className="wc-secondary-button"
                disabled={saving || status === 'refunded'}
                onClick={() => void saveOrder({ status: 'refunded' })}
              >
                Refund
              </button>
            </div>
          </section>

        </div>

        <aside className="wc-edit-sidebar">
          <section className="wc-panel">
            <h3>Order actions</h3>
            <div className="wc-action-row">
              <select
                aria-label="Order actions"
                value={action}
                onChange={(event) => setAction(event.target.value)}
              >
                <option value="">Choose an action...</option>
                <option value="email_invoice">Email invoice / order details to customer</option>
                <option value="resend_notification">Resend new order notification</option>
                <option value="print_slip">Print order slip</option>
              </select>
              <button type="button" className="wc-secondary-button" onClick={() => void runAction()}>
                ›
              </button>
            </div>
            <div className="wc-action-footer">
              {order.trashed ? (
                <button
                  type="button"
                  className="wc-text-button"
                  onClick={() => void saveOrder({ trashed: false })}
                >
                  Restore
                </button>
              ) : (
                <button
                  type="button"
                  className="wc-text-button danger"
                  onClick={() => {
                    if (window.confirm(`Move order ${order.id} to the bin?`)) {
                      void saveOrder({ trashed: true })
                    }
                  }}
                >
                  Move to bin
                </button>
              )}
              <button
                type="button"
                className="wc-update-button"
                disabled={saving}
                onClick={() => void saveOrder()}
              >
                {saving ? 'Updating…' : 'Update'}
              </button>
            </div>
          </section>

          <section className="wc-panel">
            <h3>Order attribution</h3>
            <p>
              <strong>Origin</strong>
              <br />
              {order.customer_id ? 'Registered customer' : 'Direct'}
            </p>
          </section>

          <section className="wc-panel">
            <h3>Customer history</h3>
            <p>
              <strong>Total orders</strong>
              <br />
              {history.orders}
            </p>
            <p>
              <strong>Total revenue</strong>
              <br />
              {formatMoney(history.spent)}
            </p>
            <p>
              <strong>Average order value</strong>
              <br />
              {formatMoney(history.orders ? Math.round(history.spent / history.orders) : 0)}
            </p>
          </section>

          <section className="wc-panel">
            <h3>Order notes</h3>
            <label>
              Add note
              <textarea
                rows={4}
                value={noteText}
                onChange={(event) => setNoteText(event.target.value)}
              />
            </label>
            <label>
              Visibility
              <select
                value={noteVisibility}
                onChange={(event) =>
                  setNoteVisibility(event.target.value === 'customer' ? 'customer' : 'private')
                }
              >
                <option value="private">Private note</option>
                <option value="customer">Note to customer</option>
              </select>
            </label>
            <div className="wc-note-add">
              <button type="button" className="wc-secondary-button" onClick={() => void addNote()}>
                Add {noteVisibility === 'customer' ? 'customer' : 'private'} note
              </button>
            </div>
            <ul className="wc-notes-list">
              {notes.map((note) => (
                <li key={note.id} className={note.visibility === 'customer' ? 'customer-note' : ''}>
                  <p>{note.content}</p>
                  <small>
                    {new Date(note.created_at).toLocaleString('en-IN')} by {note.author}.{' '}
                    <button type="button" className="wc-text-button" onClick={() => void deleteNote(note)}>
                      Delete
                    </button>
                  </small>
                </li>
              ))}
              <li>
                <p>
                  Order status is {statusLabel(order.status)}. Payment via {paymentName}.
                </p>
                <small>{created.toLocaleString('en-IN')}</small>
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}
