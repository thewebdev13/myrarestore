import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../api'
import { apiResourceUrl } from '../api'
import MediaPicker from '../components/MediaPicker'
import { products as starterProducts, type Product } from '../data/home'
import { useProductCatalog } from '../context/ProductCatalogContext'
import '../styles/admin.css'

const EMPTY_PRODUCT: Product = {
  slug: '',
  name: '',
  price: 0,
  mrp: 0,
  bg: 'c-cream',
  image: '',
  tags: [],
  category: '',
  categoryLabel: '',
  description: '',
  colors: [],
  details: [],
  shipping: [],
  shippingWeightGrams: 500,
  shippingLengthCm: 20,
  shippingWidthCm: 15,
  shippingHeightCm: 10,
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function listToLines(values: string[]) {
  return values.join('\n')
}

function linesToList(value: string) {
  return value.split('\n').map((item) => item.trim()).filter(Boolean)
}

function colorsToLines(colors: Product['colors']) {
  return colors.map((color) => `${color.name}|${color.hex}`).join('\n')
}

function linesToColors(value: string): Product['colors'] {
  return linesToList(value).map((line) => {
    const [name = '', hex = ''] = line.split('|')
    return { name: name.trim(), hex: hex.trim() }
  })
}

export default function AdminProductsPage({
  onLogout,
  embedded = false,
}: {
  onLogout: () => Promise<void>
  embedded?: boolean
}) {
  const { products, setProducts, refreshProducts } = useProductCatalog()
  const [draft, setDraft] = useState<Product>(EMPTY_PRODUCT)
  const [editingSlug, setEditingSlug] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const loadProducts = useCallback(async () => {
    try {
      let response = await apiFetch('/products')
      if (!response.ok) throw new Error(await readError(response))
      let catalog = (await response.json()) as Product[]

      if (catalog.length === 0) {
        const seedResponse = await apiFetch('/admin/products/seed', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(starterProducts),
        })
        if (!seedResponse.ok && seedResponse.status !== 409) {
          throw new Error(await readError(seedResponse))
        }
        response = await apiFetch('/products')
        if (!response.ok) throw new Error(await readError(response))
        catalog = (await response.json()) as Product[]
      }

      setProducts(catalog)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load products.')
    } finally {
      setLoading(false)
    }
  }, [setProducts])

  useEffect(() => {
    void loadProducts()
  }, [loadProducts])

  const resetForm = () => {
    setDraft(EMPTY_PRODUCT)
    setEditingSlug(null)
    setNotice(null)
  }

  const editProduct = (product: Product) => {
    setDraft(product)
    setEditingSlug(product.slug)
    setNotice(null)
    setError(null)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const updateText = (key: 'tags' | 'details' | 'shipping' | 'colors', value: string) => {
    setDraft((current) => ({
      ...current,
      [key]:
        key === 'colors'
          ? linesToColors(value)
          : linesToList(value),
    }))
  }

  const saveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)

    try {
      const response = await apiFetch(
        editingSlug
          ? `/admin/products/${encodeURIComponent(editingSlug)}`
          : '/admin/products',
        {
          method: editingSlug ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(draft),
        },
      )
      if (!response.ok) throw new Error(await readError(response))
      const savedProduct = (await response.json()) as Product
      await refreshProducts()
      setProducts((current) => {
        const next = current.filter(
          (product) => product.slug !== editingSlug && product.slug !== savedProduct.slug,
        )
        return [savedProduct, ...next]
      })
      setNotice(editingSlug ? 'Product updated.' : 'Product created.')
      setDraft(EMPTY_PRODUCT)
      setEditingSlug(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save product.')
    } finally {
      setSaving(false)
    }
  }

  const deleteProduct = async (product: Product) => {
    if (!window.confirm(`Delete "${product.name}"? This cannot be undone.`)) return

    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch(`/admin/products/${encodeURIComponent(product.slug)}`, {
        method: 'DELETE',
      })
      if (!response.ok) throw new Error(await readError(response))
      setProducts((current) => current.filter((item) => item.slug !== product.slug))
      if (editingSlug === product.slug) resetForm()
      setNotice('Product deleted.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete product.')
    }
  }

  const refreshCatalog = async () => {
    setLoading(true)
    await loadProducts()
  }

  const logout = async () => {
    setError(null)
    try {
      await onLogout()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign out.')
    }
  }

  const content = (
    <>
      {error && <div className="admin-alert" role="alert">{error}</div>}
      {notice && <div className="admin-success" role="status">{notice}</div>}

      <div className={`admin-layout${embedded ? ' admin-layout-embedded' : ''}`}>
        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-kicker">{editingSlug ? 'EDIT PRODUCT' : 'NEW LISTING'}</span>
              <h2>{editingSlug ? 'Update product' : 'Create product'}</h2>
            </div>
            {editingSlug && (
              <button type="button" className="admin-text-button" onClick={resetForm}>
                Cancel edit
              </button>
            )}
          </div>

          <form className="admin-form" onSubmit={saveProduct}>
            <div className="admin-field-grid">
              <label>
                Product name
                <input
                  required
                  maxLength={200}
                  value={draft.name}
                  onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                />
              </label>
              <label>
                URL slug
                <input
                  required
                  maxLength={120}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  placeholder="rare-product-name"
                  value={draft.slug}
                  onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
                />
              </label>
              <label>
                Price (₹)
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={draft.price || ''}
                  onChange={(event) => setDraft({ ...draft, price: Number(event.target.value) })}
                />
              </label>
              <label>
                MRP (₹)
                <input
                  required
                  type="number"
                  min={draft.price}
                  step="0.01"
                  value={draft.mrp || ''}
                  onChange={(event) => setDraft({ ...draft, mrp: Number(event.target.value) })}
                />
              </label>
              <label>
                Category
                <input
                  required
                  maxLength={100}
                  value={draft.category}
                  onChange={(event) => setDraft({ ...draft, category: event.target.value })}
                />
              </label>
              <label>
                Category label
                <input
                  required
                  maxLength={150}
                  value={draft.categoryLabel}
                  onChange={(event) => setDraft({ ...draft, categoryLabel: event.target.value })}
                />
              </label>
              <div className="admin-media-field">
                <MediaPicker
                  label="Product image"
                  value={draft.image}
                  onChange={(image) => setDraft({ ...draft, image })}
                />
              </div>
              <label>
                Image background class
                <input
                  required
                  maxLength={40}
                  value={draft.bg}
                  onChange={(event) => setDraft({ ...draft, bg: event.target.value })}
                />
              </label>
              <label>
                Package weight (grams)
                <input
                  required
                  type="number"
                  min="1"
                  value={draft.shippingWeightGrams ?? 500}
                  onChange={(event) =>
                    setDraft({
                      ...draft,
                      shippingWeightGrams: Number(event.target.value),
                    })
                  }
                />
              </label>
              <label>
                Package length (cm)
                <input
                  required
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={draft.shippingLengthCm ?? 20}
                  onChange={(event) =>
                    setDraft({ ...draft, shippingLengthCm: Number(event.target.value) })
                  }
                />
              </label>
              <label>
                Package width (cm)
                <input
                  required
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={draft.shippingWidthCm ?? 15}
                  onChange={(event) =>
                    setDraft({ ...draft, shippingWidthCm: Number(event.target.value) })
                  }
                />
              </label>
              <label>
                Package height (cm)
                <input
                  required
                  type="number"
                  min="0.1"
                  step="0.1"
                  value={draft.shippingHeightCm ?? 10}
                  onChange={(event) =>
                    setDraft({ ...draft, shippingHeightCm: Number(event.target.value) })
                  }
                />
              </label>
            </div>

            <label>
              Description
              <textarea
                required
                maxLength={2000}
                rows={3}
                value={draft.description}
                onChange={(event) => setDraft({ ...draft, description: event.target.value })}
              />
            </label>

            <div className="admin-field-grid">
              <label>
                Tags <span>One per line</span>
                <textarea
                  rows={4}
                  value={listToLines(draft.tags)}
                  onChange={(event) => updateText('tags', event.target.value)}
                />
              </label>
              <label>
                Colors <span>One per line: Name|#hex</span>
                <textarea
                  rows={4}
                  value={colorsToLines(draft.colors)}
                  onChange={(event) => updateText('colors', event.target.value)}
                />
              </label>
              <label>
                Product details <span>One per line</span>
                <textarea
                  rows={4}
                  value={listToLines(draft.details)}
                  onChange={(event) => updateText('details', event.target.value)}
                />
              </label>
              <label>
                Shipping and returns <span>One per line</span>
                <textarea
                  rows={4}
                  value={listToLines(draft.shipping)}
                  onChange={(event) => updateText('shipping', event.target.value)}
                />
              </label>
            </div>

            <div className="admin-form-actions">
              <button type="submit" className="admin-primary-button" disabled={saving}>
                {saving ? 'Saving…' : editingSlug ? 'Save changes' : 'Create product'}
              </button>
              {editingSlug && (
                <button type="button" className="admin-secondary-button" onClick={resetForm}>
                  Cancel
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="admin-panel">
          <div className="admin-panel-heading">
            <div>
              <span className="admin-kicker">CATALOG</span>
              <h2>Products <span className="admin-count">{products.length}</span></h2>
            </div>
            <button
              type="button"
              className="admin-text-button"
              onClick={() => void refreshCatalog()}
            >
              Refresh
            </button>
          </div>

          {loading ? (
            <p className="admin-empty">Loading catalog…</p>
          ) : products.length === 0 ? (
            <p className="admin-empty">No products yet. Create your first listing.</p>
          ) : (
            <div className="admin-product-list">
              {products.map((product) => (
                <article className="admin-product" key={product.slug}>
                  <img src={apiResourceUrl(product.image)} alt="" />
                  <div className="admin-product-copy">
                    <strong>{product.name}</strong>
                    <span>{product.category} · ₹{product.price.toLocaleString('en-IN')}</span>
                  </div>
                  <button
                    type="button"
                    className="admin-text-button"
                    onClick={() => editProduct(product)}
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    className="admin-delete-button"
                    aria-label={`Delete ${product.name}`}
                    onClick={() => void deleteProduct(product)}
                  >
                    Delete
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  )

  if (embedded) return content

  return (
    <main className="admin-shell">
      <header className="admin-topbar">
        <div>
          <span className="admin-kicker">MY RARE STORE</span>
          <h1>Product dashboard</h1>
        </div>
        <div className="admin-topbar-actions">
          <Link to="/" className="admin-back">← Back to storefront</Link>
          <button type="button" className="admin-secondary-button" onClick={() => void logout()}>
            Sign out
          </button>
        </div>
      </header>
      <div className="admin-warning" role="note">
        Admin changes are protected by a signed, HttpOnly session cookie. Sessions expire after
        one hour.
      </div>
      {content}
    </main>
  )
}
