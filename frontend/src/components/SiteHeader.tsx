import { type FormEvent, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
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
  const location = useLocation()
  const { cartCount, showToast, openCart } = useCart()
  const { wishlistCount, openWishlist, closeWishlist } = useWishlist()
  const { customer, loading } = useAccount()
  const { settings } = useSiteSettings()
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)

  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const input = form.elements.namedItem('q') as HTMLInputElement
    const q = input.value.trim()
    setMenuOpen(false)
    setSearchOpen(false)
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop')
  }

  useEffect(() => {
    setMenuOpen(false)
    setSearchOpen(false)
  }, [location.pathname, location.search, location.hash])

  useEffect(() => {
    const desktopNav = window.matchMedia('(min-width: 1081px)')
    const desktopSearch = window.matchMedia('(min-width: 721px)')
    const onChange = () => {
      if (desktopNav.matches) setMenuOpen(false)
      if (desktopSearch.matches) setSearchOpen(false)
    }
    desktopNav.addEventListener('change', onChange)
    desktopSearch.addEventListener('change', onChange)
    return () => {
      desktopNav.removeEventListener('change', onChange)
      desktopSearch.removeEventListener('change', onChange)
    }
  }, [])

  useEffect(() => {
    document.body.classList.toggle('nav-lock', menuOpen)
    return () => document.body.classList.remove('nav-lock')
  }, [menuOpen])

  useEffect(() => {
    if (!menuOpen && !searchOpen) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false)
        setSearchOpen(false)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen, searchOpen])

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

      <header className={`top${menuOpen ? ' menu-open' : ''}`}>
        <div className="wrap top-inner">
          <button
            className="menu-toggle"
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => {
              setSearchOpen(false)
              setMenuOpen((open) => !open)
            }}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {menuOpen ? (
                <path d="M6 6l12 12M18 6L6 18" />
              ) : (
                <path d="M4 7h16M4 12h16M4 17h16" />
              )}
            </svg>
          </button>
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
          <form className="search desktop-search" onSubmit={onSearch}>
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
            <button
              className={`icon-btn search-toggle${searchOpen ? ' on' : ''}`}
              type="button"
              aria-label={searchOpen ? 'Close search' : 'Search'}
              aria-expanded={searchOpen}
              aria-controls="mobile-search"
              onClick={() => {
                setMenuOpen(false)
                setSearchOpen((open) => !open)
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
            </button>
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
            <button
              className="icon-btn"
              type="button"
              aria-label="Wishlist"
              onClick={() => {
                setMenuOpen(false)
                setSearchOpen(false)
                openWishlist()
              }}
            >
              <HeartIcon />
              {wishlistCount > 0 ? <span className="badge">{wishlistCount}</span> : null}
            </button>
            <button
              className="icon-btn"
              type="button"
              aria-label="Cart"
              onClick={() => {
                setMenuOpen(false)
                setSearchOpen(false)
                closeWishlist()
                openCart()
              }}
            >
              <CartIcon />
              <span className="badge">{cartCount}</span>
            </button>
          </div>
        </div>

        {searchOpen ? (
          <form id="mobile-search" className="search search-panel" onSubmit={onSearch}>
            <input
              type="search"
              name="q"
              placeholder={settings.searchPlaceholder || 'Find something rare'}
              aria-label="Search products"
              autoFocus
            />
            <button type="submit" aria-label="Search">
              <svg viewBox="0 0 24 24">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-4-4" />
              </svg>
            </button>
          </form>
        ) : null}

        {menuOpen ? (
          <>
            <button className="nav-backdrop" type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} />
            <nav id="mobile-nav" className="mobile-nav" aria-label="Mobile">
              {navLinks.map((link) => (
                <Link key={`mobile-${link.label}-${link.href}`} to={link.href} onClick={() => setMenuOpen(false)}>
                  {link.label}
                </Link>
              ))}
              {settings.showSurpriseCta ? (
                <button
                  className="btn-surprise"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    showToast('Surprise! A mystery item is on its way')
                  }}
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
            </nav>
          </>
        ) : null}
      </header>
    </>
  )
}
