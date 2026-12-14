import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiResourceUrl } from '../api'
import { apiFetch } from '../api'
import { CartIcon } from '../components/Icons'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useCart } from '../context/CartContext'
import { formatInr } from '../data/home'
import { useProductCatalog } from '../context/ProductCatalogContext'
import '../styles/mockup.css'
import '../styles/checkout.css'

export default function CartPage() {
  const { cartItems, cartCount, cartTotal, toast, updateQty, removeFromCart } = useCart()
  const { products } = useProductCatalog()
  const [shippingConfig, setShippingConfig] = useState({
    enabled: true,
    flatFeePaise: 9900,
    freeThresholdPaise: 99900,
  })
  useEffect(() => {
    let active = true
    apiFetch('/shipping/config')
      .then(async (response) => {
        if (!response.ok) return
        const settings = (await response.json()) as typeof shippingConfig
        if (active) setShippingConfig(settings)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])
  const shipping =
    !shippingConfig.enabled || cartTotal === 0
      ? 0
      : cartTotal >= shippingConfig.freeThresholdPaise / 100
        ? 0
        : shippingConfig.flatFeePaise / 100
  const total = cartTotal + shipping

  return (
    <>
      <SiteHeader />

      <main className="wrap checkout-page">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/shop">Shop</Link>
          <span>/</span>
          <span>Cart</span>
        </nav>

        <div className="checkout-head">
          <h1>Your Cart</h1>
          <p>
            {cartCount === 0
              ? 'No items yet — find something rare.'
              : `${cartCount} item${cartCount === 1 ? '' : 's'} ready to go.`}
          </p>
        </div>

        {cartItems.length === 0 ? (
          <div className="checkout-empty">
            <CartIcon />
            <h2>Your cart is empty</h2>
            <p>Browse the collection and add something unexpected.</p>
            <Link to="/shop" className="btn-red">
              Continue shopping
            </Link>
          </div>
        ) : (
          <div className="checkout-layout">
            <section className="cart-lines" aria-label="Cart items">
              <ul>
                {cartItems.map((item) => {
                  const slug = products.find((product) => product.name === item.name)?.slug
                  return (
                    <li key={item.name} className="cart-line">
                      {slug ? (
                        <Link to={`/product/${slug}`} className="cart-line-img">
                          <img src={apiResourceUrl(item.image)} alt="" />
                        </Link>
                      ) : (
                        <div className="cart-line-img">
                          <img src={apiResourceUrl(item.image)} alt="" />
                        </div>
                      )}
                      <div className="cart-line-info">
                        <h2>
                          {slug ? (
                            <Link to={`/product/${slug}`}>{item.name}</Link>
                          ) : (
                            item.name
                          )}
                        </h2>
                        <b>{formatInr(item.price)}</b>
                        <div className="cart-line-qty">
                          <button
                            type="button"
                            aria-label={`Decrease ${item.name}`}
                            onClick={() => updateQty(item.name, item.qty - 1, item.variantId)}
                          >
                            −
                          </button>
                          <span>{item.qty}</span>
                          <button
                            type="button"
                            aria-label={`Increase ${item.name}`}
                            onClick={() => updateQty(item.name, item.qty + 1, item.variantId)}
                          >
                            +
                          </button>
                        </div>
                      </div>
                      <div className="cart-line-side">
                        <strong>{formatInr(item.price * item.qty)}</strong>
                        <button
                          type="button"
                          className="cart-line-remove"
                          onClick={() => removeFromCart(item.name, item.variantId)}
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  )
                })}
              </ul>
              <Link to="/shop" className="cart-keep">
                ← Keep shopping
              </Link>
            </section>

            <aside className="order-summary">
              <h2>Order summary</h2>
              <div className="order-row">
                <span>Subtotal</span>
                <b>{formatInr(cartTotal)}</b>
              </div>
              <div className="order-row">
                <span>Shipping</span>
                <b>{shipping === 0 ? 'Free' : formatInr(shipping)}</b>
              </div>
              {shipping === 0 && cartTotal > 0 ? (
                <p className="order-note">Free shipping unlocked on this order.</p>
              ) : (
                <p className="order-note">
                  Free shipping on orders above{' '}
                  {`₹${(shippingConfig.freeThresholdPaise / 100).toLocaleString('en-IN')}`}.
                </p>
              )}
              <div className="order-row order-total">
                <span>Total</span>
                <strong>{formatInr(total)}</strong>
              </div>
              <Link to="/checkout" className="btn-red order-cta">
                Proceed to checkout
              </Link>
            </aside>
          </div>
        )}
      </main>

      <SiteFooter />
      <div className={`toast${toast ? ' show' : ''}`}>{toast}</div>
    </>
  )
}
