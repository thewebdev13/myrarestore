import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch, apiResourceUrl } from '../api'
import MediaPicker from '../components/MediaPicker'
import { useHomeContent, type HomeContent } from '../context/HomeContentContext'
import { useProductCatalog } from '../context/ProductCatalogContext'
import AdminProductsPage from './AdminProductsPage'
import AdminOrdersPage from './AdminOrdersPage'
import AdminSettingsPage from './AdminSettingsPage'
import AdminUsersPage from './AdminUsersPage'
import '../styles/admin.css'

type AdminUser = {
  id: string
  email: string
  role: 'admin' | 'manager'
}

type Tab = 'overview' | 'home' | 'products' | 'orders' | 'users' | 'settings'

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

const NAV_ITEMS: { id: Tab; label: string; icon: string; adminOnly?: boolean }[] = [
  { id: 'overview', label: 'Overview', icon: '⌂' },
  { id: 'home', label: 'Homepage', icon: '▣' },
  { id: 'products', label: 'Products', icon: '◇' },
  { id: 'orders', label: 'Orders & Marketing', icon: '↗' },
  { id: 'users', label: 'Users', icon: '◎', adminOnly: true },
  { id: 'settings', label: 'Settings', icon: '⚙', adminOnly: true },
]

function readError(response: Response) {
  return response.json()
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

export default function AdminDashboardPage({ user, onLogout }: DashboardProps) {
  const { content, refreshContent } = useHomeContent()
  const { products } = useProductCatalog()
  const [tab, setTab] = useState<Tab>('overview')
  const [draft, setDraft] = useState<HomeContent>(content)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [stats, setStats] = useState<AdminStats | null>(null)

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

  const updateSection = <K extends keyof HomeContent>(
    section: K,
    field: keyof HomeContent[K],
    value: string,
  ) => {
    setDraft((current) => ({
      ...current,
      [section]: { ...current[section], [field]: value },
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

  const selectTab = (nextTab: Tab) => {
    setTab(nextTab)
    setMobileNavOpen(false)
  }

  return (
    <div className="dashboard-shell">
      <aside className={`dashboard-sidebar${mobileNavOpen ? ' open' : ''}`}>
        <div className="dashboard-brand">
          <span className="dashboard-brand-mark">MR</span>
          <div>
            <strong>My Rare Store</strong>
            <small>Content dashboard</small>
          </div>
        </div>

        <nav className="dashboard-nav" aria-label="Dashboard">
          <span className="dashboard-nav-label">MANAGE</span>
          {NAV_ITEMS.filter((item) => !item.adminOnly || user.role === 'admin').map((item) => (
            <button
              type="button"
              key={item.id}
              className={tab === item.id ? 'active' : undefined}
              onClick={() => selectTab(item.id)}
            >
              <span aria-hidden="true">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        <div className="dashboard-sidebar-footer">
          <Link to="/" target="_blank" rel="noreferrer">View storefront ↗</Link>
          <button type="button" onClick={() => void onLogout()}>Sign out</button>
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
            ☰
          </button>
          <div>
            <span className="dashboard-eyebrow">MY RARE STORE</span>
            <h1>
              {tab === 'overview'
                ? 'Dashboard'
                : tab === 'home'
                  ? 'Homepage'
                  : tab === 'products'
                    ? 'Products'
                    : tab === 'orders'
                      ? 'Orders & Marketing'
                      : tab === 'users'
                        ? 'Users'
                      : 'Settings'}
            </h1>
          </div>
          <div className="dashboard-user">
            <span>{user.email.slice(0, 1).toUpperCase()}</span>
            <div>
              <strong>{user.role === 'admin' ? 'Administrator' : 'Manager'}</strong>
              <small>{user.email}</small>
            </div>
          </div>
        </header>

        <main className="dashboard-content">
          {error && <div className="admin-alert" role="alert">{error}</div>}
          {notice && <div className="admin-success" role="status">{notice}</div>}

          {tab === 'overview' && (
            <section>
              <div className="dashboard-welcome">
                <div>
                  <span className="dashboard-eyebrow">WELCOME BACK</span>
                  <h2>Everything your store needs, in one place.</h2>
                  <p>Update homepage messaging and manage your product catalog.</p>
                </div>
                <button type="button" className="admin-primary-button" onClick={() => selectTab('home')}>
                  Edit homepage
                </button>
              </div>

              <div className="dashboard-stats">
                <article>
                  <span className="dashboard-stat-icon red">₹</span>
                  <div>
                    <small>Completed revenue</small>
                    <strong>₹{((stats?.revenuePaise ?? 0) / 100).toLocaleString('en-IN')}</strong>
                  </div>
                  <button type="button" onClick={() => selectTab('orders')}>View orders →</button>
                </article>
                <article>
                  <span className="dashboard-stat-icon amber">↗</span>
                  <div>
                    <small>Orders</small>
                    <strong>{stats?.totalOrders ?? 0}</strong>
                  </div>
                  <button type="button" onClick={() => selectTab('orders')}>Manage →</button>
                </article>
                <article>
                  <span className="dashboard-stat-icon green">✓</span>
                  <div>
                    <small>Customers</small>
                    <strong>{stats?.customers ?? 0}</strong>
                  </div>
                  <button type="button" onClick={() => selectTab('settings')}>Store settings →</button>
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
                    <div><span className="dashboard-eyebrow">QUICK START</span><h2>Popular actions</h2></div>
                  </div>
                  <div className="dashboard-action-list">
                    <button type="button" onClick={() => selectTab('products')}>
                      <span>＋</span><div><strong>Add a product</strong><small>Create a new catalog listing</small></div><b>→</b>
                    </button>
                    <button type="button" onClick={() => selectTab('home')}>
                      <span>✎</span><div><strong>Update banner text</strong><small>Change your homepage hero</small></div><b>→</b>
                    </button>
                  </div>
                </article>
                <article className="dashboard-card dashboard-tip">
                  <span className="dashboard-eyebrow">STORE TIP</span>
                  <h2>Keep your homepage fresh</h2>
                  <p>Seasonal headlines and clear calls to action help customers discover your latest rare finds.</p>
                  <button type="button" onClick={() => selectTab('home')}>Update content</button>
                </article>
              </div>
            </section>
          )}

          {tab === 'home' && (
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

                <fieldset>
                  <legend>Hero banner</legend>
                  <div className="dashboard-field-grid">
                    <ContentField label="Badge" value={draft.hero.pill} onChange={(value) => updateSection('hero', 'pill', value)} />
                    <ContentField label="Button text" value={draft.hero.cta} onChange={(value) => updateSection('hero', 'cta', value)} />
                    <ContentField label="Headline" value={draft.hero.title} onChange={(value) => updateSection('hero', 'title', value)} />
                    <ContentField label="Highlighted phrase" value={draft.hero.emphasis} onChange={(value) => updateSection('hero', 'emphasis', value)} />
                    <div className="admin-media-field">
                      <MediaPicker
                        label="Hero banner image"
                        value={draft.hero.image}
                        onChange={(image) => updateSection('hero', 'image', image)}
                      />
                    </div>
                    <ContentField label="Description" value={draft.hero.text} onChange={(value) => updateSection('hero', 'text', value)} textarea />
                  </div>
                </fieldset>

                <fieldset>
                  <legend>Welcome section</legend>
                  <div className="dashboard-field-grid">
                    <ContentField label="Heading" value={draft.welcome.title} onChange={(value) => updateSection('welcome', 'title', value)} />
                    <ContentField label="Description" value={draft.welcome.text} onChange={(value) => updateSection('welcome', 'text', value)} textarea />
                  </div>
                </fieldset>

                <fieldset>
                  <legend>Promotion banner</legend>
                  <div className="dashboard-field-grid">
                    <ContentField label="Badge" value={draft.promotion.tag} onChange={(value) => updateSection('promotion', 'tag', value)} />
                    <ContentField label="Button text" value={draft.promotion.cta} onChange={(value) => updateSection('promotion', 'cta', value)} />
                    <ContentField label="Heading" value={draft.promotion.title} onChange={(value) => updateSection('promotion', 'title', value)} />
                    <ContentField label="Description" value={draft.promotion.text} onChange={(value) => updateSection('promotion', 'text', value)} textarea />
                  </div>
                </fieldset>

                <fieldset>
                  <legend>Mystery box banner</legend>
                  <div className="dashboard-field-grid">
                    <ContentField label="Heading" value={draft.lucky.title} onChange={(value) => updateSection('lucky', 'title', value)} />
                    <ContentField label="Button text" value={draft.lucky.cta} onChange={(value) => updateSection('lucky', 'cta', value)} />
                    <ContentField label="Description" value={draft.lucky.text} onChange={(value) => updateSection('lucky', 'text', value)} textarea />
                  </div>
                </fieldset>

                <fieldset>
                  <legend>Story section</legend>
                  <div className="dashboard-field-grid">
                    <ContentField label="Heading" value={draft.story.title} onChange={(value) => updateSection('story', 'title', value)} />
                    <ContentField label="Button text" value={draft.story.cta} onChange={(value) => updateSection('story', 'cta', value)} />
                    <ContentField label="Description" value={draft.story.text} onChange={(value) => updateSection('story', 'text', value)} textarea />
                  </div>
                </fieldset>
              </form>

              <aside className="dashboard-preview">
                <div className="dashboard-preview-heading">
                  <span>LIVE PREVIEW</span>
                  <small>Hero banner</small>
                </div>
                <div
                  className="dashboard-preview-hero"
                  style={{ backgroundImage: `url(${apiResourceUrl(draft.hero.image)})` }}
                >
                  <div>
                    <span>{draft.hero.pill}</span>
                    <h3>{draft.hero.title}</h3>
                    <p>{draft.hero.text}</p>
                    <b>{draft.hero.cta} →</b>
                  </div>
                </div>
                <p className="dashboard-preview-note">
                  The preview updates as you type. Publish to make it live.
                </p>
              </aside>
            </section>
          )}

          {tab === 'products' && (
            <section>
              <div className="dashboard-section-heading">
                <div>
                  <span className="dashboard-eyebrow">CATALOG</span>
                  <h2>Product management</h2>
                  <p>Create, edit and remove products from your storefront.</p>
                </div>
              </div>
              <AdminProductsPage onLogout={onLogout} embedded />
            </section>
          )}

          {tab === 'orders' && <AdminOrdersPage />}
          {tab === 'users' && user.role === 'admin' && <AdminUsersPage />}
          {tab === 'settings' && user.role === 'admin' && <AdminSettingsPage />}
        </main>
      </div>
    </div>
  )
}
