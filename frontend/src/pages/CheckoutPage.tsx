import { type FormEvent, useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useCart } from '../context/CartContext'
import { formatInr } from '../data/home'
import '../styles/mockup.css'
import '../styles/checkout.css'

type Payment = 'cod' | 'upi' | 'card'

export default function CheckoutPage() {
  const { cartItems, cartCount, cartTotal, toast, clearCart, showToast } = useCart()
  const [payment, setPayment] = useState<Payment>('cod')
  const [placed, setPlaced] = useState<{ orderId: string; total: number; count: number } | null>(
    null,
  )

  const shipping = cartTotal >= 999 || cartTotal === 0 ? 0 : 99
  const total = cartTotal + shipping

  if (!placed && cartItems.length === 0) {
    return <Navigate to="/cart" replace />
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    if (!form.checkValidity()) {
      form.reportValidity()
      return
    }
    const id = `MRS-${Date.now().toString().slice(-8)}`
    const snapshot = { orderId: id, total, count: cartCount }
    clearCart()
    setPlaced(snapshot)
    showToast('Order placed successfully')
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
                <section className="checkout-block">
                  <h2>Contact</h2>
                  <div className="field-grid">
                    <label className="field full">
                      <span>Email</span>
                      <input type="email" name="email" required placeholder="you@email.com" />
                    </label>
                    <label className="field full">
                      <span>Phone</span>
                      <input type="tel" name="phone" required placeholder="+91 98765 43210" />
                    </label>
                  </div>
                </section>

                <section className="checkout-block">
                  <h2>Shipping address</h2>
                  <div className="field-grid">
                    <label className="field">
                      <span>First name</span>
                      <input type="text" name="firstName" required autoComplete="given-name" />
                    </label>
                    <label className="field">
                      <span>Last name</span>
                      <input type="text" name="lastName" required autoComplete="family-name" />
                    </label>
                    <label className="field full">
                      <span>Address</span>
                      <input type="text" name="address" required autoComplete="street-address" />
                    </label>
                    <label className="field">
                      <span>City</span>
                      <input type="text" name="city" required autoComplete="address-level2" />
                    </label>
                    <label className="field">
                      <span>State</span>
                      <input type="text" name="state" required autoComplete="address-level1" />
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
                      />
                    </label>
                    <label className="field">
                      <span>Country</span>
                      <input type="text" name="country" defaultValue="India" required />
                    </label>
                  </div>
                </section>

                <section className="checkout-block">
                  <h2>Payment</h2>
                  <div className="pay-options" role="radiogroup" aria-label="Payment method">
                    {(
                      [
                        { id: 'cod', label: 'Cash on Delivery', hint: 'Pay when it arrives' },
                        { id: 'upi', label: 'UPI', hint: 'GPay, PhonePe, Paytm' },
                        { id: 'card', label: 'Card', hint: 'Visa, Mastercard, RuPay' },
                      ] as const
                    ).map((option) => (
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
                  {payment === 'upi' ? (
                    <label className="field full pay-extra">
                      <span>UPI ID</span>
                      <input type="text" name="upi" placeholder="name@upi" required />
                    </label>
                  ) : null}
                  {payment === 'card' ? (
                    <div className="field-grid pay-extra">
                      <label className="field full">
                        <span>Card number</span>
                        <input
                          type="text"
                          name="card"
                          inputMode="numeric"
                          placeholder="XXXX XXXX XXXX XXXX"
                          required
                        />
                      </label>
                      <label className="field">
                        <span>Expiry</span>
                        <input type="text" name="expiry" placeholder="MM/YY" required />
                      </label>
                      <label className="field">
                        <span>CVV</span>
                        <input type="password" name="cvv" inputMode="numeric" maxLength={4} required />
                      </label>
                    </div>
                  ) : null}
                </section>

                <button type="submit" className="btn-red order-cta">
                  Place order — {formatInr(total)}
                </button>
              </form>

              <aside className="order-summary sticky">
                <h2>Order summary</h2>
                <ul className="order-items">
                  {cartItems.map((item) => (
                    <li key={item.name}>
                      <img src={item.image} alt="" />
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
                  <b>{shipping === 0 ? 'Free' : formatInr(shipping)}</b>
                </div>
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
