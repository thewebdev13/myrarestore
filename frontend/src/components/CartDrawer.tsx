import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { apiResourceUrl } from '../api'
import { formatInr } from '../data/home'
import { useCart } from '../context/CartContext'
import { CartIcon } from './Icons'

export default function CartDrawer() {
  const {
    cartOpen,
    cartItems,
    cartCount,
    cartTotal,
    closeCart,
    updateQty,
    removeFromCart,
  } = useCart()

  useEffect(() => {
    if (!cartOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeCart()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [cartOpen, closeCart])

  return (
    <div className={`cart-drawer${cartOpen ? ' open' : ''}`} aria-hidden={!cartOpen}>
      <button
        type="button"
        className="cart-drawer-backdrop"
        aria-label="Close cart"
        onClick={closeCart}
      />
      <aside
        className="cart-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
      >
        <header className="cart-drawer-head">
          <div>
            <h2>Your cart</h2>
            <p>{cartCount === 0 ? 'No items yet' : `${cartCount} item${cartCount === 1 ? '' : 's'}`}</p>
          </div>
          <button type="button" className="cart-drawer-close" aria-label="Close cart" onClick={closeCart}>
            ×
          </button>
        </header>

        <div className="cart-drawer-body">
          {cartItems.length === 0 ? (
            <div className="cart-drawer-empty">
              <CartIcon />
              <h3>Your cart is empty</h3>
              <p>Find something rare and add it here.</p>
              <Link to="/shop" className="btn-red" onClick={closeCart}>
                Continue shopping
              </Link>
            </div>
          ) : (
            <ul className="cart-drawer-list">
              {cartItems.map((item) => (
                <li key={item.name} className="cart-drawer-item">
                  <img src={apiResourceUrl(item.image)} alt="" />
                  <div className="cart-drawer-info">
                    <h3>{item.name}</h3>
                    <b>{formatInr(item.price)}</b>
                    <div className="cart-drawer-qty">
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
                  <button
                    type="button"
                    className="cart-drawer-remove"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => removeFromCart(item.name, item.variantId)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {cartItems.length > 0 ? (
          <footer className="cart-drawer-foot">
            <div className="cart-drawer-total">
              <span>Subtotal</span>
              <strong>{formatInr(cartTotal)}</strong>
            </div>
            <p className="cart-drawer-note">Shipping & taxes calculated at checkout.</p>
            <Link to="/checkout" className="btn-red cart-drawer-checkout" onClick={closeCart}>
              Checkout
            </Link>
            <Link to="/cart" className="cart-drawer-continue" onClick={closeCart}>
              View cart
            </Link>
          </footer>
        ) : null}
      </aside>
    </div>
  )
}
