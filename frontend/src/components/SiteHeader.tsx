import { type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { navLinks } from '../data/home'
import { useCart } from '../context/CartContext'
import { useAccount } from '../context/AccountContext'
import { useWishlist } from '../context/WishlistContext'
import { CartIcon, HeartIcon } from './Icons'

export default function SiteHeader() {
  const navigate = useNavigate()
  const { cartCount, showToast, openCart } = useCart()
  const { wishlistCount, openWishlist, closeWishlist } = useWishlist()
  const { customer, loading } = useAccount()

  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const input = form.elements.namedItem('q') as HTMLInputElement
    const q = input.value.trim()
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop')
  }

  return (
    <>
      <div className="announce">
        <span>Not your average store</span>
        <span>Curious things live here</span>
      </div>

      <header className="top">
        <div className="wrap top-inner">
          <Link to="/" className="logo" aria-label="My Rare Store home">
            {/* <span className="line">MY</span>
            <span className="line">
              RARE<small>STORE</small>
            </span> */}
            <img src="/logo.jpg" alt="My Rare Store" />
          </Link>
          <nav className="main">
            {navLinks.map((link) => (
              <Link key={link.label} to={link.href}>
                {link.label}
              </Link>
            ))}
          </nav>
          <form className="search" onSubmit={onSearch}>
            <input
              type="search"
              name="q"
              placeholder="Find something rare"
              aria-label="Search products"
            />
            <button type="submit" aria-label="Search">
              <svg viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
            </button>
          </form>
          <button
            className="btn-surprise"
            type="button"
            onClick={() => showToast('Surprise! A mystery item is on its way')}
          >
            + Surprise Me
          </button>
          {!loading && (
            customer ? (
              <Link to="/account" className="account-menu-button">
                <span>{customer.firstName.slice(0, 1).toUpperCase()}</span>
                My Account
              </Link>
            ) : (
              <div className="account-guest-actions">
                <Link to="/login">Login</Link>
                <Link to="/register">Register</Link>
              </div>
            )
          )}
          <button className="icon-btn" type="button" aria-label="Wishlist" onClick={openWishlist}>
            <HeartIcon />
            {wishlistCount > 0 ? <span className="badge">{wishlistCount}</span> : null}
          </button>
          <button
            className="icon-btn"
            type="button"
            aria-label="Cart"
            onClick={() => {
              closeWishlist()
              openCart()
            }}
          >
            <CartIcon />
            <span className="badge">{cartCount}</span>
          </button>
        </div>
      </header>
    </>
  )
}
