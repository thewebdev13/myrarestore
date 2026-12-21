import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api'
import MediaPicker from '../components/MediaPicker'
import RichTextEditor from '../components/RichTextEditor'
import { ArrowDownIcon, ArrowUpIcon, EyeIcon, PencilIcon, TrashIcon } from '../components/Icons'
import '../styles/admin-manage.css'
import '../styles/admin-editor-layout.css'

type PageSection = {
  heading: string
  body: string[]
}

type CmsPage = {
  id: number
  slug: string
  title: string
  eyebrow: string
  summary: string
  contentHtml: string
  sections: PageSection[]
  image: string
  published: boolean
  seoTitle: string
  seoDescription: string
  seoKeywords: string
  updatedAt?: string
}

type SectionDraft = {
  key: number
  heading: string
  bodyHtml: string
}

type PageDraft = {
  slug: string
  title: string
  eyebrow: string
  summary: string
  contentHtml: string
  sections: SectionDraft[]
  image: string
  published: boolean
  seoTitle: string
  seoDescription: string
  seoKeywords: string
}

const EMPTY_DRAFT: PageDraft = {
  slug: '',
  title: '',
  eyebrow: '',
  summary: '',
  contentHtml: '',
  sections: [],
  image: '',
  published: true,
  seoTitle: '',
  seoDescription: '',
  seoKeywords: '',
}

let sectionKey = 0
const nextSectionKey = () => (sectionKey += 1)

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

function toDraft(page: CmsPage): PageDraft {
  return {
    slug: page.slug,
    title: page.title,
    eyebrow: page.eyebrow ?? '',
    summary: page.summary ?? '',
    contentHtml: page.contentHtml ?? '',
    sections: (page.sections ?? []).map((section) => ({
      key: nextSectionKey(),
      heading: section.heading,
      bodyHtml: (section.body ?? []).join('\n'),
    })),
    image: page.image ?? '',
    published: page.published,
    seoTitle: page.seoTitle ?? '',
    seoDescription: page.seoDescription ?? '',
    seoKeywords: page.seoKeywords ?? '',
  }
}

export default function AdminPagesPage() {
  const [pages, setPages] = useState<CmsPage[]>([])
  const [view, setView] = useState<'list' | 'editor'>('list')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [draft, setDraft] = useState<PageDraft>(EMPTY_DRAFT)
  const [slugTouched, setSlugTouched] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    apiFetch('/admin/pages')
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response))
        const result = (await response.json()) as CmsPage[]
        if (active) setPages(result)
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load pages.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const update = <K extends keyof PageDraft>(key: K, value: PageDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  const startCreate = () => {
    setDraft(EMPTY_DRAFT)
    setEditingId(null)
    setSlugTouched(false)
    setView('editor')
    setError(null)
    setNotice(null)
  }

  const startEdit = (page: CmsPage) => {
    setDraft(toDraft(page))
    setEditingId(page.id)
    setSlugTouched(true)
    setView('editor')
    setError(null)
    setNotice(null)
  }

  const backToList = () => {
    setView('list')
    setEditingId(null)
    setDraft(EMPTY_DRAFT)
  }

  const changeTitle = (title: string) => {
    setDraft((current) => ({
      ...current,
      title,
      slug: editingId === null && !slugTouched ? slugify(title) : current.slug,
    }))
  }

  const updateSection = (key: number, changes: Partial<SectionDraft>) => {
    setDraft((current) => ({
      ...current,
      sections: current.sections.map((section) =>
        section.key === key ? { ...section, ...changes } : section,
      ),
    }))
  }

  const addSection = () => {
    setDraft((current) => ({
      ...current,
      sections: [...current.sections, { key: nextSectionKey(), heading: '', bodyHtml: '' }],
    }))
  }

  const removeSection = (key: number) => {
    setDraft((current) => ({
      ...current,
      sections: current.sections.filter((section) => section.key !== key),
    }))
  }

  const moveSection = (index: number, direction: -1 | 1) => {
    setDraft((current) => {
      const target = index + direction
      if (target < 0 || target >= current.sections.length) return current
      const sections = [...current.sections]
      ;[sections[index], sections[target]] = [sections[target], sections[index]]
      return { ...current, sections }
    })
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch(
        editingId === null ? '/admin/pages' : `/admin/pages/${editingId}`,
        {
          method: editingId === null ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            slug: draft.slug.trim(),
            title: draft.title.trim(),
            eyebrow: draft.eyebrow.trim(),
            summary: draft.summary.trim(),
            contentHtml: draft.contentHtml,
            sections: draft.sections.map((section) => ({
              heading: section.heading.trim(),
              body: section.bodyHtml.trim() ? [section.bodyHtml.trim()] : [],
            })),
            image: draft.image,
            published: draft.published,
            seoTitle: draft.seoTitle.trim(),
            seoDescription: draft.seoDescription.trim(),
            seoKeywords: draft.seoKeywords.trim(),
          }),
        },
      )
      if (!response.ok) throw new Error(await readError(response))
      const saved = (await response.json()) as CmsPage
      setPages((current) =>
        (editingId === null
          ? [...current, saved]
          : current.map((page) => (page.id === saved.id ? saved : page))
        ).sort((a, b) => a.title.localeCompare(b.title)),
      )
      setNotice(editingId === null ? 'Page created.' : 'Page updated.')
      setEditingId(saved.id)
      setDraft(toDraft(saved))
      setSlugTouched(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save page.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (page: CmsPage) => {
    if (!window.confirm(`Delete page "${page.title}"?`)) return
    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch(`/admin/pages/${page.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response))
      setPages((current) => current.filter((item) => item.id !== page.id))
      if (editingId === page.id) backToList()
      setNotice('Page deleted.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete page.')
    }
  }

  if (view === 'editor') {
    return (
      <section>
        <div className="admin-heading-row">
          <div className="dashboard-section-heading">
            <span className="dashboard-eyebrow">{editingId === null ? 'NEW PAGE' : 'EDIT PAGE'}</span>
            <h2>{editingId === null ? 'Create page' : draft.title || 'Edit page'}</h2>
            <p>Publish informational pages such as policies, FAQs and about us.</p>
          </div>
          <div className="admin-heading-actions">
            {editingId !== null && draft.slug && (
              <Link
                to={`/page/${draft.slug}`}
                target="_blank"
                rel="noreferrer"
                className="admin-secondary-button"
                style={{ display: 'inline-flex', alignItems: 'center' }}
              >
                View page
              </Link>
            )}
            <button type="button" className="admin-secondary-button" onClick={backToList}>
              Back to pages
            </button>
          </div>
        </div>

        {error && <div className="admin-alert" role="alert">{error}</div>}
        {notice && <div className="admin-success" role="status">{notice}</div>}

        <form className="dashboard-home-form" onSubmit={save}>
          <div className="wp-editor-layout">
            <div className="wp-editor-main">
              <div className="wp-panel">
                <input
                  className="wp-title-input"
                  required
                  maxLength={200}
                  value={draft.title}
                  placeholder="Add title"
                  onChange={(event) => changeTitle(event.target.value)}
                />
                <label className="wp-side-field">
                  Summary
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={draft.summary}
                    onChange={(event) => update('summary', event.target.value)}
                  />
                </label>
                <RichTextEditor
                  label="Page content"
                  value={draft.contentHtml}
                  onChange={(contentHtml) => update('contentHtml', contentHtml)}
                  placeholder="Write the main page content…"
                  minHeight={280}
                />
              </div>

              <div className="wp-panel">
                <div className="admin-heading-row" style={{ marginBottom: 12 }}>
                  <h3 className="wp-panel-title" style={{ margin: 0, border: 0, padding: 0 }}>
                    Content sections
                  </h3>
                  <button type="button" className="admin-secondary-button" onClick={addSection}>
                    Add section
                  </button>
                </div>
                <p className="editor-help" style={{ marginTop: 0 }}>
                  Optional blocks shown under the main content on the live page.
                </p>
                {draft.sections.length === 0 ? (
                  <p className="admin-empty">No sections yet. Add one for FAQ-style blocks.</p>
                ) : (
                  <div className="admin-section-editor">
                    {draft.sections.map((section, index) => (
                      <div key={section.key} className="admin-section-block">
                        <div className="admin-section-block-head">
                          <strong>Section {index + 1}</strong>
                          <div className="admin-table-actions">
                            <button
                              type="button"
                              className="admin-text-button"
                              aria-label="Move section up"
                              title="Move up"
                              disabled={index === 0}
                              onClick={() => moveSection(index, -1)}
                            >
                              <ArrowUpIcon />
                            </button>
                            <span className="admin-table-sep" aria-hidden="true">
                              |
                            </span>
                            <button
                              type="button"
                              className="admin-text-button"
                              aria-label="Move section down"
                              title="Move down"
                              disabled={index === draft.sections.length - 1}
                              onClick={() => moveSection(index, 1)}
                            >
                              <ArrowDownIcon />
                            </button>
                            <span className="admin-table-sep" aria-hidden="true">
                              |
                            </span>
                            <button
                              type="button"
                              className="admin-delete-button"
                              aria-label="Remove section"
                              title="Remove"
                              onClick={() => removeSection(section.key)}
                            >
                              <TrashIcon />
                            </button>
                          </div>
                        </div>
                        <label className="wp-side-field">
                          Heading
                          <input
                            required
                            maxLength={200}
                            value={section.heading}
                            onChange={(event) =>
                              updateSection(section.key, { heading: event.target.value })
                            }
                          />
                        </label>
                        <RichTextEditor
                          label="Section content"
                          value={section.bodyHtml}
                          onChange={(bodyHtml) => updateSection(section.key, { bodyHtml })}
                          placeholder="Write this section…"
                          minHeight={140}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <aside className="wp-editor-sidebar">
              <div className="wp-panel">
                <h3 className="wp-panel-title">Publish</h3>
                <div className="wp-status-row">
                  <span>Status</span>
                  <strong>{draft.published ? 'Published' : 'Draft'}</strong>
                </div>
                <label className="settings-checkbox" style={{ marginBottom: 12 }}>
                  <input
                    type="checkbox"
                    checked={draft.published}
                    onChange={(event) => update('published', event.target.checked)}
                  />
                  Published
                </label>
                <div className="wp-sidebar-actions">
                  <button type="submit" className="admin-primary-button" disabled={saving}>
                    {saving ? 'Saving…' : editingId === null ? 'Publish' : 'Update'}
                  </button>
                  <button type="button" className="admin-secondary-button" onClick={backToList}>
                    Cancel
                  </button>
                </div>
              </div>

              <div className="wp-panel">
                <h3 className="wp-panel-title">Page</h3>
                <label className="wp-side-field">
                  Slug / permalink
                  <input
                    required
                    maxLength={120}
                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                    title="Lowercase letters, numbers, and hyphens"
                    value={draft.slug}
                    onChange={(event) => {
                      setSlugTouched(true)
                      update('slug', event.target.value)
                    }}
                  />
                </label>
                <p className="editor-help">Live URL: /page/{draft.slug || '…'}</p>
                <label className="wp-side-field">
                  Eyebrow
                  <input
                    maxLength={80}
                    value={draft.eyebrow}
                    placeholder="e.g. Legal, Support"
                    onChange={(event) => update('eyebrow', event.target.value)}
                  />
                </label>
              </div>

              <div className="wp-panel">
                <h3 className="wp-panel-title">Featured image</h3>
                <MediaPicker
                  label="Page image"
                  value={draft.image}
                  onChange={(url) => setDraft((current) => ({ ...current, image: url }))}
                />
              </div>

              <div className="wp-panel">
                <h3 className="wp-panel-title">SEO</h3>
                <label className="wp-side-field">
                  SEO title
                  <input
                    maxLength={120}
                    value={draft.seoTitle}
                    onChange={(event) => update('seoTitle', event.target.value)}
                  />
                </label>
                <label className="wp-side-field">
                  SEO description
                  <textarea
                    rows={3}
                    maxLength={320}
                    value={draft.seoDescription}
                    onChange={(event) => update('seoDescription', event.target.value)}
                  />
                </label>
                <label className="wp-side-field">
                  Keywords
                  <input
                    maxLength={300}
                    value={draft.seoKeywords}
                    placeholder="comma, separated"
                    onChange={(event) => update('seoKeywords', event.target.value)}
                  />
                </label>
              </div>
            </aside>
          </div>
        </form>
      </section>
    )
  }

  return (
    <section>
      <div className="admin-heading-row">
        <div className="dashboard-section-heading">
          <span className="dashboard-eyebrow">CONTENT</span>
          <h2>Pages</h2>
          <p>Manage informational pages shown on your storefront.</p>
        </div>
        <div className="admin-heading-actions">
          <button type="button" className="admin-primary-button" onClick={startCreate}>
            Add New Page
          </button>
        </div>
      </div>

      {error && <div className="admin-alert" role="alert">{error}</div>}
      {notice && <div className="admin-success" role="status">{notice}</div>}

      {loading ? (
        <p className="admin-empty">Loading pages…</p>
      ) : pages.length === 0 ? (
        <div className="admin-empty-state">
          <p>No pages yet.</p>
          <button type="button" className="admin-primary-button" onClick={startCreate}>
            Create your first page
          </button>
        </div>
      ) : (
        <article className="dashboard-card">
          <div className="products-table-wrap">
            <table className="products-table">
              <thead>
                <tr>
                  <th>Page</th>
                  <th>Slug</th>
                  <th>Status</th>
                  <th>Updated</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pages.map((page) => (
                  <tr key={page.id}>
                    <td>
                      <strong>{page.title}</strong>
                      {page.eyebrow && <small style={{ display: 'block', color: '#73737c' }}>{page.eyebrow}</small>}
                    </td>
                    <td><code>/page/{page.slug}</code></td>
                    <td>
                      <span className={`admin-status-pill${page.published ? '' : ' off'}`}>
                        {page.published ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td>
                      {page.updatedAt ? new Date(page.updatedAt).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td>
                      <div className="admin-table-actions">
                        <button
                          type="button"
                          className="admin-text-button"
                          aria-label="Edit page"
                          title="Edit"
                          onClick={() => startEdit(page)}
                        >
                          <PencilIcon />
                        </button>
                        <span className="admin-table-sep" aria-hidden="true">
                          |
                        </span>
                        <Link
                          to={`/page/${page.slug}`}
                          target="_blank"
                          rel="noreferrer"
                          className="admin-text-button"
                          aria-label="View page"
                          title="View"
                        >
                          <EyeIcon />
                        </Link>
                        <span className="admin-table-sep" aria-hidden="true">
                          |
                        </span>
                        <button
                          type="button"
                          className="admin-delete-button"
                          aria-label="Delete page"
                          title="Delete"
                          onClick={() => void remove(page)}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}
    </section>
  )
}
