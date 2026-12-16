import { Link } from 'react-router-dom'
import { apiResourceUrl } from '../api'
import { CartIcon, HeartIcon } from '../components/Icons'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useCart } from '../context/CartContext'
import { useWishlist } from '../context/WishlistContext'
import { formatInr } from '../data/home'
import '../styles/mockup.css'
import '../styles/checkout.css'

export default function WishlistPage() {
  const { toast } = useCart()
  const {
    wishlistItems,
    wishlistCount,
    removeFromWishlist,
    moveToCart,
  } = useWishlist()

  return (
    <>
      <SiteHeader />

      <main className="wrap checkout-page">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/shop">Shop</Link>
          <span>/</span>
          <span>Wishlist</span>
        </nav>

        <div className="checkout-head">
          <h1>Your Wishlist</h1>
          <p>
            {wishlistCount === 0
              ? 'No saved items yet — tap the heart on products you love.'
              : `${wishlistCount} saved item${wishlistCount === 1 ? '' : 's'}.`}
          </p>
        </div>

        {wishlistItems.length === 0 ? (
          <div className="checkout-empty">
            <HeartIcon />
            <h2>Your wishlist is empty</h2>
            <p>Browse the collection and save something rare for later.</p>
            <Link to="/shop" className="btn-red">
              Continue shopping
            </Link>
          </div>
        ) : (
          <div className="checkout-layout wishlist-layout">
            <section className="cart-lines" aria-label="Wishlist items">
              <ul>
                {wishlistItems.map((item) => (
                  <li key={item.slug || item.name} className="cart-line">
                    <Link to={`/product/${item.slug}`} className="cart-line-img">
                      <img src={apiResourceUrl(item.image)} alt="" />
                    </Link>
                    <div className="cart-line-info">
                      <h2>
                        <Link to={`/product/${item.slug}`}>{item.name}</Link>
                      </h2>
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
                    <div className="cart-line-side">
                      <button
                        type="button"
                        className="cart-line-remove"
                        onClick={() => removeFromWishlist(item.name)}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
              <Link to="/shop" className="cart-keep">
                ← Keep shopping
              </Link>
            </section>

            <aside className="order-summary">
              <h2>Saved for later</h2>
              <p className="order-note">
                Your wishlist is saved in this browser, so items stay after you refresh.
              </p>
              <div className="order-row">
                <span>Items</span>
                <b>{wishlistCount}</b>
              </div>
              <Link to="/shop" className="btn-red checkout-cta">
                Find more rares
              </Link>
            </aside>
          </div>
        )}
      </main>

      <SiteFooter />
      {toast ? <div className="toast show">{toast}</div> : null}
    </>
  )
}
