import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch, apiResourceUrl } from '../api'
import MediaPicker from '../components/MediaPicker'
import { ArrowDownIcon, ArrowUpIcon, ExternalLinkIcon } from '../components/Icons'
import {
  DEFAULT_SITE_SETTINGS,
  type SiteFooterColumn,
  type SiteNavLink,
  type SiteSettings,
  type SiteSocialLinks,
} from '../context/SiteSettingsContext'
import {
  categoryShopHref,
  categorySlugFromHref,
  isCategoryShopHref,
  tagShopHref,
} from '../lib/shopPaths'

export type SiteSettingsSection =
  | 'branding'
  | 'header'
  | 'footer'
  | 'social'
  | 'shop-filters'
  | 'checkout'

type TaxonomyCategory = {
  slug: string
  name: string
  label: string
  active: boolean
}

type TaxonomyTag = {
  slug: string
  name: string
  active: boolean
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function useTaxonomyOptions() {
  const [categories, setCategories] = useState<TaxonomyCategory[]>([])
  const [tags, setTags] = useState<TaxonomyTag[]>([])

  useEffect(() => {
    let active = true
    Promise.all([apiFetch('/categories'), apiFetch('/tags')])
      .then(async ([categoriesResponse, tagsResponse]) => {
        const nextCategories = categoriesResponse.ok
          ? ((await categoriesResponse.json()) as TaxonomyCategory[])
          : []
        const nextTags = tagsResponse.ok ? ((await tagsResponse.json()) as TaxonomyTag[]) : []
        if (!active) return
        setCategories(nextCategories.filter((item) => item.active !== false))
        setTags(nextTags.filter((item) => item.active !== false))
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  return { categories, tags }
}

function LinkTargetFields({
  label,
  href,
  onChange,
  categories,
  tags,
  showActive,
  active,
  onActiveChange,
  actions,
}: {
  label: string
  href: string
  onChange: (patch: { label?: string; href?: string }) => void
  categories: TaxonomyCategory[]
  tags: TaxonomyTag[]
  showActive?: boolean
  active?: boolean
  onActiveChange?: (active: boolean) => void
  actions?: ReactNode
}) {
  const selectedCategory = isCategoryShopHref(href) ? categorySlugFromHref(href) : ''
  const filterMatch = (() => {
    try {
      const url = new URL(href, 'https://example.com')
      return url.pathname === '/shop' ? url.searchParams.get('filter') || '' : ''
    } catch {
      return ''
    }
  })()

  return (
    <div className="site-settings-row site-settings-link-row">
      <label>
        Label
        <input
          value={label}
          onChange={(event) => onChange({ label: event.target.value })}
          maxLength={80}
        />
      </label>
      <label>
        Link type / target
        <select
          value={
            selectedCategory
              ? `category:${selectedCategory}`
              : filterMatch
                ? `tag:${filterMatch}`
                : href === '/shop'
                  ? 'shop'
                  : 'custom'
          }
          onChange={(event) => {
            const value = event.target.value
            if (value === 'custom') return
            if (value === 'shop') {
              onChange({ href: '/shop', ...(label.trim() ? {} : { label: 'Shop All' }) })
              return
            }
            if (value.startsWith('category:')) {
              const slug = value.slice('category:'.length)
              const category = categories.find((item) => item.slug === slug)
              onChange({
                href: categoryShopHref(slug),
                label: label.trim() || category?.label || category?.name || slug,
              })
              return
            }
            if (value.startsWith('tag:')) {
              const name = value.slice('tag:'.length)
              onChange({
                href: tagShopHref(name),
                label: label.trim() || name,
              })
            }
          }}
        >
          <option value="custom">Custom URL</option>
          <option value="shop">Shop all products</option>
          <optgroup label="Product categories">
            {categories.length === 0 ? (
              <option value="category:" disabled>
                No categories yet — add them in Categories
              </option>
            ) : (
              categories.map((category) => (
                <option key={category.slug} value={`category:${category.slug}`}>
                  {category.label || category.name}
                </option>
              ))
            )}
          </optgroup>
          <optgroup label="Shop filters (tags)">
            {tags.length === 0 ? (
              <option value="tag:" disabled>
                No tags yet — add them in Tags
              </option>
            ) : (
              tags.map((tag) => (
                <option key={tag.slug} value={`tag:${tag.name}`}>
                  {tag.name}
                </option>
              ))
            )}
          </optgroup>
        </select>
      </label>
      <label>
        URL / path
        <input
          value={href}
          onChange={(event) => onChange({ href: event.target.value })}
          maxLength={500}
          placeholder="/category/drinkware"
        />
      </label>
      {showActive ? (
        <label className="settings-checkbox">
          <input
            type="checkbox"
            checked={active !== false}
            onChange={(event) => onActiveChange?.(event.target.checked)}
          />
          Active
        </label>
      ) : null}
      {actions ? <div className="site-settings-row-actions">{actions}</div> : null}
      <p className="editor-help site-settings-link-help">
        Prefer a product category permalink like <code>/category/drinkware</code>. Avoid anchors
        like <code>/#categories</code>.
      </p>
    </div>
  )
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
            checkout: { ...DEFAULT_SITE_SETTINGS.checkout, ...result.checkout },
            shopFilters: { ...DEFAULT_SITE_SETTINGS.shopFilters, ...result.shopFilters },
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
        checkout: { ...DEFAULT_SITE_SETTINGS.checkout, ...saved.checkout },
        shopFilters: { ...DEFAULT_SITE_SETTINGS.shopFilters, ...saved.shopFilters },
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
      Preview storefront <ExternalLinkIcon />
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
  const { categories, tags } = useTaxonomyOptions()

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

  const addCategoryNav = (slug: string) => {
    const category = categories.find((item) => item.slug === slug)
    if (!category) return
    setData((current) =>
      current
        ? {
            ...current,
            headerNav: [
              ...current.headerNav,
              {
                label: category.label || category.name,
                href: categoryShopHref(category.slug),
                active: true,
              },
            ],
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
                <p className="editor-help">
                  Add individual product category links (recommended) or custom paths. Each category
                  opens the shop filtered to that category.
                </p>
              </div>
              <div className="admin-panel-actions">
                <label className="site-settings-quick-add">
                  <span className="visually-hidden">Quick add category</span>
                  <select
                    defaultValue=""
                    onChange={(event) => {
                      if (!event.target.value) return
                      addCategoryNav(event.target.value)
                      event.target.value = ''
                    }}
                  >
                    <option value="">+ Add category link…</option>
                    {categories.map((category) => (
                      <option key={category.slug} value={category.slug}>
                        {category.label || category.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button type="button" className="admin-secondary-button" onClick={addNav}>
                  + Add custom link
                </button>
              </div>
            </div>
            <div className="site-settings-rows">
              {data.headerNav.map((item, index) => (
                <LinkTargetFields
                  key={`nav-${index}`}
                  label={item.label}
                  href={item.href}
                  categories={categories}
                  tags={tags}
                  showActive
                  active={item.active}
                  onActiveChange={(next) => updateNav(index, { active: next })}
                  onChange={(patch) => updateNav(index, patch)}
                  actions={
                    <>
                      <button type="button" className="admin-text-button" onClick={() => moveNav(index, -1)}>
                        <ArrowUpIcon />
                      </button>
                      <button type="button" className="admin-text-button" onClick={() => moveNav(index, 1)}>
                        <ArrowDownIcon />
                      </button>
                      <button
                        type="button"
                        className="admin-text-button"
                        onClick={() => removeNav(index)}
                      >
                        Remove
                      </button>
                    </>
                  }
                />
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
  const { categories, tags } = useTaxonomyOptions()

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
                    <LinkTargetFields
                      key={`link-${columnIndex}-${linkIndex}`}
                      label={link.label}
                      href={link.href}
                      categories={categories}
                      tags={tags}
                      onChange={(patch) => updateLink(columnIndex, linkIndex, patch)}
                      actions={
                        <button
                          type="button"
                          className="admin-text-button"
                          onClick={() => removeLink(columnIndex, linkIndex)}
                        >
                          Remove
                        </button>
                      }
                    />
                  ))}
                  <div className="admin-panel-actions">
                    <label className="site-settings-quick-add">
                      <span className="visually-hidden">Add category link</span>
                      <select
                        defaultValue=""
                        onChange={(event) => {
                          const slug = event.target.value
                          if (!slug) return
                          const category = categories.find((item) => item.slug === slug)
                          if (!category) return
                          setData((current) => {
                            if (!current) return current
                            const footerColumns = current.footerColumns.map((entry, i) =>
                              i === columnIndex
                                ? {
                                    ...entry,
                                    links: [
                                      ...entry.links,
                                      {
                                        label: category.label || category.name,
                                        href: categoryShopHref(category.slug),
                                      },
                                    ],
                                  }
                                : entry,
                            )
                            return { ...current, footerColumns }
                          })
                          event.target.value = ''
                        }}
                      >
                        <option value="">+ Add category…</option>
                        {categories.map((category) => (
                          <option key={category.slug} value={category.slug}>
                            {category.label || category.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="admin-secondary-button"
                      onClick={() => addLink(columnIndex)}
                    >
                      + Add custom link
                    </button>
                  </div>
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

function ShopFiltersSection() {
  const { data, update, loading, saving, error, notice, save } = useSiteSettingsForm()

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    await save()
  }

  const filters = data?.shopFilters ?? DEFAULT_SITE_SETTINGS.shopFilters

  const setFilter = (key: keyof typeof filters, enabled: boolean) => {
    update('shopFilters', { ...filters, [key]: enabled })
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">Shop</span>
          <h2>Shop filter settings</h2>
          <p>Choose which filters customers can use on the shop and category pages.</p>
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
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={filters.categories}
                onChange={(event) => setFilter('categories', event.target.checked)}
              />
              Enable category filter
            </label>
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={filters.collections}
                onChange={(event) => setFilter('collections', event.target.checked)}
              />
              Enable collections / tag filter
            </label>
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={filters.price}
                onChange={(event) => setFilter('price', event.target.checked)}
              />
              Enable price range filter
            </label>
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={filters.attributes}
                onChange={(event) => setFilter('attributes', event.target.checked)}
              />
              Enable attribute filters (size, color, and other product attributes)
            </label>
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={filters.sale}
                onChange={(event) => setFilter('sale', event.target.checked)}
              />
              Enable sale filter
            </label>
          </div>
          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : 'Save filter settings'}
          </button>
        </form>
      )}
    </section>
  )
}

function CheckoutSettingsSection() {
  const { data, update, loading, saving, error, notice, save } = useSiteSettingsForm()

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    await save()
  }

  const checkout = { ...DEFAULT_SITE_SETTINGS.checkout, ...data?.checkout }
  const setCheckout = <K extends keyof typeof checkout>(key: K, value: (typeof checkout)[K]) => {
    update('checkout', { ...checkout, [key]: value })
  }

  return (
    <section className="settings-page">
      <div className="dashboard-section-heading">
        <div>
          <span className="dashboard-eyebrow">Shop</span>
          <h2>Checkout settings</h2>
          <p>Control guest checkout, the login message, and the shipping address headings.</p>
        </div>
      </div>
      <Feedback error={error} notice={notice} />
      {loading && <p className="admin-empty">Loading settings…</p>}
      {data && (
        <form className="dashboard-card settings-card settings-page-card" onSubmit={onSubmit}>
          <div className="settings-credentials shipping-fields">
            <label className="settings-checkbox">
              <input
                type="checkbox"
                checked={checkout.allowGuestCheckout}
                onChange={(event) => setCheckout('allowGuestCheckout', event.target.checked)}
              />
              Allow customers to check out without logging in
            </label>
            <label>
              Guest login text
              <input
                value={checkout.guestLoginText}
                maxLength={200}
                onChange={(event) => setCheckout('guestLoginText', event.target.value)}
              />
            </label>
            <label>
              Login link text
              <input
                value={checkout.loginLinkText}
                maxLength={60}
                onChange={(event) => setCheckout('loginLinkText', event.target.value)}
              />
            </label>
            <label>
              Signed-in customer text
              <input
                value={checkout.loggedInText}
                maxLength={240}
                onChange={(event) => setCheckout('loggedInText', event.target.value)}
              />
            </label>
            <label>
              Contact section title
              <input
                value={checkout.contactTitle}
                maxLength={80}
                onChange={(event) => setCheckout('contactTitle', event.target.value)}
              />
            </label>
            <label>
              Shipping address title
              <input
                value={checkout.shippingAddressTitle}
                maxLength={80}
                onChange={(event) => setCheckout('shippingAddressTitle', event.target.value)}
              />
            </label>
          </div>
          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : 'Save checkout settings'}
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
    case 'shop-filters':
      return <ShopFiltersSection />
    case 'checkout':
      return <CheckoutSettingsSection />
    case 'branding':
    default:
      return <BrandingSection />
  }
}
