import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch, apiResourceUrl } from '../api'
import MediaPicker from '../components/MediaPicker'
import {
  DEFAULT_SITE_SETTINGS,
  type SiteFooterColumn,
  type SiteNavLink,
  type SiteSettings,
  type SiteSocialLinks,
} from '../context/SiteSettingsContext'

export type SiteSettingsSection = 'branding' | 'header' | 'footer' | 'social'

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function Feedback({ error, notice }: { error: string | null; notice: string | null }) {
  return (
    <>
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
    </>
  )
}

function useSiteSettingsForm() {
  const [data, setData] = useState<SiteSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    apiFetch('/admin/settings/site')
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response))
        const result = (await response.json()) as SiteSettings
        if (active) {
          setData({
            ...DEFAULT_SITE_SETTINGS,
            ...result,
            social: { ...DEFAULT_SITE_SETTINGS.social, ...result.social },
          })
        }
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load site settings.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const save = async () => {
    if (!data) return
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch('/admin/settings/site', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      if (!response.ok) throw new Error(await readError(response))
      const saved = (await response.json()) as SiteSettings
      setData({
        ...DEFAULT_SITE_SETTINGS,
        ...saved,
        social: { ...DEFAULT_SITE_SETTINGS.social, ...saved.social },
      })
      setNotice('Website settings saved. Open the storefront to preview.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save website settings.')
    } finally {
      setSaving(false)
    }
  }

  const update = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) => {
    setData((current) => (current ? { ...current, [key]: value } : current))
  }

  return { data, setData, update, loading, saving, error, notice, setNotice, setError, save }
}

function PreviewLink() {
  return (
    <Link to="/" target="_blank" rel="noreferrer" className="admin-secondary-button">
      Preview storefront ↗
    </Link>
  )
}

function BrandingSection() {
  const { data, update, loading, saving, error, notice, save } = useSiteSettingsForm()

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    await save()
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">Branding</span>
          <h2>Global website settings</h2>
          <p>Site name, logo, favicon, tagline, and primary contact details used across the store.</p>
        </div>
        <div className="admin-panel-actions">
          <PreviewLink />
        </div>
      </div>
      <Feedback error={error} notice={notice} />
      {loading && <p className="admin-empty">Loading settings…</p>}

      {data && (
        <form className="dashboard-card settings-card settings-page-card" onSubmit={onSubmit}>
          <div className="settings-credentials shipping-fields">
            <label>
              Website name
              <input
                value={data.siteName}
                onChange={(event) => update('siteName', event.target.value)}
                maxLength={120}
                required
              />
            </label>
            <label>
              Tagline
              <textarea
                rows={2}
                value={data.tagline}
                onChange={(event) => update('tagline', event.target.value)}
                maxLength={400}
              />
            </label>

            <div className="admin-media-field">
              <MediaPicker
                label="Website logo"
                value={data.logoUrl}
                onChange={(url) => update('logoUrl', url)}
              />
              {data.logoUrl ? (
                <img
                  className="site-settings-preview-logo"
                  src={apiResourceUrl(data.logoUrl)}
                  alt="Logo preview"
                />
              ) : null}
            </div>

            <div className="admin-media-field">
              <MediaPicker
                label="Favicon (PNG or WebP recommended)"
                value={data.faviconUrl.startsWith('/api/media/') ? data.faviconUrl : ''}
                onChange={(url) => update('faviconUrl', url)}
              />
              <label>
                Favicon URL
                <input
                  value={data.faviconUrl}
                  onChange={(event) => update('faviconUrl', event.target.value)}
                  placeholder="/favicon.svg or uploaded media URL"
                  maxLength={500}
                />
              </label>
              <p className="editor-help">
                Upload a square PNG/WebP, or keep a static path such as <code>/favicon.svg</code>.
              </p>
            </div>

            <label>
              Contact email
              <input
                type="email"
                value={data.contactEmail}
                onChange={(event) => update('contactEmail', event.target.value)}
                placeholder="hello@myrarestore.com"
                maxLength={254}
              />
            </label>
            <label>
              Contact phone
              <input
                value={data.contactPhone}
                onChange={(event) => update('contactPhone', event.target.value)}
                placeholder="+91 98765 43210"
                maxLength={40}
              />
            </label>
            <label>
              Address
              <textarea
                rows={3}
                value={data.contactAddress}
                onChange={(event) => update('contactAddress', event.target.value)}
                maxLength={400}
              />
            </label>
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={data.showContactInFooter}
                onChange={(event) => update('showContactInFooter', event.target.checked)}
              />
              Show contact details in the footer
            </label>
          </div>

          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : 'Save branding settings'}
          </button>
        </form>
      )}
    </section>
  )
}

function HeaderSection() {
  const { data, setData, update, loading, saving, error, notice, save } = useSiteSettingsForm()

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    await save()
  }

  const updateNav = (index: number, patch: Partial<SiteNavLink>) => {
    setData((current) => {
      if (!current) return current
      const headerNav = current.headerNav.map((item, i) => (i === index ? { ...item, ...patch } : item))
      return { ...current, headerNav }
    })
  }

  const addNav = () => {
    setData((current) =>
      current
        ? {
            ...current,
            headerNav: [...current.headerNav, { label: 'New link', href: '/shop', active: true }],
          }
        : current,
    )
  }

  const removeNav = (index: number) => {
    setData((current) =>
      current
        ? { ...current, headerNav: current.headerNav.filter((_, i) => i !== index) }
        : current,
    )
  }

  const moveNav = (index: number, direction: -1 | 1) => {
    setData((current) => {
      if (!current) return current
      const next = [...current.headerNav]
      const target = index + direction
      if (target < 0 || target >= next.length) return current
      ;[next[index], next[target]] = [next[target], next[index]]
      return { ...current, headerNav: next }
    })
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">Header</span>
          <h2>Header settings</h2>
          <p>Announcement bar, navigation menu, search placeholder, and header actions.</p>
        </div>
        <div className="admin-panel-actions">
          <PreviewLink />
        </div>
      </div>
      <Feedback error={error} notice={notice} />
      {loading && <p className="admin-empty">Loading settings…</p>}

      {data && (
        <form className="dashboard-card settings-card settings-page-card" onSubmit={onSubmit}>
          <div className="settings-credentials shipping-fields">
            <label>
              Announcement (left)
              <input
                value={data.announceLeft}
                onChange={(event) => update('announceLeft', event.target.value)}
                maxLength={120}
              />
            </label>
            <label>
              Announcement (right)
              <input
                value={data.announceRight}
                onChange={(event) => update('announceRight', event.target.value)}
                maxLength={120}
              />
            </label>
            <label>
              Search placeholder
              <input
                value={data.searchPlaceholder}
                onChange={(event) => update('searchPlaceholder', event.target.value)}
                maxLength={80}
              />
            </label>
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={data.showSurpriseCta}
                onChange={(event) => update('showSurpriseCta', event.target.checked)}
              />
              Show “Surprise Me” button
            </label>
            {data.showSurpriseCta ? (
              <label>
                Surprise button label
                <input
                  value={data.surpriseCtaLabel}
                  onChange={(event) => update('surpriseCtaLabel', event.target.value)}
                  maxLength={40}
                />
              </label>
            ) : null}
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={data.showSocialInHeader}
                onChange={(event) => update('showSocialInHeader', event.target.checked)}
              />
              Show social icons in the header
            </label>
          </div>

          <div className="site-settings-list-block">
            <div className="admin-heading-row">
              <div>
                <h3>Navigation menu</h3>
                <p className="editor-help">Links shown in the main header navigation.</p>
              </div>
              <button type="button" className="admin-secondary-button" onClick={addNav}>
                + Add link
              </button>
            </div>
            <div className="site-settings-rows">
              {data.headerNav.map((item, index) => (
                <div key={`nav-${index}`} className="site-settings-row">
                  <label>
                    Label
                    <input
                      value={item.label}
                      onChange={(event) => updateNav(index, { label: event.target.value })}
                      maxLength={80}
                    />
                  </label>
                  <label>
                    URL / path
                    <input
                      value={item.href}
                      onChange={(event) => updateNav(index, { href: event.target.value })}
                      maxLength={500}
                    />
                  </label>
                  <label className="settings-checkbox">
                    <input
                      type="checkbox"
                      checked={item.active !== false}
                      onChange={(event) => updateNav(index, { active: event.target.checked })}
                    />
                    Active
                  </label>
                  <div className="site-settings-row-actions">
                    <button type="button" className="admin-text-button" onClick={() => moveNav(index, -1)}>
                      ↑
                    </button>
                    <button type="button" className="admin-text-button" onClick={() => moveNav(index, 1)}>
                      ↓
                    </button>
                    <button type="button" className="admin-text-button" onClick={() => removeNav(index)}>
                      Remove
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : 'Save header settings'}
          </button>
        </form>
      )}
    </section>
  )
}

function FooterSection() {
  const { data, setData, update, loading, saving, error, notice, save } = useSiteSettingsForm()

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    await save()
  }

  const updateColumn = (index: number, patch: Partial<SiteFooterColumn>) => {
    setData((current) => {
      if (!current) return current
      const footerColumns = current.footerColumns.map((column, i) =>
        i === index ? { ...column, ...patch } : column,
      )
      return { ...current, footerColumns }
    })
  }

  const updateLink = (
    columnIndex: number,
    linkIndex: number,
    patch: Partial<{ label: string; href: string }>,
  ) => {
    setData((current) => {
      if (!current) return current
      const footerColumns = current.footerColumns.map((column, i) => {
        if (i !== columnIndex) return column
        return {
          ...column,
          links: column.links.map((link, j) => (j === linkIndex ? { ...link, ...patch } : link)),
        }
      })
      return { ...current, footerColumns }
    })
  }

  const addColumn = () => {
    setData((current) =>
      current
        ? {
            ...current,
            footerColumns: [
              ...current.footerColumns,
              { title: 'New column', links: [{ label: 'New link', href: '/' }] },
            ],
          }
        : current,
    )
  }

  const removeColumn = (index: number) => {
    setData((current) =>
      current
        ? { ...current, footerColumns: current.footerColumns.filter((_, i) => i !== index) }
        : current,
    )
  }

  const addLink = (columnIndex: number) => {
    setData((current) => {
      if (!current) return current
      const footerColumns = current.footerColumns.map((column, i) =>
        i === columnIndex
          ? { ...column, links: [...column.links, { label: 'New link', href: '/' }] }
          : column,
      )
      return { ...current, footerColumns }
    })
  }

  const removeLink = (columnIndex: number, linkIndex: number) => {
    setData((current) => {
      if (!current) return current
      const footerColumns = current.footerColumns.map((column, i) =>
        i === columnIndex
          ? { ...column, links: column.links.filter((_, j) => j !== linkIndex) }
          : column,
      )
      return { ...current, footerColumns }
    })
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">Footer</span>
          <h2>Footer settings</h2>
          <p>Footer brand text, menus, copyright line, and contact visibility.</p>
        </div>
        <div className="admin-panel-actions">
          <PreviewLink />
        </div>
      </div>
      <Feedback error={error} notice={notice} />
      {loading && <p className="admin-empty">Loading settings…</p>}

      {data && (
        <form className="dashboard-card settings-card settings-page-card" onSubmit={onSubmit}>
          <div className="settings-credentials shipping-fields">
            <label>
              Footer tagline
              <textarea
                rows={2}
                value={data.footerTagline}
                onChange={(event) => update('footerTagline', event.target.value)}
                maxLength={400}
              />
            </label>
            <label>
              Copyright text
              <input
                value={data.copyrightText}
                onChange={(event) => update('copyrightText', event.target.value)}
                maxLength={200}
              />
            </label>
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={data.footerUseLogo}
                onChange={(event) => update('footerUseLogo', event.target.checked)}
              />
              Use website logo image in the footer (instead of text brand)
            </label>
          </div>

          <div className="site-settings-list-block">
            <div className="admin-heading-row">
              <div>
                <h3>Footer menus</h3>
                <p className="editor-help">Organise footer columns and their links.</p>
              </div>
              <button type="button" className="admin-secondary-button" onClick={addColumn}>
                + Add column
              </button>
            </div>

            <div className="site-settings-columns">
              {data.footerColumns.map((column, columnIndex) => (
                <div key={`col-${columnIndex}`} className="site-settings-column-card">
                  <div className="admin-heading-row">
                    <label>
                      Column title
                      <input
                        value={column.title}
                        onChange={(event) => updateColumn(columnIndex, { title: event.target.value })}
                        maxLength={80}
                      />
                    </label>
                    <button
                      type="button"
                      className="admin-text-button"
                      onClick={() => removeColumn(columnIndex)}
                    >
                      Remove column
                    </button>
                  </div>
                  {column.links.map((link, linkIndex) => (
                    <div key={`link-${columnIndex}-${linkIndex}`} className="site-settings-row">
                      <label>
                        Label
                        <input
                          value={link.label}
                          onChange={(event) =>
                            updateLink(columnIndex, linkIndex, { label: event.target.value })
                          }
                          maxLength={80}
                        />
                      </label>
                      <label>
                        URL / path
                        <input
                          value={link.href}
                          onChange={(event) =>
                            updateLink(columnIndex, linkIndex, { href: event.target.value })
                          }
                          maxLength={500}
                        />
                      </label>
                      <button
                        type="button"
                        className="admin-text-button"
                        onClick={() => removeLink(columnIndex, linkIndex)}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="admin-secondary-button"
                    onClick={() => addLink(columnIndex)}
                  >
                    + Add link
                  </button>
                </div>
              ))}
            </div>
          </div>

          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : 'Save footer settings'}
          </button>
        </form>
      )}
    </section>
  )
}

function SocialSection() {
  const { data, update, loading, saving, error, notice, save } = useSiteSettingsForm()

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    await save()
  }

  const updateSocial = (key: keyof SiteSocialLinks, value: string) => {
    if (!data) return
    update('social', { ...data.social, [key]: value })
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">Social</span>
          <h2>Social media settings</h2>
          <p>Profile URLs shown in the header and/or footer when enabled.</p>
        </div>
        <div className="admin-panel-actions">
          <PreviewLink />
        </div>
      </div>
      <Feedback error={error} notice={notice} />
      {loading && <p className="admin-empty">Loading settings…</p>}

      {data && (
        <form className="dashboard-card settings-card settings-page-card" onSubmit={onSubmit}>
          <div className="settings-credentials shipping-fields">
            {(
              [
                ['instagram', 'Instagram URL'],
                ['facebook', 'Facebook URL'],
                ['pinterest', 'Pinterest URL'],
                ['youtube', 'YouTube URL'],
                ['twitter', 'Twitter / X URL'],
                ['linkedin', 'LinkedIn URL'],
              ] as const
            ).map(([key, label]) => (
              <label key={key}>
                {label}
                <input
                  type="url"
                  value={data.social[key]}
                  onChange={(event) => updateSocial(key, event.target.value)}
                  placeholder={`https://${key}.com/your-page`}
                  maxLength={500}
                />
              </label>
            ))}
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={data.showSocialInHeader}
                onChange={(event) => update('showSocialInHeader', event.target.checked)}
              />
              Show social icons in the header
            </label>
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={data.showSocialInFooter}
                onChange={(event) => update('showSocialInFooter', event.target.checked)}
              />
              Show social icons in the footer
            </label>
          </div>

          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : 'Save social settings'}
          </button>
        </form>
      )}
    </section>
  )
}

export default function AdminSiteSettingsPage({
  section = 'branding',
}: {
  section?: SiteSettingsSection
}) {
  switch (section) {
    case 'header':
      return <HeaderSection />
    case 'footer':
      return <FooterSection />
    case 'social':
      return <SocialSection />
    case 'branding':
    default:
      return <BrandingSection />
  }
}
