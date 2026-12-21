import { type FormEvent, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { apiResourceUrl } from '../api'
import { useCart } from '../context/CartContext'
import { useAccount } from '../context/AccountContext'
import { useProductCatalog } from '../context/ProductCatalogContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { useWishlist } from '../context/WishlistContext'
import { formatInr } from '../data/home'
import { CartIcon, HeartIcon, UserIcon } from './Icons'

const SOCIAL_LABELS: Record<string, string> = {
  instagram: 'IG',
  facebook: 'FB',
  pinterest: 'PI',
  youtube: 'YT',
  twitter: 'X',
  linkedin: 'IN',
}

type HeaderSearchProps = {
  className: string
  id: string
  placeholder: string
  autoFocus?: boolean
  onNavigate: () => void
}

function HeaderSearch({ className, id, placeholder, autoFocus, onNavigate }: HeaderSearchProps) {
  const navigate = useNavigate()
  const { products } = useProductCatalog()
  const [value, setValue] = useState('')
  const [open, setOpen] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  const term = value.trim().toLowerCase()
  const matches = useMemo(() => {
    if (!term) return []
    return products
      .filter(
        (product) =>
          product.name.toLowerCase().includes(term) ||
          product.categoryLabel.toLowerCase().includes(term) ||
          (product.tags || []).some((tag) => tag.toLowerCase().includes(term)),
      )
      .slice(0, 6)
  }, [products, term])

  const showResults = open && term.length > 0

  useEffect(() => {
    if (!showResults) return
    const onPointerDown = (event: MouseEvent) => {
      if (!formRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    return () => document.removeEventListener('mousedown', onPointerDown)
  }, [showResults])

  const close = () => {
    setOpen(false)
    onNavigate()
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const q = value.trim()
    close()
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop')
  }

  const openProduct = (slug: string) => {
    setValue('')
    close()
    navigate(`/product/${slug}`)
  }

  return (
    <form
      ref={formRef}
      id={id}
      className={className}
      role="search"
      onSubmit={onSubmit}
    >
      <input
        type="search"
        name="q"
        value={value}
        placeholder={placeholder}
        aria-label="Search products"
        autoComplete="off"
        autoFocus={autoFocus}
        aria-expanded={showResults}
        aria-controls={`${id}-results`}
        onChange={(event) => {
          setValue(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') setOpen(false)
        }}
      />
      <button type="submit" aria-label="Search">
        <svg viewBox="0 0 24 24">
          <circle cx="11" cy="11" r="7" />
          <path d="M20 20l-4-4" />
        </svg>
      </button>

      {showResults ? (
        <div className="search-results" id={`${id}-results`}>
          {matches.length > 0 ? (
            <>
              <ul>
                {matches.map((product) => (
                  <li key={product.slug}>
                    <button type="button" onClick={() => openProduct(product.slug)}>
                      <img src={apiResourceUrl(product.image)} alt="" />
                      <span>
                        <b>{product.name}</b>
                        <small>{product.categoryLabel}</small>
                      </span>
                      <em>{formatInr(product.price)}</em>
                    </button>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                className="search-results-all"
                onClick={() => {
                  close()
                  navigate(`/shop?q=${encodeURIComponent(value.trim())}`)
                }}
              >
                See all results for “{value.trim()}”
              </button>
            </>
          ) : (
            <p className="search-results-empty">No products match “{value.trim()}”.</p>
          )}
        </div>
      ) : null}
    </form>
  )
}

export default function SiteHeader() {
  const location = useLocation()
  const { cartCount, showToast, openCart } = useCart()
  const { wishlistCount, closeWishlist } = useWishlist()
  const { customer, loading } = useAccount()
  const { settings } = useSiteSettings()
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const closeOverlays = () => {
    setMenuOpen(false)
    setSearchOpen(false)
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
          <HeaderSearch
            className="search desktop-search"
            id="header-search"
            placeholder={settings.searchPlaceholder || 'Find something rare'}
            onNavigate={closeOverlays}
          />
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
                  <span className="account-avatar">{(customer.firstName || customer.email).slice(0, 1).toUpperCase()}</span>
                </Link>
              ) : (
                <Link to="/login" className="icon-btn" aria-label="Account">
                  <UserIcon />
                </Link>
              ))}
            <Link
              to="/wishlist"
              className="icon-btn"
              aria-label="Wishlist"
              onClick={() => {
                setMenuOpen(false)
                setSearchOpen(false)
                closeWishlist()
              }}
            >
              <HeartIcon />
              {wishlistCount > 0 ? <span className="badge">{wishlistCount}</span> : null}
            </Link>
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
              {cartCount > 0 ? <span className="badge">{cartCount}</span> : null}
            </button>
          </div>
        </div>

        {searchOpen ? (
          <HeaderSearch
            className="search search-panel"
            id="mobile-search"
            placeholder={settings.searchPlaceholder || 'Find something rare'}
            autoFocus
            onNavigate={closeOverlays}
          />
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
