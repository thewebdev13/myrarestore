import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api'
import MediaPicker from '../components/MediaPicker'
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  ArrowUpRightIcon,
  CheckIcon,
  ExternalLinkIcon,
  IndianRupeeIcon,
  LogOutIcon,
  MenuIcon,
  PencilIcon,
  PlusIcon,
  UserIcon,
} from '../components/Icons'
import { useHomeContent, type HeroSlide, type HomeContent } from '../context/HomeContentContext'
import { useProductCatalog } from '../context/ProductCatalogContext'
import AdminProductsPage from './AdminProductsPage'
import AdminOrdersPage from './AdminOrdersPage'
import AdminCommercePage from './AdminCommercePage'
import AdminSettingsPage from './AdminSettingsPage'
import AdminSiteSettingsPage from './AdminSiteSettingsPage'
import AdminUsersPage from './AdminUsersPage'
import AdminEmailTemplatesPage from './AdminEmailTemplatesPage'
import AdminTaxonomyPage from './AdminTaxonomyPage'
import AdminPagesPage from './AdminPagesPage'
import '../styles/admin.css'
import '../styles/admin-manage.css'

type AdminUser = {
  id: string
  email: string
  role: 'admin' | 'manager'
}

type Section =
  | 'overview'
  | 'profile'
  | 'home'
  | 'home-banners'
  | 'products-list'
  | 'products-new'
  | 'products-categories'
  | 'products-tags'
  | 'orders-list'
  | 'orders-customers'
  | 'orders-payments'
  | 'orders-reports'
  | 'settings-checkout'
  | 'marketing-coupons'
  | 'marketing-templates'
  | 'pages-list'
  | 'users'
  | 'users-new'
  | 'settings-payment'
  | 'settings-shipping'
  | 'settings-email'
  | 'settings-branding'
  | 'settings-header'
  | 'settings-footer'
  | 'settings-social'
  | 'settings-shop-filters'
  | 'settings-seo'

type AdminStats = {
  totalOrders: number
  completedOrders: number
  revenuePaise: number
  discountsPaise: number
  customers: number
  products: number
  activeCoupons: number
}

type DashboardProps = {
  user: AdminUser
  onLogout: () => Promise<void>
}

type NavChild = { id: Section; label: string }
type NavIconName =
  | 'overview'
  | 'content'
  | 'products'
  | 'orders'
  | 'marketing'
  | 'users'
  | 'settings'

type NavItem =
  | { id: Section; label: string; icon: NavIconName; adminOnly?: boolean; group?: string }
  | {
      id: string
      label: string
      icon: NavIconName
      adminOnly?: boolean
      group?: string
      children: NavChild[]
    }

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Dashboard', icon: 'overview', group: 'MAIN' },
  {
    id: 'content',
    label: 'Content',
    icon: 'content',
    group: 'CONTENT',
    children: [
      { id: 'home', label: 'Homepage sections' },
      { id: 'home-banners', label: 'Banner carousel' },
      { id: 'pages-list', label: 'Website pages' },
    ],
  },
  {
    id: 'products',
    label: 'Products',
    icon: 'products',
    group: 'CATALOG',
    children: [
      { id: 'products-list', label: 'All Products' },
      { id: 'products-new', label: 'Add New Product' },
      { id: 'products-categories', label: 'Categories' },
      { id: 'products-tags', label: 'Tags' },
    ],
  },
  {
    id: 'orders',
    label: 'Orders',
    icon: 'orders',
    group: 'SALES',
    children: [
      { id: 'orders-list', label: 'All Orders' },
      { id: 'orders-customers', label: 'Customers' },
      { id: 'orders-payments', label: 'Payments' },
      { id: 'orders-reports', label: 'Reports' },
    ],
  },
  {
    id: 'marketing',
    label: 'Marketing',
    icon: 'marketing',
    group: 'SALES',
    children: [
      { id: 'marketing-coupons', label: 'Coupons' },
      { id: 'marketing-templates', label: 'Email Templates' },
    ],
  },
  {
    id: 'users-group',
    label: 'Users',
    icon: 'users',
    adminOnly: true,
    group: 'ADMIN',
    children: [
      { id: 'users', label: 'All Users' },
      { id: 'users-new', label: 'Add New User' },
    ],
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: 'settings',
    adminOnly: true,
    group: 'ADMIN',
    children: [
      { id: 'settings-branding', label: 'Branding & Contact' },
      { id: 'settings-header', label: 'Header' },
      { id: 'settings-footer', label: 'Footer' },
      { id: 'settings-social', label: 'Social Media' },
      { id: 'settings-shop-filters', label: 'Shop Filters' },
      { id: 'settings-checkout', label: 'Checkout' },
      { id: 'settings-seo', label: 'SEO' },
      { id: 'settings-payment', label: 'Payments' },
      { id: 'settings-shipping', label: 'Shipping' },
      { id: 'settings-email', label: 'Email' },
    ],
  },
]

function NavIcon({ name }: { name: NavIconName }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  }
  switch (name) {
    case 'overview':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="9" rx="1.5" />
          <rect x="14" y="3" width="7" height="5" rx="1.5" />
          <rect x="14" y="12" width="7" height="9" rx="1.5" />
          <rect x="3" y="16" width="7" height="5" rx="1.5" />
        </svg>
      )
    case 'content':
      return (
        <svg {...common}>
          <path d="M4 5h16v14H4z" />
          <path d="M8 9h8M8 13h5" />
        </svg>
      )
    case 'products':
      return (
        <svg {...common}>
          <path d="M4 8l8-4 8 4v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" />
          <path d="M12 12v7M4 8l8 4 8-4" />
        </svg>
      )
    case 'orders':
      return (
        <svg {...common}>
          <path d="M7 7h13l-1.5 9H8.5L7 7z" />
          <path d="M7 7l-1-3H3" />
          <circle cx="10" cy="20" r="1" />
          <circle cx="17" cy="20" r="1" />
        </svg>
      )
    case 'marketing':
      return (
        <svg {...common}>
          <path d="M4 12h3l3-7 4 14 3-7h3" />
        </svg>
      )
    case 'users':
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
          <circle cx="17" cy="9" r="2.5" />
          <path d="M16 19a4.5 4.5 0 0 1 4.5-4" />
        </svg>
      )
    case 'settings':
      return (
        <svg {...common}>
          <path d="M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z" />
          <path d="M19.4 13a7.8 7.8 0 0 0 .1-1 7.8 7.8 0 0 0-.1-1l2-1.55-1.9-3.3-2.35.95a7.3 7.3 0 0 0-1.75-1L15 2.5h-6l-.4 2.6a7.3 7.3 0 0 0-1.75 1L4.5 5.15 2.6 8.45 4.6 10a7.8 7.8 0 0 0-.1 1 7.8 7.8 0 0 0 .1 1l-2 1.55 1.9 3.3 2.35-.95a7.3 7.3 0 0 0 1.75 1l.4 2.6h6l.4-2.6a7.3 7.3 0 0 0 1.75-1l2.35.95 1.9-3.3z" />
        </svg>
      )
    default:
      return null
  }
}

const TITLES: Record<Section, string> = {
  overview: 'Dashboard',
  profile: 'My Profile',
  home: 'Homepage sections',
  'home-banners': 'Banner carousel',
  'products-list': 'All Products',
  'products-new': 'Add New Product',
  'products-categories': 'Categories',
  'products-tags': 'Tags',
  'orders-list': 'Orders',
  'marketing-coupons': 'Coupons',
  'marketing-templates': 'Email Templates',
  'pages-list': 'Website pages',
  users: 'Users',
  'users-new': 'Add New User',
  'settings-payment': 'Payment Settings',
  'settings-shipping': 'Shipping Settings',
  'settings-email': 'Email Settings',
  'settings-branding': 'Branding & Contact',
  'settings-header': 'Header Settings',
  'settings-footer': 'Footer Settings',
  'settings-social': 'Social Media',
  'settings-shop-filters': 'Shop Filter Settings',
  'settings-checkout': 'Checkout Settings',
  'orders-customers': 'Customers',
  'orders-payments': 'Payments',
  'orders-reports': 'Reports',
  'settings-seo': 'SEO Settings',
}

const SUBTITLES: Record<Section, string> = {
  overview: 'Your store performance and shortcuts',
  profile: 'Your admin account details',
  home: 'Edit homepage messaging and featured sections',
  'home-banners': 'Manage carousel slides shown on the storefront',
  'products-list': 'Browse, search, and edit your catalog',
  'products-new': 'Create or update a product listing',
  'products-categories': 'Organize products with categories',
  'products-tags': 'Label products for discovery and filters',
  'orders-list': 'Track and fulfill customer orders',
  'marketing-coupons': 'Create discount codes and promotions',
  'marketing-templates': 'Edit transactional and marketing email copy',
  'pages-list': 'Manage static website pages and content',
  users: 'Create accounts and assign dashboard roles',
  'users-new': 'Invite a new admin or manager',
  'settings-payment': 'Configure payment gateways for checkout',
  'settings-shipping': 'Set shipping methods and delivery rules',
  'settings-email': 'Configure SMTP and outbound email defaults',
  'settings-branding': 'Manage logo, favicon, site name, and contact details',
  'settings-header': 'Edit announcement bar, navigation, and header actions',
  'settings-footer': 'Manage footer menus, tagline, and copyright text',
  'settings-social': 'Set social profile URLs for header and footer',
  'settings-shop-filters': 'Enable or disable shop filters for categories, collections, and price',
  'settings-checkout': 'Guest checkout, login text, and shipping address headings',
  'orders-customers': 'Customers from checkout, including contact and shipping details',
  'orders-payments': 'Payment records for customer orders',
  'orders-reports': 'Sales, payments, and product reports',
  'settings-seo': 'Control sitewide SEO and sitemap settings',
}

function readError(response: Response) {
  return response
    .json()
    .catch(() => null)
    .then((result: { error?: string } | null) =>
      result?.error ?? `Request failed (${response.status}).`,
    )
}

function ContentField({
  label,
  value,
  onChange,
  textarea = false,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  textarea?: boolean
}) {
  return (
    <label>
      {label}
      {textarea ? (
        <textarea rows={3} value={value} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <input value={value} onChange={(event) => onChange(event.target.value)} />
      )}
    </label>
  )
}

function isSectionActive(item: NavItem, section: Section) {
  if ('children' in item) return item.children.some((child) => child.id === section)
  return item.id === section
}

export default function AdminDashboardPage({ user, onLogout }: DashboardProps) {
  const { content, refreshContent } = useHomeContent()
  const { products } = useProductCatalog()
  const [section, setSection] = useState<Section>('overview')
  const [editingProductSlug, setEditingProductSlug] = useState<string | null>(null)
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({})
  const [draft, setDraft] = useState<HomeContent>(content)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [stats, setStats] = useState<AdminStats | null>(null)
  const [userMenuOpen, setUserMenuOpen] = useState(false)
  const userMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setDraft(content)
  }, [content])

  useEffect(() => {
    let active = true
    apiFetch('/admin/stats')
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response))
        if (active) setStats((await response.json()) as AdminStats)
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load statistics.')
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!userMenuOpen) return
    const handlePointerDown = (event: PointerEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setUserMenuOpen(false)
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUserMenuOpen(false)
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [userMenuOpen])

  const updateSection = <K extends keyof HomeContent>(
    key: K,
    field: keyof HomeContent[K],
    value: string,
  ) => {
    setDraft((current) => ({
      ...current,
      [key]: { ...current[key], [field]: value },
    }))
  }

  const saveContent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)

    try {
      const response = await apiFetch('/admin/content/home', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(draft),
      })
      if (!response.ok) throw new Error(await readError(response))
      await refreshContent()
      setNotice('Homepage changes published.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save homepage content.')
    } finally {
      setSaving(false)
    }
  }

  const selectSection = (next: Section) => {
    setSection(next)
    const parent = NAV_ITEMS.find(
      (item) => 'children' in item && item.children.some((child) => child.id === next),
    )
    setOpenGroups(parent ? { [parent.id]: true } : {})
    if (next !== 'products-new' && !next.startsWith('products')) {
      setEditingProductSlug(null)
    }
    if (next === 'products-new') setEditingProductSlug(null)
    setMobileNavOpen(false)
  }

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || user.role === 'admin')

  const openProductEditor = (slug: string) => {
    setEditingProductSlug(slug)
    setSection('products-new')
    setOpenGroups({ products: true })
    setMobileNavOpen(false)
  }

  const pageTitle =
    section === 'products-new' && editingProductSlug ? 'Edit Product' : TITLES[section]

  const userInitial = user.email.slice(0, 1).toUpperCase()
  const roleLabel = user.role === 'admin' ? 'Administrator' : 'Manager'
  const signOut = () => {
    setUserMenuOpen(false)
    void onLogout()
  }

  return (
    <div className="dashboard-shell">
      {mobileNavOpen ? (
        <button
          type="button"
          className="dashboard-nav-backdrop"
          aria-label="Close navigation"
          onClick={() => setMobileNavOpen(false)}
        />
      ) : null}
      <aside className={`dashboard-sidebar${mobileNavOpen ? ' open' : ''}`}>
        <div className="dashboard-brand">
          <span className="dashboard-brand-mark">MR</span>
          <div>
            <strong>My Rare Store</strong>
            <small>Admin</small>
          </div>
        </div>

        <nav className="dashboard-nav" aria-label="Dashboard">
          {visibleNav.map((item, index) => {
            const prevGroup = index > 0 ? visibleNav[index - 1]?.group : undefined
            const showLabel = Boolean(item.group && item.group !== prevGroup)

            if (!('children' in item)) {
              return (
                <div key={item.id} className="dashboard-nav-block">
                  {showLabel ? (
                    <span className="dashboard-nav-label">{item.group}</span>
                  ) : null}
                  <button
                    type="button"
                    className={`dashboard-nav-link${section === item.id ? ' active' : ''}`}
                    onClick={() => selectSection(item.id)}
                  >
                    <span className="dashboard-nav-icon">
                      <NavIcon name={item.icon} />
                    </span>
                    <span className="dashboard-nav-text">{item.label}</span>
                  </button>
                </div>
              )
            }

            const groupActive = isSectionActive(item, section)
            const groupOpen = Boolean(openGroups[item.id])
            return (
              <div
                key={item.id}
                className={`dashboard-nav-block dashboard-nav-group${groupActive ? ' active-group' : ''}${groupOpen ? ' is-open' : ''}`}
              >
                {showLabel ? (
                  <span className="dashboard-nav-label">{item.group}</span>
                ) : null}
                <button
                  type="button"
                  className={`dashboard-nav-link dashboard-nav-parent${groupActive ? ' active' : ''}`}
                  aria-expanded={groupOpen}
                  onClick={() =>
                    setOpenGroups((prev) => (prev[item.id] ? {} : { [item.id]: true }))
                  }
                >
                  <span className="dashboard-nav-icon">
                    <NavIcon name={item.icon} />
                  </span>
                  <span className="dashboard-nav-text">{item.label}</span>
                  <span className="dashboard-nav-caret" aria-hidden="true">
                    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M5 3.5 10.5 8 5 12.5" />
                    </svg>
                  </span>
                </button>
                {groupOpen ? (
                  <div className="dashboard-nav-children">
                    {item.children.map((child) => (
                      <button
                        type="button"
                        key={child.id}
                        className={`dashboard-nav-sublink${section === child.id ? ' active' : ''}`}
                        onClick={() => selectSection(child.id)}
                      >
                        {child.label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
            )
          })}
        </nav>

        <div className="dashboard-sidebar-footer">
          <Link to="/" target="_blank" rel="noreferrer" className="dashboard-footer-link">
            View storefront
            <ExternalLinkIcon />
          </Link>
          <button type="button" className="dashboard-footer-link" onClick={() => void onLogout()}>
            Sign out
          </button>
        </div>
      </aside>

      <div className="dashboard-workspace">
        <header className="dashboard-topbar">
          <button
            type="button"
            className="dashboard-menu-button"
            aria-label="Toggle dashboard navigation"
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            <MenuIcon />
          </button>
          <div className="dashboard-topbar-copy">
            <span className="dashboard-eyebrow">My Rare Store</span>
            <h1>{pageTitle}</h1>
            <p className="dashboard-topbar-sub">{SUBTITLES[section]}</p>
          </div>
          <div className="dashboard-user-wrap" ref={userMenuRef}>
            <button
              type="button"
              className="dashboard-user"
              aria-haspopup="menu"
              aria-expanded={userMenuOpen}
              onClick={() => setUserMenuOpen((open) => !open)}
            >
              <span>{userInitial}</span>
              {/* <div>
                <strong>{roleLabel}</strong>
                <small>{user.email}</small>
              </div> */}
              <svg
                className="dashboard-user-caret"
                viewBox="0 0 16 16"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M3.5 6 8 10.5 12.5 6" />
              </svg>
            </button>
            {userMenuOpen ? (
              <div className="dashboard-user-menu" role="menu">
                <div className="dashboard-user-menu-head">
                  <span>{userInitial}</span>
                  <div>
                    <strong>{roleLabel}</strong>
                    <small>{user.email}</small>
                  </div>
                </div>
                <button
                  type="button"
                  className="dashboard-user-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setUserMenuOpen(false)
                    selectSection('profile')
                  }}
                >
                  <UserIcon />
                  My Profile
                </button>
                <button
                  type="button"
                  className="dashboard-user-menu-item danger"
                  role="menuitem"
                  onClick={signOut}
                >
                  <LogOutIcon />
                  Sign out
                </button>
              </div>
            ) : null}
          </div>
        </header>

        <main className="dashboard-content">
          {error && (
            <div className="admin-alert" role="alert">
              {error}
            </div>
          )}
          {notice && (
            <div className="admin-success" role="status">
              {notice}
            </div>
          )}

          {section === 'overview' && (
            <section>
              <div className="dashboard-welcome">
                <div>
                  <span className="dashboard-eyebrow">WELCOME BACK</span>
                  <h2>Everything your store needs, in one place.</h2>
                  <p>Update homepage messaging and manage your product catalog.</p>
                </div>
                <button
                  type="button"
                  className="admin-primary-button"
                  onClick={() => selectSection('home')}
                >
                  Edit homepage
                </button>
              </div>

              <div className="dashboard-stats">
                <article>
                  <span className="dashboard-stat-icon red">
                    <IndianRupeeIcon />
                  </span>
                  <div>
                    <small>Completed revenue</small>
                    <strong>₹{((stats?.revenuePaise ?? 0) / 100).toLocaleString('en-IN')}</strong>
                  </div>
                  <button type="button" onClick={() => selectSection('orders-list')}>
                    View orders <ArrowRightIcon className="admin-icon-inline" />
                  </button>
                </article>
                <article>
                  <span className="dashboard-stat-icon amber">
                    <ArrowUpRightIcon />
                  </span>
                  <div>
                    <small>Orders</small>
                    <strong>{stats?.totalOrders ?? 0}</strong>
                  </div>
                  <button type="button" onClick={() => selectSection('orders-list')}>
                    Manage <ArrowRightIcon className="admin-icon-inline" />
                  </button>
                </article>
                <article>
                  <span className="dashboard-stat-icon green">
                    <CheckIcon />
                  </span>
                  <div>
                    <small>Customers</small>
                    <strong>{stats?.customers ?? 0}</strong>
                  </div>
                  <button type="button" onClick={() => selectSection('settings-payment')}>
                    Store settings <ArrowRightIcon className="admin-icon-inline" />
                  </button>
                </article>
              </div>

              <div className="dashboard-metric-grid">
                <article>
                  <span>Catalog</span>
                  <strong>{stats?.products ?? products.length}</strong>
                  <small>products listed</small>
                </article>
                <article>
                  <span>Completed</span>
                  <strong>{stats?.completedOrders ?? 0}</strong>
                  <small>paid or confirmed orders</small>
                </article>
                <article>
                  <span>Coupons</span>
                  <strong>{stats?.activeCoupons ?? 0}</strong>
                  <small>active offers</small>
                </article>
                <article>
                  <span>Discounts</span>
                  <strong>₹{((stats?.discountsPaise ?? 0) / 100).toLocaleString('en-IN')}</strong>
                  <small>customer savings</small>
                </article>
              </div>

              <div className="dashboard-quick-grid">
                <article className="dashboard-card">
                  <div className="dashboard-card-heading">
                    <div>
                      <span className="dashboard-eyebrow">QUICK START</span>
                      <h2>Popular actions</h2>
                    </div>
                  </div>
                  <div className="dashboard-action-list">
                    <button type="button" onClick={() => selectSection('products-new')}>
                      <span>
                        <PlusIcon />
                      </span>
                      <div>
                        <strong>Add a product</strong>
                        <small>Create a new catalog listing</small>
                      </div>
                      <b>
                        <ArrowRightIcon />
                      </b>
                    </button>
                    <button type="button" onClick={() => selectSection('home')}>
                      <span>
                        <PencilIcon />
                      </span>
                      <div>
                        <strong>Update banner text</strong>
                        <small>Change your homepage hero</small>
                      </div>
                      <b>
                        <ArrowRightIcon />
                      </b>
                    </button>
                  </div>
                </article>
                <article className="dashboard-card dashboard-tip">
                  <span className="dashboard-eyebrow">STORE TIP</span>
                  <h2>Keep your homepage fresh</h2>
                  <p>
                    Seasonal headlines and clear calls to action help customers discover your
                    latest rare finds.
                  </p>
                  <button type="button" onClick={() => selectSection('home')}>
                    Update content
                  </button>
                </article>
              </div>
            </section>
          )}

          {section === 'home' && (
            <section className="dashboard-editor-layout">
              <form className="dashboard-card dashboard-home-form" onSubmit={saveContent}>
                <div className="dashboard-card-heading">
                  <div>
                    <span className="dashboard-eyebrow">STORE CONTENT</span>
                    <h2>Edit homepage</h2>
                    <p>Changes appear on the storefront when published.</p>
                  </div>
                  <button type="submit" className="admin-primary-button" disabled={saving}>
                    {saving ? 'Publishing…' : 'Publish changes'}
                  </button>
                </div>

                <p className="editor-help">
                  Manage the rotating homepage banners under Content → Banner carousel. This page
                  edits the remaining homepage sections.
                </p>

                <fieldset>
                  <legend>Welcome section</legend>
                  <div className="dashboard-field-grid">
                    <ContentField
                      label="Heading"
                      value={draft.welcome.title}
                      onChange={(value) => updateSection('welcome', 'title', value)}
                    />
                    <ContentField
                      label="Description"
                      value={draft.welcome.text}
                      onChange={(value) => updateSection('welcome', 'text', value)}
                      textarea
                    />
                  </div>
                </fieldset>

                <fieldset>
                  <legend>Promotion banner</legend>
                  <div className="dashboard-field-grid">
                    <ContentField
                      label="Badge"
                      value={draft.promotion.tag}
                      onChange={(value) => updateSection('promotion', 'tag', value)}
                    />
                    <ContentField
                      label="Button text"
                      value={draft.promotion.cta}
                      onChange={(value) => updateSection('promotion', 'cta', value)}
                    />
                    <ContentField
                      label="Heading"
                      value={draft.promotion.title}
                      onChange={(value) => updateSection('promotion', 'title', value)}
                    />
                    <ContentField
                      label="Description"
                      value={draft.promotion.text}
                      onChange={(value) => updateSection('promotion', 'text', value)}
                      textarea
                    />
                  </div>
                </fieldset>

                <fieldset>
                  <legend>Mystery box banner</legend>
                  <div className="dashboard-field-grid">
                    <ContentField
                      label="Heading"
                      value={draft.lucky.title}
                      onChange={(value) => updateSection('lucky', 'title', value)}
                    />
                    <ContentField
                      label="Button text"
                      value={draft.lucky.cta}
                      onChange={(value) => updateSection('lucky', 'cta', value)}
                    />
                    <ContentField
                      label="Description"
                      value={draft.lucky.text}
                      onChange={(value) => updateSection('lucky', 'text', value)}
                      textarea
                    />
                  </div>
                </fieldset>

                <fieldset>
                  <legend>Story section</legend>
                  <div className="dashboard-field-grid">
                    <ContentField
                      label="Heading"
                      value={draft.story.title}
                      onChange={(value) => updateSection('story', 'title', value)}
                    />
                    <ContentField
                      label="Button text"
                      value={draft.story.cta}
                      onChange={(value) => updateSection('story', 'cta', value)}
                    />
                    <ContentField
                      label="Description"
                      value={draft.story.text}
                      onChange={(value) => updateSection('story', 'text', value)}
                      textarea
                    />
                  </div>
                </fieldset>
              </form>

              <aside className="dashboard-preview">
                <div className="dashboard-preview-heading">
                  <span>LIVE PREVIEW</span>
                  <small>Welcome section</small>
                </div>
                <div className="dashboard-preview-hero" style={{ background: '#1a1a1a' }}>
                  <div>
                    <h3>{draft.welcome.title}</h3>
                    <p>{draft.welcome.text}</p>
                  </div>
                </div>
                <p className="dashboard-preview-note">
                  Publish to make homepage section changes live.
                </p>
              </aside>
            </section>
          )}

          {section === 'home-banners' && (
            <HomeBannersEditor
              slides={draft.heroSlides ?? []}
              saving={saving}
              onChange={(heroSlides) => setDraft((current) => ({ ...current, heroSlides }))}
              onSave={async () => {
                setSaving(true)
                setError(null)
                setNotice(null)
                try {
                  const response = await apiFetch('/admin/content/home', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(draft),
                  })
                  if (!response.ok) throw new Error(await readError(response))
                  await refreshContent()
                  setNotice('Banner carousel published.')
                } catch (cause) {
                  setError(
                    cause instanceof Error ? cause.message : 'Could not save banner carousel.',
                  )
                } finally {
                  setSaving(false)
                }
              }}
            />
          )}

          {(section === 'products-list' || section === 'products-new') && (
            <AdminProductsPage
              onLogout={onLogout}
              embedded
              view={section === 'products-list' ? 'list' : 'editor'}
              editingSlug={editingProductSlug}
              onEditProduct={openProductEditor}
              onCreateProduct={() => selectSection('products-new')}
              onBackToList={() => {
                setEditingProductSlug(null)
                selectSection('products-list')
              }}
              onSaved={() => {
                setEditingProductSlug(null)
                selectSection('products-list')
              }}
            />
          )}

          {section === 'products-categories' && <AdminTaxonomyPage section="categories" />}
          {section === 'products-tags' && <AdminTaxonomyPage section="tags" />}
          {section === 'orders-list' && <AdminOrdersPage section="orders" />}
          {section === 'orders-customers' && <AdminCommercePage section="customers" />}
          {section === 'orders-payments' && <AdminCommercePage section="payments" />}
          {section === 'orders-reports' && <AdminCommercePage section="reports" />}
          {section === 'marketing-coupons' && <AdminOrdersPage section="coupons" />}
          {section === 'marketing-templates' && <AdminEmailTemplatesPage />}
          {section === 'pages-list' && <AdminPagesPage />}
          {(section === 'users' || section === 'users-new') && user.role === 'admin' && (
            <AdminUsersPage
              view={section === 'users-new' ? 'create' : 'list'}
              onViewChange={(view) => selectSection(view === 'create' ? 'users-new' : 'users')}
            />
          )}
          {section === 'settings-branding' && user.role === 'admin' && (
            <AdminSiteSettingsPage section="branding" />
          )}
          {section === 'settings-header' && user.role === 'admin' && (
            <AdminSiteSettingsPage section="header" />
          )}
          {section === 'settings-footer' && user.role === 'admin' && (
            <AdminSiteSettingsPage section="footer" />
          )}
          {section === 'settings-social' && user.role === 'admin' && (
            <AdminSiteSettingsPage section="social" />
          )}
          {section === 'settings-checkout' && user.role === 'admin' && (
            <AdminSiteSettingsPage section="checkout" />
          )}
          {section === 'settings-shop-filters' && user.role === 'admin' && (
            <AdminSiteSettingsPage section="shop-filters" />
          )}
          {section === 'settings-payment' && user.role === 'admin' && (
            <AdminSettingsPage section="payment" />
          )}
          {section === 'settings-shipping' && user.role === 'admin' && (
            <AdminSettingsPage section="shipping" />
          )}
          {section === 'settings-email' && user.role === 'admin' && (
            <AdminSettingsPage section="email" />
          )}
          {section === 'settings-seo' && user.role === 'admin' && (
            <AdminSettingsPage section="seo" />
          )}

          {section === 'profile' && (
            <section className="dashboard-profile">
              <div className="dashboard-profile-card">
                <span className="dashboard-profile-avatar">{userInitial}</span>
                <div className="dashboard-profile-head">
                  <h2>{user.email}</h2>
                  <span className="dashboard-profile-role">{roleLabel}</span>
                </div>
              </div>
              <dl className="dashboard-profile-facts">
                <div>
                  <dt>Email</dt>
                  <dd>{user.email}</dd>
                </div>
                <div>
                  <dt>Role</dt>
                  <dd>{roleLabel}</dd>
                </div>
                <div>
                  <dt>Account ID</dt>
                  <dd>{user.id}</dd>
                </div>
              </dl>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}

function emptySlide(): HeroSlide {
  return {
    id: `slide_${Date.now().toString(36)}`,
    image: '/images/Produc_banner.webp',
    position: 'center center',
    pill: 'New',
    title: 'New banner headline',
    emphasis: '',
    text: 'Describe this slide for shoppers.',
    cta: 'Shop Now →',
    href: '/shop',
    note: '',
    sortOrder: 0,
    active: true,
  }
}

function HomeBannersEditor({
  slides,
  saving,
  onChange,
  onSave,
}: {
  slides: HeroSlide[]
  saving: boolean
  onChange: (slides: HeroSlide[]) => void
  onSave: () => Promise<void>
}) {
  const sorted = [...slides].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))

  const updateSlide = (index: number, patch: Partial<HeroSlide>) => {
    const next = sorted.map((slide, i) => (i === index ? { ...slide, ...patch } : slide))
    onChange(next.map((slide, i) => ({ ...slide, sortOrder: i })))
  }

  const moveSlide = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= sorted.length) return
    const next = [...sorted]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    onChange(next.map((slide, i) => ({ ...slide, sortOrder: i })))
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">HOMEPAGE</span>
          <h2>Banner carousel</h2>
          <p>Add, edit, reorder, and publish hero slides for the storefront homepage.</p>
        </div>
        <div className="admin-panel-actions">
          <button
            type="button"
            className="admin-secondary-button"
            onClick={() =>
              onChange([
                ...sorted.map((slide, i) => ({ ...slide, sortOrder: i })),
                { ...emptySlide(), sortOrder: sorted.length },
              ])
            }
          >
            + Add slide
          </button>
          <button
            type="button"
            className="admin-primary-button"
            disabled={saving}
            onClick={() => void onSave()}
          >
            {saving ? 'Publishing…' : 'Publish carousel'}
          </button>
        </div>
      </div>

      <div className="variant-list">
        {sorted.map((slide, index) => (
          <article className="dashboard-card editor-fieldset" key={slide.id}>
            <div className="admin-panel-heading">
              <div>
                <span className="admin-kicker">SLIDE {index + 1}</span>
                <h3>{slide.title || 'Untitled slide'}</h3>
              </div>
              <div className="admin-panel-actions">
                <button
                  type="button"
                  className="admin-text-button"
                  onClick={() => moveSlide(index, -1)}
                  disabled={index === 0}
                >
                  <ArrowUpIcon />
                </button>
                <button
                  type="button"
                  className="admin-text-button"
                  onClick={() => moveSlide(index, 1)}
                  disabled={index === sorted.length - 1}
                >
                  <ArrowDownIcon />
                </button>
                <button
                  type="button"
                  className="admin-delete-button"
                  onClick={() =>
                    onChange(sorted.filter((_, i) => i !== index).map((s, i) => ({ ...s, sortOrder: i })))
                  }
                >
                  Delete
                </button>
              </div>
            </div>
            <div className="dashboard-field-grid">
              <label>
                Badge
                <input
                  value={slide.pill}
                  onChange={(event) => updateSlide(index, { pill: event.target.value })}
                />
              </label>
              <label>
                CTA label
                <input
                  value={slide.cta}
                  onChange={(event) => updateSlide(index, { cta: event.target.value })}
                />
              </label>
              <label>
                Headline
                <input
                  value={slide.title}
                  onChange={(event) => updateSlide(index, { title: event.target.value })}
                />
              </label>
              <label>
                Emphasis
                <input
                  value={slide.emphasis ?? ''}
                  onChange={(event) => updateSlide(index, { emphasis: event.target.value })}
                />
              </label>
              <label>
                Link
                <input
                  value={slide.href}
                  onChange={(event) => updateSlide(index, { href: event.target.value })}
                />
              </label>
              <label>
                Image position
                <input
                  value={slide.position ?? ''}
                  onChange={(event) => updateSlide(index, { position: event.target.value })}
                  placeholder="center center"
                />
              </label>
              <label className="full-span">
                Description
                <textarea
                  rows={3}
                  value={slide.text}
                  onChange={(event) => updateSlide(index, { text: event.target.value })}
                />
              </label>
              <div className="admin-media-field">
                <MediaPicker
                  label="Slide image"
                  value={slide.image}
                  onChange={(image) => updateSlide(index, { image })}
                />
              </div>
              <label className="settings-checkbox">
                <input
                  type="checkbox"
                  checked={slide.active !== false}
                  onChange={(event) => updateSlide(index, { active: event.target.checked })}
                />
                Active on storefront
              </label>
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
