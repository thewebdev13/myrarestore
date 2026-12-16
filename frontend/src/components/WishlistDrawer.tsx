import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { apiResourceUrl } from '../api'
import { formatInr } from '../data/home'
import { useWishlist } from '../context/WishlistContext'
import { CartIcon, HeartIcon } from './Icons'

export default function WishlistDrawer() {
  const {
    wishlistOpen,
    wishlistItems,
    wishlistCount,
    closeWishlist,
    removeFromWishlist,
    moveToCart,
  } = useWishlist()

  useEffect(() => {
    if (!wishlistOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeWishlist()
    }
    document.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [wishlistOpen, closeWishlist])

  return (
    <div className={`cart-drawer wish-drawer${wishlistOpen ? ' open' : ''}`} aria-hidden={!wishlistOpen}>
      <button
        type="button"
        className="cart-drawer-backdrop"
        aria-label="Close wishlist"
        onClick={closeWishlist}
      />
      <aside
        className="cart-drawer-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Wishlist"
      >
        <header className="cart-drawer-head">
          <div>
            <h2>Wishlist</h2>
            <p>
              {wishlistCount === 0
                ? 'No saved items yet'
                : `${wishlistCount} saved item${wishlistCount === 1 ? '' : 's'}`}
            </p>
          </div>
          <button
            type="button"
            className="cart-drawer-close"
            aria-label="Close wishlist"
            onClick={closeWishlist}
          >
            ×
          </button>
        </header>

        <div className="cart-drawer-body">
          {wishlistItems.length === 0 ? (
            <div className="cart-drawer-empty">
              <HeartIcon />
              <h3>Your wishlist is empty</h3>
              <p>Tap the heart on products you love.</p>
              <button type="button" className="btn-red" onClick={closeWishlist}>
                Keep browsing
              </button>
            </div>
          ) : (
            <ul className="cart-drawer-list">
              {wishlistItems.map((item) => (
                <li key={item.slug || item.name} className="cart-drawer-item wish-item">
                  <Link to={`/product/${item.slug}`} onClick={closeWishlist}>
                    <img src={apiResourceUrl(item.image)} alt="" />
                  </Link>
                  <div className="cart-drawer-info">
                    <h3>
                      <Link to={`/product/${item.slug}`} onClick={closeWishlist}>
                        {item.name}
                      </Link>
                    </h3>
                    <div className="wish-price">
                      <b>{formatInr(item.price)}</b>
                      {item.mrp > item.price ? <s>{formatInr(item.mrp)}</s> : null}
                    </div>
                    <button
                      type="button"
                      className="wish-move"
                      onClick={() => moveToCart(item.name)}
                    >
                      <CartIcon /> Add to cart
                    </button>
                  </div>
                  <button
                    type="button"
                    className="cart-drawer-remove"
                    aria-label={`Remove ${item.name}`}
                    onClick={() => removeFromWishlist(item.name)}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {wishlistItems.length > 0 ? (
          <footer className="cart-drawer-foot">
            <Link to="/wishlist" className="btn-red cart-drawer-checkout" onClick={closeWishlist}>
              View wishlist
            </Link>
          </footer>
        ) : null}
      </aside>
    </div>
  )
}
