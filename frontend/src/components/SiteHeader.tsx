import { type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { apiResourceUrl } from '../api'
import { useCart } from '../context/CartContext'
import { useAccount } from '../context/AccountContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { useWishlist } from '../context/WishlistContext'
import { CartIcon, HeartIcon, UserIcon } from './Icons'

const SOCIAL_LABELS: Record<string, string> = {
  instagram: 'IG',
  facebook: 'FB',
  pinterest: 'PI',
  youtube: 'YT',
  twitter: 'X',
  linkedin: 'IN',
}

export default function SiteHeader() {
  const navigate = useNavigate()
  const { cartCount, showToast, openCart } = useCart()
  const { wishlistCount, openWishlist, closeWishlist } = useWishlist()
  const { customer, loading } = useAccount()
  const { settings } = useSiteSettings()

  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const input = form.elements.namedItem('q') as HTMLInputElement
    const q = input.value.trim()
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop')
  }

  const navLinks = settings.headerNav.filter((link) => link.active !== false)
  const socialEntries = Object.entries(settings.social).filter(([, url]) => Boolean(url?.trim()))

  return (
    <>
      {(settings.announceLeft || settings.announceRight) && (
        <div className="announce">
          {settings.announceLeft ? <span>{settings.announceLeft}</span> : <span />}
          {settings.announceRight ? <span>{settings.announceRight}</span> : null}
        </div>
      )}

      <header className="top">
        <div className="wrap top-inner">
          <Link to="/" className="logo" aria-label={`${settings.siteName} home`}>
            <img src={apiResourceUrl(settings.logoUrl)} alt={settings.siteName} />
          </Link>
          <nav className="main">
            {navLinks.map((link) => (
              <Link key={`${link.label}-${link.href}`} to={link.href}>
                {link.label}
              </Link>
            ))}
          </nav>
          <form className="search" onSubmit={onSearch}>
            <input
              type="search"
              name="q"
              placeholder={settings.searchPlaceholder || 'Find something rare'}
              aria-label="Search products"
            />
            <button type="submit" aria-label="Search">
              <svg viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
            </button>
          </form>
          {settings.showSurpriseCta ? (
            <button
              className="btn-surprise"
              type="button"
              onClick={() => showToast('Surprise! A mystery item is on its way')}
            >
              {settings.surpriseCtaLabel || '+ Surprise Me'}
            </button>
          ) : null}

          {settings.showSocialInHeader && socialEntries.length > 0 ? (
            <div className="header-social" aria-label="Social media">
              {socialEntries.map(([key, url]) => (
                <a key={key} href={url} target="_blank" rel="noreferrer" aria-label={key}>
                  {SOCIAL_LABELS[key] || key.slice(0, 2).toUpperCase()}
                </a>
              ))}
            </div>
          ) : null}

          <div className="header-actions" aria-label="Account and cart">
            {!loading &&
              (customer ? (
                <Link to="/account" className="icon-btn account-icon-btn" aria-label="My Account">
                  <span className="account-avatar">{customer.firstName.slice(0, 1).toUpperCase()}</span>
                </Link>
              ) : (
                <Link to="/login" className="icon-btn" aria-label="Account">
                  <UserIcon />
                </Link>
              ))}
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
        </div>
      </header>
    </>
  )
}
