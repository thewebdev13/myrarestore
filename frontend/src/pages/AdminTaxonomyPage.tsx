import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch, apiResourceUrl } from '../api'
import MediaPicker from '../components/MediaPicker'
import RichTextEditor from '../components/RichTextEditor'
import { EyeIcon, PencilIcon, TrashIcon } from '../components/Icons'
import { categoryShopHref } from '../lib/shopPaths'
import { descendantIds, flattenTaxonomyTree } from '../lib/taxonomyTree'
import '../styles/admin-manage.css'
import '../styles/admin-editor-layout.css'

type Section = 'categories' | 'tags'

type TaxonomyItem = {
  id: number
  slug: string
  name: string
  label?: string
  description?: string
  image?: string
  parentId?: number | null
  sortOrder: number
  active: boolean
  productCount?: number
}

type Draft = {
  slug: string
  name: string
  label: string
  description: string
  image: string
  parentId: number | null
  sortOrder: number
  active: boolean
}

const EMPTY_DRAFT: Draft = {
  slug: '',
  name: '',
  label: '',
  description: '',
  image: '',
  parentId: null,
  sortOrder: 0,
  active: true,
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export default function AdminTaxonomyPage({ section = 'categories' }: { section?: Section }) {
  const isCategories = section === 'categories'
  const endpoint = `/admin/${section}`
  const singular = isCategories ? 'category' : 'tag'
  const singularTitle = isCategories ? 'Category' : 'Tag'

  const [items, setItems] = useState<TaxonomyItem[]>([])
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [slugTouched, setSlugTouched] = useState(false)
  const [labelTouched, setLabelTouched] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const reset = () => {
    setDraft(EMPTY_DRAFT)
    setEditingId(null)
    setSlugTouched(false)
    setLabelTouched(false)
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    setItems([])
    setError(null)
    setNotice(null)
    setDraft(EMPTY_DRAFT)
    setEditingId(null)
    setSlugTouched(false)
    setLabelTouched(false)
    apiFetch(endpoint)
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response))
        const result = (await response.json()) as TaxonomyItem[]
        if (active) setItems(result)
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : `Could not load ${section}.`)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [endpoint, section])

  const changeName = (name: string) => {
    setDraft((current) => ({
      ...current,
      name,
      slug: editingId === null && !slugTouched ? slugify(name) : current.slug,
      label: isCategories && editingId === null && !labelTouched ? name : current.label,
    }))
  }

  const treeItems = useMemo(() => flattenTaxonomyTree(items), [items])
  const blockedParentIds = useMemo(
    () => (editingId == null ? new Set<number>() : descendantIds(items, editingId)),
    [editingId, items],
  )

  const edit = (item: TaxonomyItem) => {
    setEditingId(item.id)
    setSlugTouched(true)
    setLabelTouched(true)
    setDraft({
      slug: item.slug,
      name: item.name,
      label: item.label ?? item.name,
      description: item.description ?? '',
      image: item.image ?? '',
      parentId: item.parentId ?? null,
      sortOrder: item.sortOrder,
      active: item.active,
    })
    setError(null)
    setNotice(null)
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    const sortOrder = Math.max(0, Math.round(Number(draft.sortOrder) || 0))
    const payload = isCategories
      ? {
          slug: draft.slug.trim(),
          name: draft.name.trim(),
          label: draft.label.trim() || draft.name.trim(),
          description: draft.description.trim(),
          image: draft.image,
          parentId: draft.parentId,
          sortOrder,
          active: draft.active,
        }
      : {
          slug: draft.slug.trim(),
          name: draft.name.trim(),
          parentId: draft.parentId,
          sortOrder,
          active: draft.active,
        }
    try {
      const response = await apiFetch(
        editingId === null ? endpoint : `${endpoint}/${editingId}`,
        {
          method: editingId === null ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      )
      if (!response.ok) throw new Error(await readError(response))
      const saved = (await response.json()) as TaxonomyItem
      setItems((current) => {
        const next =
          editingId === null
            ? [...current, saved]
            : current.map((item) => (item.id === saved.id ? saved : item))
        return next.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
      })
      setNotice(editingId === null ? `${singularTitle} created.` : `${singularTitle} updated.`)
      reset()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not save ${singular}.`)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (item: TaxonomyItem) => {
    if (!window.confirm(`Delete ${singular} "${item.name}"?`)) return
    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch(`${endpoint}/${item.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response))
      setItems((current) => current.filter((entry) => entry.id !== item.id))
      if (editingId === item.id) reset()
      setNotice(`${singularTitle} deleted.`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not delete ${singular}.`)
    }
  }

  return (
    <section>
      <div className="admin-heading-row">
        <div className="dashboard-section-heading">
          <span className="dashboard-eyebrow">CATALOG</span>
          <h2>{isCategories ? 'Categories' : 'Tags'}</h2>
          <p>
            {isCategories
              ? 'Organize products into a parent/child category hierarchy.'
              : 'Create tags with optional parent/child hierarchy for filters.'}
          </p>
        </div>
        {editingId !== null && (
          <div className="admin-heading-actions">
            <button type="button" className="admin-primary-button" onClick={reset}>
              Add New {singularTitle}
            </button>
          </div>
        )}
      </div>

      {error && <div className="admin-alert" role="alert">{error}</div>}
      {notice && <div className="admin-success" role="status">{notice}</div>}

      {loading ? (
        <p className="admin-empty">Loading {section}…</p>
      ) : (
        <div className="users-layout">
          <article className="dashboard-card">
            <div className="dashboard-card-heading">
              <div>
                <span className="dashboard-eyebrow">
                  {editingId === null ? `NEW ${singular.toUpperCase()}` : `EDIT ${singular.toUpperCase()}`}
                </span>
                <h2>{editingId === null ? `Create ${singular}` : `Update ${singular}`}</h2>
              </div>
            </div>
            <form className="dashboard-home-form" onSubmit={save}>
              <div className="dashboard-field-grid">
                <label>
                  Name
                  <input
                    required
                    maxLength={120}
                    value={draft.name}
                    onChange={(event) => changeName(event.target.value)}
                  />
                </label>
                <label>
                  Slug
                  <input
                    required
                    maxLength={100}
                    pattern="[a-z0-9]+(-[a-z0-9]+)*"
                    title="Lowercase letters, numbers, and hyphens"
                    value={draft.slug}
                    onChange={(event) => {
                      setSlugTouched(true)
                      setDraft({ ...draft, slug: event.target.value })
                    }}
                  />
                </label>
                {isCategories && (
                  <label>
                    Label
                    <input
                      maxLength={150}
                      value={draft.label}
                      placeholder="Shown on the storefront"
                      onChange={(event) => {
                        setLabelTouched(true)
                        setDraft({ ...draft, label: event.target.value })
                      }}
                    />
                  </label>
                )}
                <label>
                  Parent
                  <select
                    value={draft.parentId ?? ''}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        parentId: event.target.value ? Number(event.target.value) : null,
                      })
                    }
                  >
                    <option value="">— None (top level) —</option>
                    {treeItems
                      .filter(
                        (item) =>
                          item.id !== editingId && !blockedParentIds.has(item.id),
                      )
                      .map((item) => (
                        <option key={item.id} value={item.id}>
                          {'—'.repeat(item.depth)} {item.label || item.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label>
                  Sort order
                  <input
                    type="number"
                    min={0}
                    max={10000}
                    step={1}
                    value={draft.sortOrder}
                    onChange={(event) =>
                      setDraft({ ...draft, sortOrder: Number(event.target.value) })
                    }
                  />
                </label>
                <label className="settings-checkbox">
                  <input
                    type="checkbox"
                    checked={draft.active}
                    onChange={(event) => setDraft({ ...draft, active: event.target.checked })}
                  />
                  Active
                </label>
              </div>

              {isCategories && (
                <>
                  <RichTextEditor
                    label="Description"
                    value={draft.description}
                    onChange={(description) => setDraft({ ...draft, description })}
                    placeholder="Optional category description…"
                    minHeight={120}
                  />
                  <div className="admin-media-field">
                    <MediaPicker
                      label="Category image"
                      value={draft.image}
                      onChange={(url) => setDraft((current) => ({ ...current, image: url }))}
                    />
                  </div>
                </>
              )}

              <div className="dashboard-form-actions">
                <button type="submit" className="admin-primary-button" disabled={saving}>
                  {saving ? 'Saving…' : editingId === null ? `Create ${singular}` : `Update ${singular}`}
                </button>
                {editingId !== null && (
                  <button type="button" className="admin-secondary-button" onClick={reset}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </article>

          <article className="dashboard-card users-list-card">
            <div className="dashboard-card-heading">
              <div>
                <span className="dashboard-eyebrow">ALL {section.toUpperCase()}</span>
                <h2>{isCategories ? 'Categories' : 'Tags'} <span className="admin-count">{items.length}</span></h2>
              </div>
            </div>
            {items.length === 0 ? (
              <div className="admin-empty-state">
                <p>No {section} yet.</p>
              </div>
            ) : (
              <div className="products-table-wrap">
                <table className="products-table">
                  <thead>
                    <tr>
                      <th>{singularTitle}</th>
                      <th>Slug</th>
                      <th>Products</th>
                      <th>Order</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {treeItems.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <div className="admin-table-cell-stack">
                            {isCategories && item.image && (
                              <img className="admin-image-thumb" src={apiResourceUrl(item.image)} alt="" />
                            )}
                            <div>
                              <strong className="taxonomy-tree-name">
                                {item.depth > 0 ? (
                                  <span className="taxonomy-tree-indent" aria-hidden="true">
                                    {'└'.padStart(item.depth, '·')}
                                  </span>
                                ) : null}
                                {item.name}
                              </strong>
                              {isCategories && item.label && item.label !== item.name && (
                                <small>{item.label}</small>
                              )}
                            </div>
                          </div>
                        </td>
                        <td><code>{item.slug}</code></td>
                        <td>
                          <span className="admin-count-cell">
                            {item.productCount ?? 0}
                            <small>
                              {(item.productCount ?? 0) === 1 ? 'product' : 'products'}
                            </small>
                          </span>
                        </td>
                        <td>{item.sortOrder}</td>
                        <td>
                          <span className={`admin-status-pill${item.active ? '' : ' off'}`}>
                            {item.active ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td>
                          <div className="admin-table-actions">
                            {isCategories ? (
                              <Link
                                to={categoryShopHref(item.slug)}
                                className="admin-text-button"
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`View ${singular}`}
                                title="View"
                              >
                                <EyeIcon />
                              </Link>
                            ) : (
                              <Link
                                to={`/shop?filter=${encodeURIComponent(item.name)}`}
                                className="admin-text-button"
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`View ${singular}`}
                                title="View"
                              >
                                <EyeIcon />
                              </Link>
                            )}
                            <span className="admin-table-sep" aria-hidden="true">
                              |
                            </span>
                            <button
                              type="button"
                              className="admin-text-button"
                              aria-label={`Edit ${singular}`}
                              title="Edit"
                              onClick={() => edit(item)}
                            >
                              <PencilIcon />
                            </button>
                            <span className="admin-table-sep" aria-hidden="true">
                              |
                            </span>
                            <button
                              type="button"
                              className="admin-delete-button"
                              aria-label={`Delete ${singular}`}
                              title="Delete"
                              onClick={() => void remove(item)}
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
            )}
          </article>
        </div>
      )}
    </section>
  )
}
