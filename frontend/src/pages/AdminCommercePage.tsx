import { useEffect, useMemo, useState } from 'react'
import { apiFetch } from '../api'

type CustomerDetails = {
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

type PaymentRow = {
  id: string
  amount_paise: number
  currency: string
  payment_method: 'razorpay' | 'cod'
  status: string
  customer: CustomerDetails
  razorpay_order_id: string | null
  razorpay_payment_id: string | null
  created_at: string
  updated_at: string
}

type CustomerRow = {
  key: string
  id: string | null
  registered: boolean
  role: string
  email: string
  firstName: string
  lastName: string
  phone: string
  address: string
  city: string
  state: string
  pin: string
  country: string
  createdAt: string
  orders: number
  spentPaise: number
  lastOrderAt: string | null
  orderIds: string[]
}

type Report = {
  totalOrders: number
  paidOrders: number
  revenuePaise: number
  averageOrderPaise: number
  discountsPaise: number
  shippingPaise: number
  refundedPaise: number
  byStatus: Record<string, number>
  byPayment: Record<string, { orders: number; revenuePaise: number }>
  byDay: { date: string; orders: number; revenuePaise: number }[]
  topProducts: { name: string; quantity: number; revenuePaise: number }[]
}

function formatMoney(paise: number) {
  return `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatDate(value: string | null) {
  if (!value) return '—'
  return new Date(value).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function statusLabel(status: string) {
  const labels: Record<string, string> = {
    pending: 'Pending payment',
    paid: 'Processing',
    cod_confirmed: 'Processing',
    completed: 'Completed',
    failed: 'Failed',
    cancelled: 'Cancelled',
    refunded: 'Refunded',
  }
  return labels[status] ?? status.replace('_', ' ')
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

export default function AdminCommercePage({
  section,
}: {
  section: 'customers' | 'payments' | 'reports'
}) {
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  const [payments, setPayments] = useState<PaymentRow[]>([])
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [paymentFilter, setPaymentFilter] = useState('all')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    const endpoint =
      section === 'customers'
        ? '/admin/customers'
        : section === 'payments'
          ? '/admin/payments'
          : '/admin/reports'
    apiFetch(endpoint)
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response))
        const data = await response.json()
        if (!active) return
        if (section === 'customers') setCustomers(data as CustomerRow[])
        else if (section === 'payments') setPayments(data as PaymentRow[])
        else setReport(data as Report)
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load this page.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [section])

  const visibleCustomers = useMemo(() => {
    const query = search.trim().toLowerCase()
    if (!query) return customers
    return customers.filter((customer) =>
      [
        customer.firstName,
        customer.lastName,
        customer.email,
        customer.phone,
        customer.address,
        customer.city,
        customer.pin,
        ...customer.orderIds,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query),
    )
  }, [customers, search])

  const visiblePayments = useMemo(() => {
    const query = search.trim().toLowerCase()
    return payments.filter((payment) => {
      if (paymentFilter === 'razorpay' && payment.payment_method !== 'razorpay') return false
      if (paymentFilter === 'cod' && payment.payment_method !== 'cod') return false
      if (paymentFilter !== 'all' && paymentFilter !== 'razorpay' && paymentFilter !== 'cod') {
        if (payment.status !== paymentFilter) return false
      }
      if (!query) return true
      return [
        payment.id,
        payment.razorpay_order_id,
        payment.razorpay_payment_id,
        payment.customer?.email,
        payment.customer?.firstName,
        payment.customer?.lastName,
        payment.customer?.phone,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query)
    })
  }, [payments, paymentFilter, search])

  const title =
    section === 'customers' ? 'Customers' : section === 'payments' ? 'Payments' : 'Reports'
  const description =
    section === 'customers'
      ? 'Customers who checked out, including guests, with their contact and shipping details.'
      : section === 'payments'
        ? 'Payment records for checkout orders, including Razorpay payment IDs and cash on delivery.'
        : 'Sales, order status, payment methods, and best-selling products.'

  return (
    <section className="commerce-section">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">SALES</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </div>

      {error && (
        <div className="admin-alert" role="alert">
          {error}
        </div>
      )}
      {loading ? <p className="admin-empty">Loading…</p> : null}

      {!loading && section === 'customers' ? (
        <article className="dashboard-card">
          <div className="wc-orders-toolbar">
            <input
              type="search"
              value={search}
              placeholder="Search customers, email, phone, PIN or order"
              aria-label="Search customers"
              onChange={(event) => setSearch(event.target.value)}
            />
            <span>{visibleCustomers.length} customers</span>
          </div>
          {visibleCustomers.length === 0 ? (
            <p className="admin-empty">No customers found.</p>
          ) : (
            <div className="orders-table-wrap">
              <table className="orders-table wc-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Email</th>
                    <th>Phone</th>
                    <th>Shipping address</th>
                    <th>Type</th>
                    <th>Orders</th>
                    <th>Total spent</th>
                    <th>Last order</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleCustomers.map((customer) => (
                    <tr key={customer.key}>
                      <td>
                        <strong>
                          {`${customer.firstName} ${customer.lastName}`.trim() || '—'}
                        </strong>
                      </td>
                      <td>{customer.email || '—'}</td>
                      <td>{customer.phone || '—'}</td>
                      <td>
                        {[customer.address, customer.city, customer.state, customer.pin, customer.country]
                          .filter(Boolean)
                          .join(', ') || '—'}
                      </td>
                      <td>{customer.registered ? 'Registered' : 'Guest'}</td>
                      <td title={customer.orderIds.join(', ')}>{customer.orders}</td>
                      <td>{formatMoney(customer.spentPaise)}</td>
                      <td>{formatDate(customer.lastOrderAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      ) : null}

      {!loading && section === 'payments' ? (
        <article className="dashboard-card">
          <div className="wc-orders-toolbar">
            <input
              type="search"
              value={search}
              placeholder="Search order, payment ID, customer or email"
              aria-label="Search payments"
              onChange={(event) => setSearch(event.target.value)}
            />
            <select
              value={paymentFilter}
              aria-label="Filter payments"
              onChange={(event) => setPaymentFilter(event.target.value)}
            >
              <option value="all">All payments</option>
              <option value="razorpay">Razorpay</option>
              <option value="cod">Cash on delivery</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="refunded">Refunded</option>
            </select>
            <span>{visiblePayments.length} payments</span>
          </div>
          {visiblePayments.length === 0 ? (
            <p className="admin-empty">No payments found.</p>
          ) : (
            <div className="orders-table-wrap">
              <table className="orders-table wc-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Method</th>
                    <th>Payment ID</th>
                    <th>Status</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePayments.map((payment) => (
                    <tr key={payment.id}>
                      <td>
                        <strong>{payment.id}</strong>
                        {payment.razorpay_order_id ? <small>{payment.razorpay_order_id}</small> : null}
                      </td>
                      <td>{formatDate(payment.created_at)}</td>
                      <td>
                        <strong>
                          {`${payment.customer?.firstName ?? ''} ${payment.customer?.lastName ?? ''}`.trim()}
                        </strong>
                        <small>{payment.customer?.email}</small>
                      </td>
                      <td>{payment.payment_method === 'razorpay' ? 'Razorpay' : 'Cash on delivery'}</td>
                      <td>{payment.razorpay_payment_id || (payment.payment_method === 'cod' ? 'COD' : '—')}</td>
                      <td>
                        <span className={`wc-status wc-status-${payment.status}`}>
                          {statusLabel(payment.status)}
                        </span>
                      </td>
                      <td>{formatMoney(payment.amount_paise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      ) : null}

      {!loading && section === 'reports' && report ? (
        <>
          <div className="dashboard-stats commerce-stats wc-report-stats">
            <article>
              <div>
                <small>Total orders</small>
                <strong>{report.totalOrders}</strong>
              </div>
            </article>
            <article>
              <div>
                <small>Net revenue</small>
                <strong>{formatMoney(report.revenuePaise)}</strong>
              </div>
            </article>
            <article>
              <div>
                <small>Average order</small>
                <strong>{formatMoney(report.averageOrderPaise)}</strong>
              </div>
            </article>
            <article>
              <div>
                <small>Discounts</small>
                <strong>{formatMoney(report.discountsPaise)}</strong>
              </div>
            </article>
            <article>
              <div>
                <small>Shipping collected</small>
                <strong>{formatMoney(report.shippingPaise)}</strong>
              </div>
            </article>
            <article>
              <div>
                <small>Refunded</small>
                <strong>{formatMoney(report.refundedPaise)}</strong>
              </div>
            </article>
          </div>

          <div className="wc-report-grid">
            <article className="dashboard-card">
              <h3>Orders by status</h3>
              <table className="orders-table wc-table">
                <tbody>
                  {Object.entries(report.byStatus).map(([status, count]) => (
                    <tr key={status}>
                      <td>{statusLabel(status)}</td>
                      <td>{count}</td>
                    </tr>
                  ))}
                  {Object.keys(report.byStatus).length === 0 ? (
                    <tr>
                      <td>No orders yet.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </article>
            <article className="dashboard-card">
              <h3>Sales by payment method</h3>
              <table className="orders-table wc-table">
                <thead>
                  <tr>
                    <th>Method</th>
                    <th>Orders</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(report.byPayment).map(([method, value]) => (
                    <tr key={method}>
                      <td>{method === 'razorpay' ? 'Razorpay' : 'Cash on delivery'}</td>
                      <td>{value.orders}</td>
                      <td>{formatMoney(value.revenuePaise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </article>
            <article className="dashboard-card">
              <h3>Top products</h3>
              <table className="orders-table wc-table">
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>Quantity</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {report.topProducts.map((product) => (
                    <tr key={product.name}>
                      <td>{product.name}</td>
                      <td>{product.quantity}</td>
                      <td>{formatMoney(product.revenuePaise)}</td>
                    </tr>
                  ))}
                  {report.topProducts.length === 0 ? (
                    <tr>
                      <td colSpan={3}>No product sales yet.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </article>
            <article className="dashboard-card">
              <h3>Daily sales</h3>
              <table className="orders-table wc-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Orders</th>
                    <th>Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {report.byDay.map((day) => (
                    <tr key={day.date}>
                      <td>{new Date(`${day.date}T00:00:00`).toLocaleDateString('en-IN')}</td>
                      <td>{day.orders}</td>
                      <td>{formatMoney(day.revenuePaise)}</td>
                    </tr>
                  ))}
                  {report.byDay.length === 0 ? (
                    <tr>
                      <td colSpan={3}>No completed sales yet.</td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </article>
          </div>
        </>
      ) : null}
    </section>
  )
}
