import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { apiFetch, apiResourceUrl } from '../api'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useCart } from '../context/CartContext'
import { useAccount } from '../context/AccountContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { formatInr } from '../data/home'
import '../styles/mockup.css'
import '../styles/checkout.css'

type Payment = 'razorpay' | 'cod'

type RazorpayResponse = {
  razorpay_payment_id: string
  razorpay_order_id: string
  razorpay_signature: string
}

type RazorpayOptions = {
  key: string
  amount: number
  currency: string
  name: string
  description: string
  order_id: string
  prefill: { name: string; email: string; contact: string }
  theme: { color: string }
  handler: (response: RazorpayResponse) => void
  modal?: { ondismiss?: () => void }
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void
      on: (
        event: string,
        callback: (response: { error?: { description?: string } }) => void,
      ) => void
    }
  }
}

function loadRazorpay() {
  return new Promise<void>((resolve, reject) => {
    if (window.Razorpay) {
      resolve()
      return
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-razorpay]')
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true })
      existing.addEventListener('error', () => reject(new Error('Could not load Razorpay.')), {
        once: true,
      })
      return
    }

    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.async = true
    script.dataset.razorpay = 'true'
    script.addEventListener('load', () => resolve(), { once: true })
    script.addEventListener('error', () => reject(new Error('Could not load Razorpay.')), {
      once: true,
    })
    document.head.appendChild(script)
  })
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

export default function CheckoutPage() {
  const { cartItems, cartCount, cartTotal, toast, clearCart, showToast } = useCart()
  const { customer, loading: accountLoading } = useAccount()
  const { settings: siteSettings } = useSiteSettings()
  const checkoutSettings = siteSettings.checkout
  const [details, setDetails] = useState({
    email: '',
    phone: '',
    firstName: '',
    lastName: '',
    address: '',
    city: '',
    state: '',
    pin: '',
    country: 'India',
  })
  const [prefilledFor, setPrefilledFor] = useState<string | null>(null)

  useEffect(() => {
    if (!customer || prefilledFor === String(customer.id)) return
    setDetails({
      email: customer.email || '',
      phone: customer.phone || '',
      firstName: customer.firstName || '',
      lastName: customer.lastName || '',
      address: customer.address || '',
      city: customer.city || '',
      state: customer.state || '',
      pin: customer.pin || '',
      country: customer.country || 'India',
    })
    setPrefilledFor(String(customer.id))
    if (/^[0-9]{6}$/.test(customer.pin || '')) void quoteShipping(customer.pin || '')
  }, [customer, prefilledFor])

  const updateDetail = (field: keyof typeof details, value: string) => {
    setDetails((current) => ({ ...current, [field]: value }))
  }
  const [payment, setPayment] = useState<Payment>('razorpay')
  const [paymentConfig, setPaymentConfig] = useState({
    razorpayEnabled: false,
    codEnabled: true,
  })
  const [shippingConfig, setShippingConfig] = useState({
    enabled: true,
    flatFeePaise: 9900,
    freeThresholdPaise: 99900,
  })
  const [shippingQuote, setShippingQuote] = useState<{
    serviceable: boolean
    feePaise: number
    reason: string
  } | null>(null)
  const [shippingLoading, setShippingLoading] = useState(false)
  const [couponCode, setCouponCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [placed, setPlaced] = useState<{ orderId: string; total: number; count: number } | null>(
    null,
  )

  const shipping =
    (shippingQuote ? shippingQuote.feePaise / 100 : undefined) ??
    (cartTotal >= shippingConfig.freeThresholdPaise / 100 || cartTotal === 0
      ? 0
      : shippingConfig.flatFeePaise / 100)
  const total = cartTotal + shipping

  useEffect(() => {
    let active = true
    Promise.all([apiFetch('/payments/config'), apiFetch('/shipping/config')])
      .then(async ([paymentResponse, shippingResponse]) => {
        if (!paymentResponse.ok) throw new Error(await readError(paymentResponse))
        if (!shippingResponse.ok) throw new Error(await readError(shippingResponse))
        const config = (await paymentResponse.json()) as {
          razorpayEnabled: boolean
          codEnabled: boolean
        }
        const shippingSettings = (await shippingResponse.json()) as {
          enabled: boolean
          flatFeePaise: number
          freeThresholdPaise: number
        }
        if (!active) return
        setPaymentConfig(config)
        setShippingConfig(shippingSettings)
        setPayment(config.razorpayEnabled ? 'razorpay' : 'cod')
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load payment options.')
      })
    return () => {
      active = false
    }
  }, [])

  const quoteShipping = async (pin: string) => {
    if (!/^[0-9]{6}$/.test(pin)) {
      setShippingQuote(null)
      return
    }
    setShippingLoading(true)
    try {
      const response = await apiFetch('/shipping/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin,
          items: cartItems.map((item) => ({
            slug: item.slug,
            quantity: item.qty,
            variantId: item.variantId,
          })),
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      setShippingQuote((await response.json()) as {
        serviceable: boolean
        feePaise: number
        reason: string
      })
      setError(null)
    } catch (cause) {
      setShippingQuote(null)
      setError(cause instanceof Error ? cause.message : 'Could not check shipping.')
    } finally {
      setShippingLoading(false)
    }
  }

  if (!placed && cartItems.length === 0) {
    return <Navigate to="/cart" replace />
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    if (!form.checkValidity()) {
      form.reportValidity()
      return
    }
    setBusy(true)
    setError(null)

    if (!customer && !checkoutSettings.allowGuestCheckout) {
      setError('Please log in to place your order.')
      setBusy(false)
      return
    }
    const customerPayload = {
      email: details.email.trim(),
      phone: details.phone.trim(),
      firstName: details.firstName.trim(),
      lastName: details.lastName.trim(),
      address: details.address.trim(),
      city: details.city.trim(),
      state: details.state.trim(),
      pin: details.pin.trim(),
      country: details.country.trim(),
    }
    const items = cartItems.map((item) => ({
      slug: item.slug,
      quantity: item.qty,
      variantId: item.variantId,
    }))

    try {
      const response = await apiFetch('/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paymentMethod: payment,
          couponCode: couponCode.trim() || undefined,
          customer: customerPayload,
          items,
        }),
      })
      if (!response.ok) throw new Error(await readError(response))
      const result = (await response.json()) as {
        order: {
          id: string
          amount_paise: number
          currency: string
          razorpay_order_id: string | null
        }
        keyId: string | null
      }

      if (payment === 'cod') {
        const snapshot = {
          orderId: result.order.id,
          total: result.order.amount_paise / 100,
          count: cartCount,
        }
        clearCart()
        setPlaced(snapshot)
        showToast('Order placed successfully')
        return
      }

      if (!result.keyId || !result.order.razorpay_order_id) {
        throw new Error('Razorpay is not configured. Please choose cash on delivery.')
      }

      await loadRazorpay()
      if (!window.Razorpay) throw new Error('Razorpay checkout could not be loaded.')

      const checkout = new window.Razorpay({
        key: result.keyId,
        amount: result.order.amount_paise,
        currency: result.order.currency,
        name: 'My Rare Store',
        description: `Order ${result.order.id}`,
        order_id: result.order.razorpay_order_id,
        prefill: {
          name: `${customerPayload.firstName} ${customerPayload.lastName}`,
          email: customerPayload.email,
          contact: customerPayload.phone,
        },
        theme: { color: '#c32128' },
        handler: async (paymentResponse) => {
          try {
            const verifyResponse = await apiFetch('/payments/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                orderId: result.order.id,
                ...paymentResponse,
              }),
            })
            if (!verifyResponse.ok) throw new Error(await readError(verifyResponse))
            const snapshot = {
              orderId: result.order.id,
              total: result.order.amount_paise / 100,
              count: cartCount,
            }
            clearCart()
            setPlaced(snapshot)
            showToast('Payment received successfully')
          } catch (cause) {
            setError(
              cause instanceof Error
                ? cause.message
                : 'Payment verification failed. Please contact support.',
            )
          } finally {
            setBusy(false)
          }
        },
        modal: {
          ondismiss: () => setBusy(false),
        },
      })
      checkout.on('payment.failed', (paymentFailure) => {
        setError(paymentFailure.error?.description ?? 'Payment failed. Please try again.')
        setBusy(false)
      })
      checkout.open()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create the order.')
      setBusy(false)
    }
  }

  return (
    <>
      <SiteHeader />

      <main className="wrap checkout-page">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/cart">Cart</Link>
          <span>/</span>
          <span>Checkout</span>
        </nav>

        {placed ? (
          <div className="checkout-success">
            <div className="eyebrow">Order confirmed</div>
            <h1>Thanks for shopping rare.</h1>
            <p>
              Your order <b>{placed.orderId}</b> for {placed.count} item
              {placed.count === 1 ? '' : 's'} ({formatInr(placed.total)}) is on its way into the
              universe.
            </p>
            <div className="checkout-success-actions">
              <Link to="/shop" className="btn-red">
                Keep browsing
              </Link>
              <Link to="/" className="cart-keep">
                Back to home
              </Link>
            </div>
          </div>
        ) : (
          <>
            <div className="checkout-head">
              <h1>Checkout</h1>
              <p>Almost there — where should we send the rare stuff?</p>
            </div>

            <div className="checkout-layout">
              <form className="checkout-form" onSubmit={onSubmit} noValidate>
                {!accountLoading && customer ? (
                  <div className="checkout-account-note" role="status">
                    <span>
                      {checkoutSettings.loggedInText}{' '}
                      <b>{customer.email}</b>
                    </span>
                    <Link to="/account">My account</Link>
                  </div>
                ) : null}
                {!accountLoading && !customer ? (
                  <div className="checkout-account-note">
                    <span>
                      {checkoutSettings.guestLoginText}{' '}
                      {!checkoutSettings.allowGuestCheckout
                        ? 'Please log in to continue checkout.'
                        : null}
                    </span>
                    <Link to="/login?next=/checkout">{checkoutSettings.loginLinkText}</Link>
                    {checkoutSettings.allowGuestCheckout ? (
                      <Link to="/register?next=/checkout">Create an account</Link>
                    ) : null}
                  </div>
                ) : null}

                <section className="checkout-block">
                  <h2>{checkoutSettings.contactTitle}</h2>
                  <div className="field-grid">
                    <label className="field full">
                      <span>Email</span>
                      <input
                        type="email"
                        name="email"
                        required
                        placeholder="you@email.com"
                        autoComplete="email"
                        value={details.email}
                        onChange={(event) => updateDetail('email', event.target.value)}
                      />
                    </label>
                    <label className="field full">
                      <span>Phone</span>
                      <input
                        type="tel"
                        name="phone"
                        required
                        placeholder="+91 98765 43210"
                        autoComplete="tel"
                        value={details.phone}
                        onChange={(event) => updateDetail('phone', event.target.value)}
                      />
                    </label>
                  </div>
                </section>

                <section className="checkout-block">
                  <h2>{checkoutSettings.shippingAddressTitle}</h2>
                  <div className="field-grid">
                    <label className="field">
                      <span>First name</span>
                      <input
                        type="text"
                        name="firstName"
                        required
                        autoComplete="given-name"
                        value={details.firstName}
                        onChange={(event) => updateDetail('firstName', event.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>Last name</span>
                      <input
                        type="text"
                        name="lastName"
                        required
                        autoComplete="family-name"
                        value={details.lastName}
                        onChange={(event) => updateDetail('lastName', event.target.value)}
                      />
                    </label>
                    <label className="field full">
                      <span>Address</span>
                      <input
                        type="text"
                        name="address"
                        required
                        autoComplete="street-address"
                        value={details.address}
                        onChange={(event) => updateDetail('address', event.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>City</span>
                      <input
                        type="text"
                        name="city"
                        required
                        autoComplete="address-level2"
                        value={details.city}
                        onChange={(event) => updateDetail('city', event.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>State</span>
                      <input
                        type="text"
                        name="state"
                        required
                        autoComplete="address-level1"
                        value={details.state}
                        onChange={(event) => updateDetail('state', event.target.value)}
                      />
                    </label>
                    <label className="field">
                      <span>PIN code</span>
                      <input
                        type="text"
                        name="pin"
                        required
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        placeholder="560001"
                        autoComplete="postal-code"
                        value={details.pin}
                        onChange={(event) => {
                          const pin = event.target.value
                          updateDetail('pin', pin)
                          if (/^[0-9]{6}$/.test(pin)) void quoteShipping(pin)
                          else setShippingQuote(null)
                        }}
                      />
                    </label>
                    <label className="field">
                      <span>Country</span>
                      <input
                        type="text"
                        name="country"
                        required
                        value={details.country}
                        onChange={(event) => updateDetail('country', event.target.value)}
                      />
                    </label>
                  </div>
                </section>

                <section className="checkout-block">
                  <h2>Payment</h2>
                  <p className="payment-security">
                    Razorpay securely handles UPI, cards, netbanking and wallets. Card details never
                    reach our server.
                  </p>
                  <div className="pay-options" role="radiogroup" aria-label="Payment method">
                    {(
                      [
                        {
                          id: 'razorpay',
                          label: 'Pay securely online',
                          hint: 'UPI, cards, netbanking and wallets',
                          enabled: paymentConfig.razorpayEnabled,
                        },
                        {
                          id: 'cod',
                          label: 'Cash on Delivery',
                          hint: 'Pay when your order arrives',
                          enabled: paymentConfig.codEnabled,
                        },
                      ] as const
                    ).filter((option) => option.enabled).map((option) => (
                      <label
                        key={option.id}
                        className={`pay-option${payment === option.id ? ' on' : ''}`}
                      >
                        <input
                          type="radio"
                          name="payment"
                          value={option.id}
                          checked={payment === option.id}
                          onChange={() => setPayment(option.id)}
                        />
                        <span>
                          <b>{option.label}</b>
                          <small>{option.hint}</small>
                        </span>
                      </label>
                    ))}
                  </div>
                  <label className="field full coupon-field">
                    <span>Coupon code <small>(optional)</small></span>
                    <input
                      type="text"
                      name="coupon"
                      value={couponCode}
                      maxLength={30}
                      placeholder="Enter coupon code"
                      onChange={(event) => setCouponCode(event.target.value.toUpperCase())}
                    />
                  </label>
                </section>

                {error && <div className="checkout-error" role="alert">{error}</div>}

                <button
                  type="submit"
                  className="btn-red order-cta"
                  disabled={busy || (!customer && !checkoutSettings.allowGuestCheckout)}
                >
                  {busy
                    ? 'Processing…'
                    : payment === 'razorpay'
                      ? `Pay securely — ${formatInr(total)}`
                      : `Place COD order — ${formatInr(total)}`}
                </button>
              </form>

              <aside className="order-summary sticky">
                <h2>Order summary</h2>
                <ul className="order-items">
                  {cartItems.map((item) => (
                    <li key={item.name}>
                      <img src={apiResourceUrl(item.image)} alt="" />
                      <div>
                        <b>{item.name}</b>
                        <span>
                          Qty {item.qty} · {formatInr(item.price * item.qty)}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
                <div className="order-row">
                  <span>Subtotal</span>
                  <b>{formatInr(cartTotal)}</b>
                </div>
                <div className="order-row">
                  <span>Shipping</span>
                  <b>
                    {shippingLoading
                      ? 'Checking…'
                      : shipping === 0
                        ? 'Free'
                        : formatInr(shipping)}
                  </b>
                </div>
                {shippingQuote && !shippingQuote.serviceable && (
                  <p className="order-note checkout-shipping-error">{shippingQuote.reason}</p>
                )}
                <div className="order-row order-total">
                  <span>Total</span>
                  <strong>{formatInr(total)}</strong>
                </div>
                <Link to="/cart" className="cart-keep">
                  ← Edit cart
                </Link>
              </aside>
            </div>
          </>
        )}
      </main>

      <SiteFooter />
      <div className={`toast${toast ? ' show' : ''}`}>{toast}</div>
    </>
  )
}
