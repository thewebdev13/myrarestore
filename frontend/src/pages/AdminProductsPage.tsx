import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch, apiResourceUrl } from '../api'
import MediaPicker from '../components/MediaPicker'
import { products as starterProducts, type Product, type ProductVariant } from '../data/home'
import { useProductCatalog } from '../context/ProductCatalogContext'
import { COLOR_PRESETS, normalizeHex } from '../lib/colorPresets'
import '../styles/admin.css'

const EMPTY_VARIANT = (): ProductVariant => ({
  id: `var_${Date.now().toString(36)}`,
  sku: '',
  size: '',
  color: '',
  colorHex: '#000000',
  price: 0,
  mrp: 0,
  stock: 0,
  image: '',
  allowBackorder: false,
})

type TaxonomyCategory = {
  id: number
  slug: string
  name: string
  label: string
  active: boolean
}

type TaxonomyTag = {
  id: number
  slug: string
  name: string
  active: boolean
}

const EMPTY_PRODUCT: Product = {
  slug: '',
  name: '',
  price: 0,
  mrp: 0,
  bg: 'c-cream',
  image: '',
  gallery: [],
  tags: [],
  category: '',
  categoryLabel: '',
  categories: [],
  description: '',
  colors: [],
  variants: [],
  details: [],
  shipping: [],
  shippingWeightGrams: 500,
  shippingLengthCm: 20,
  shippingWidthCm: 15,
  shippingHeightCm: 10,
  seoTitle: '',
  seoDescription: '',
  seoKeywords: '',
  canonicalUrl: '',
  ogTitle: '',
  ogDescription: '',
  ogImage: '',
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function listToLines(values: string[]) {
  return values.join('\n')
}

function linesToList(value: string) {
  return value
    .split('\n')
    .map((item) => item.trim())
    .filter(Boolean)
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

function normalizeProduct(product: Product): Product {
  const categories =
    product.categories && product.categories.length > 0
      ? product.categories
      : product.category
        ? [product.category]
        : []
  return {
    ...EMPTY_PRODUCT,
    ...product,
    bg: product.bg || 'c-cream',
    gallery: product.gallery ?? [],
    categories,
    variants: (product.variants ?? []).map((variant) => ({
      ...EMPTY_VARIANT(),
      ...variant,
      allowBackorder: Boolean(variant.allowBackorder),
    })),
    seoTitle: product.seoTitle ?? '',
    seoDescription: product.seoDescription ?? '',
    seoKeywords: product.seoKeywords ?? '',
    canonicalUrl: product.canonicalUrl ?? '',
    ogTitle: product.ogTitle ?? '',
    ogDescription: product.ogDescription ?? '',
    ogImage: product.ogImage ?? '',
  }
}

function selectedCategorySlugs(draft: Product, taxonomy: TaxonomyCategory[]) {
  const selected = new Set(
    (draft.categories ?? [])
      .map((value) => value.trim())
      .filter(Boolean),
  )
  if (draft.category) selected.add(draft.category)
  return taxonomy.filter(
    (item) =>
      selected.has(item.slug) ||
      selected.has(item.name) ||
      selected.has(item.label),
  )
}

export default function AdminProductsPage({
  onLogout,
  embedded = false,
  view = 'list',
  editingSlug = null,
  onEditProduct,
  onCreateProduct,
  onBackToList,
  onSaved,
}: {
  onLogout: () => Promise<void>
  embedded?: boolean
  view?: 'list' | 'editor'
  editingSlug?: string | null
  onEditProduct?: (slug: string) => void
  onCreateProduct?: () => void
  onBackToList?: () => void
  onSaved?: () => void
}) {
  const { products, setProducts, refreshProducts } = useProductCatalog()
  const [draft, setDraft] = useState<Product>(EMPTY_PRODUCT)
  const [activeSlug, setActiveSlug] = useState<string | null>(null)
  const [expandedVariantId, setExpandedVariantId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [taxonomyCategories, setTaxonomyCategories] = useState<TaxonomyCategory[]>([])
  const [taxonomyTags, setTaxonomyTags] = useState<TaxonomyTag[]>([])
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

  useEffect(() => {
    Promise.all([apiFetch('/categories'), apiFetch('/tags')])
      .then(async ([categoriesResponse, tagsResponse]) => {
        if (categoriesResponse.ok) {
          setTaxonomyCategories((await categoriesResponse.json()) as TaxonomyCategory[])
        }
        if (tagsResponse.ok) {
          setTaxonomyTags((await tagsResponse.json()) as TaxonomyTag[])
        }
      })
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (view !== 'editor') return
    if (editingSlug) {
      const product = products.find((item) => item.slug === editingSlug)
      if (product) {
        setDraft(normalizeProduct(product))
        setActiveSlug(product.slug)
      }
    } else {
      setDraft(EMPTY_PRODUCT)
      setActiveSlug(null)
    }
    setExpandedVariantId(null)
    setNotice(null)
    setError(null)
  }, [view, editingSlug, products])

  const resetForm = () => {
    setDraft(EMPTY_PRODUCT)
    setActiveSlug(null)
    setExpandedVariantId(null)
    setNotice(null)
    onBackToList?.()
  }

  const updateText = (key: 'tags' | 'details' | 'shipping' | 'colors', value: string) => {
    setDraft((current) => ({
      ...current,
      [key]: key === 'colors' ? linesToColors(value) : linesToList(value),
    }))
  }

  const updateVariant = (index: number, patch: Partial<ProductVariant>) => {
    setDraft((current) => {
      const variants = [...(current.variants ?? [])]
      variants[index] = { ...variants[index], ...patch }
      return { ...current, variants }
    })
  }

  const addVariant = () => {
    const next = EMPTY_VARIANT()
    setDraft((current) => ({
      ...current,
      variants: [...(current.variants ?? []), next],
    }))
    setExpandedVariantId(next.id)
  }

  const removeVariant = (index: number) => {
    const removed = draft.variants?.[index]
    if (removed && expandedVariantId === removed.id) setExpandedVariantId(null)
    setDraft((current) => ({
      ...current,
      variants: (current.variants ?? []).filter((_, i) => i !== index),
    }))
  }

  const variantTitle = (variant: ProductVariant, index: number) => {
    const label = [variant.size, variant.color].filter(Boolean).join(' / ')
    if (label) return label
    if (variant.sku) return `SKU ${variant.sku}`
    return `Variant ${index + 1}`
  }

  const removeGalleryImage = (index: number) => {
    setDraft((current) => ({
      ...current,
      gallery: (current.gallery ?? []).filter((_, i) => i !== index),
    }))
  }

  const saveProduct = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)

    const chosen = selectedCategorySlugs(draft, taxonomyCategories)
    if (chosen.length === 0 && taxonomyCategories.length > 0) {
      setError('Select at least one category.')
      setSaving(false)
      return
    }
    const categorySlugs = chosen.map((item) => item.slug)
    const primary = chosen[0]
    const payload: Product = {
      ...draft,
      bg: draft.bg || 'c-cream',
      gallery: draft.gallery ?? [],
      variants: draft.variants ?? [],
      categories: categorySlugs.length > 0 ? categorySlugs : draft.categories ?? [],
      category: primary?.name || draft.category,
      categoryLabel: primary?.label || primary?.name || draft.categoryLabel,
    }

    try {
      const response = await apiFetch(
        activeSlug
          ? `/admin/products/${encodeURIComponent(activeSlug)}`
          : '/admin/products',
        {
          method: activeSlug ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      )
      if (!response.ok) throw new Error(await readError(response))
      const savedProduct = (await response.json()) as Product
      await refreshProducts()
      setProducts((current) => {
        const next = current.filter(
          (product) => product.slug !== activeSlug && product.slug !== savedProduct.slug,
        )
        return [savedProduct, ...next]
      })
      setNotice(activeSlug ? 'Product updated.' : 'Product created.')
      onSaved?.()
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
      if (activeSlug === product.slug) resetForm()
      setNotice('Product deleted.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete product.')
    }
  }

  const logout = async () => {
    setError(null)
    try {
      await onLogout()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not sign out.')
    }
  }

  const listView = (
    <section className="admin-panel products-list-panel">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-kicker">CATALOG</span>
          <h2>
            All products <span className="admin-count">{products.length}</span>
          </h2>
          <p className="admin-panel-sub">Manage your storefront listings.</p>
        </div>
        <div className="admin-panel-actions">
          <button
            type="button"
            className="admin-text-button"
            onClick={() => {
              setLoading(true)
              void loadProducts()
            }}
          >
            Refresh
          </button>
          <button
            type="button"
            className="admin-primary-button"
            onClick={() => onCreateProduct?.()}
          >
            Add New Product
          </button>
        </div>
      </div>

      {loading ? (
        <p className="admin-empty">Loading catalog…</p>
      ) : products.length === 0 ? (
        <div className="admin-empty-state">
          <p>No products yet.</p>
          <button
            type="button"
            className="admin-primary-button"
            onClick={() => onCreateProduct?.()}
          >
            Create your first product
          </button>
        </div>
      ) : (
        <div className="products-table-wrap">
          <table className="products-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Price</th>
                <th>Variants</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.slug}>
                  <td>
                    <div className="products-table-product">
                      <img src={apiResourceUrl(product.image)} alt="" />
                      <div>
                        <strong>{product.name}</strong>
                        <small>{product.slug}</small>
                      </div>
                    </div>
                  </td>
                  <td>{product.categoryLabel || product.category}</td>
                  <td>₹{product.price.toLocaleString('en-IN')}</td>
                  <td>{product.variants?.length ?? 0}</td>
                  <td>
                    <div className="products-table-actions">
                      <button
                        type="button"
                        className="admin-text-button"
                        onClick={() => onEditProduct?.(product.slug)}
                      >
                        Edit
                      </button>
                      <Link
                        to={`/product/${product.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="admin-text-button"
                      >
                        View
                      </Link>
                      <button
                        type="button"
                        className="admin-delete-button"
                        onClick={() => void deleteProduct(product)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )

  const editorView = (
    <section className="admin-panel products-editor-panel">
      <div className="admin-panel-heading">
        <div>
          <span className="admin-kicker">{activeSlug ? 'EDIT PRODUCT' : 'NEW PRODUCT'}</span>
          <h2>{activeSlug ? 'Update product' : 'Add new product'}</h2>
          <p className="admin-panel-sub">
            Cover image, gallery, variants, and SEO for this listing.
          </p>
        </div>
        <button type="button" className="admin-secondary-button" onClick={resetForm}>
          ← All products
        </button>
      </div>

      <form className="admin-form product-editor-form" onSubmit={saveProduct}>
        <fieldset className="editor-fieldset">
          <legend>Basic details</legend>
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
              Regular price (₹)
              <input
                required
                type="number"
                min={draft.price || 0.01}
                step="0.01"
                value={draft.mrp || ''}
                onChange={(event) => setDraft({ ...draft, mrp: Number(event.target.value) })}
              />
              <span>Compare-at / full price shown struck through when on sale</span>
            </label>
            <label>
              Sale price (₹)
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={draft.price || ''}
                onChange={(event) => setDraft({ ...draft, price: Number(event.target.value) })}
              />
              <span>The price customers pay at checkout</span>
            </label>
            <div className="full-span product-taxonomy-block">
              <div className="product-taxonomy-head">
                <strong>Categories</strong>
                <span>Select one or more categories for this product</span>
              </div>
              {taxonomyCategories.length > 0 ? (
                <div className="product-multi-select">
                  {taxonomyCategories.map((item) => {
                    const checked =
                      (draft.categories ?? []).includes(item.slug) ||
                      (draft.categories ?? []).includes(item.name) ||
                      draft.category === item.name
                    return (
                      <label key={item.id} className={`product-chip${checked ? ' on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => {
                            const current = new Set(draft.categories ?? [])
                            if (event.target.checked) current.add(item.slug)
                            else {
                              current.delete(item.slug)
                              current.delete(item.name)
                            }
                            const next = [...current]
                            const primary = taxonomyCategories.find(
                              (cat) => next.includes(cat.slug) || next.includes(cat.name),
                            )
                            setDraft({
                              ...draft,
                              categories: next,
                              category: primary?.name || '',
                              categoryLabel: primary?.label || primary?.name || '',
                            })
                          }}
                        />
                        {item.label || item.name}
                      </label>
                    )
                  })}
                </div>
              ) : (
                <p className="editor-help">
                  No categories yet. Create them under Products → Categories first.
                </p>
              )}
            </div>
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
        </fieldset>

        <fieldset className="editor-fieldset">
          <legend>Images</legend>
          <div className="admin-media-field">
            <MediaPicker
              label="Cover image"
              value={draft.image}
              onChange={(image) => setDraft({ ...draft, image })}
            />
          </div>
          <div className="gallery-manager">
            <div className="gallery-manager-head">
              <strong>Product gallery</strong>
              <span>Select multiple images from the media library</span>
            </div>
            <MediaPicker
              label="Gallery images"
              multiple
              selected={draft.gallery ?? []}
              max={20}
              onChangeMany={(urls) =>
                setDraft((current) => ({
                  ...current,
                  gallery: Array.from(new Set(urls)),
                }))
              }
            />
            {(draft.gallery ?? []).length > 0 && (
              <div className="gallery-grid">
                {(draft.gallery ?? []).map((image, index) => (
                  <article key={`${image}-${index}`} className="gallery-item">
                    <img src={apiResourceUrl(image)} alt="" />
                    <button
                      type="button"
                      className="admin-delete-button"
                      onClick={() => removeGalleryImage(index)}
                    >
                      Remove
                    </button>
                  </article>
                ))}
              </div>
            )}
          </div>
        </fieldset>

        <fieldset className="editor-fieldset">
          <legend>Variants &amp; inventory</legend>
          <p className="editor-help">
            Add size, colour, pricing, stock, and optional images per variant. Leave empty for a
            simple single-price product.
          </p>
          <div className="variant-list">
            {(draft.variants ?? []).map((variant, index) => {
              const open = expandedVariantId === variant.id
              return (
                <div
                  className={`variant-card${open ? ' is-open' : ''}`}
                  key={variant.id}
                >
                  <div className="variant-card-summary">
                    <div className="variant-card-summary-main">
                      {variant.image ? (
                        <img
                          className="variant-card-thumb"
                          src={apiResourceUrl(variant.image)}
                          alt=""
                        />
                      ) : (
                        <span className="variant-card-thumb placeholder" aria-hidden="true" />
                      )}
                      <div>
                        <strong>{variantTitle(variant, index)}</strong>
                        <small>
                          ₹{Number(variant.price || 0).toLocaleString('en-IN')}
                          {' · '}
                          Stock {variant.stock ?? 0}
                          {variant.allowBackorder ? ' · Backorder on' : ''}
                          {variant.sku ? ` · ${variant.sku}` : ''}
                        </small>
                      </div>
                    </div>
                    <div className="variant-card-actions">
                      <button
                        type="button"
                        className="admin-secondary-button"
                        onClick={() =>
                          setExpandedVariantId((current) =>
                            current === variant.id ? null : variant.id,
                          )
                        }
                      >
                        {open ? 'Close' : 'Edit'}
                      </button>
                      <button
                        type="button"
                        className="admin-delete-button"
                        onClick={() => {
                          if (
                            window.confirm(
                              `Remove “${variantTitle(variant, index)}” from this product?`,
                            )
                          ) {
                            removeVariant(index)
                          }
                        }}
                      >
                        Remove
                      </button>
                    </div>
                  </div>

                  {open ? (
                    <div className="variant-card-body">
                      <div className="variant-row">
                        <label>
                          SKU
                          <input
                            value={variant.sku ?? ''}
                            onChange={(event) =>
                              updateVariant(index, { sku: event.target.value })
                            }
                          />
                        </label>
                        <label>
                          Size
                          <input
                            value={variant.size ?? ''}
                            onChange={(event) =>
                              updateVariant(index, { size: event.target.value })
                            }
                          />
                        </label>
                        <div className="variant-color-field">
                          <span className="variant-color-label">Colour</span>
                          <div className="variant-color-controls">
                            <label>
                              Name
                              <input
                                value={variant.color ?? ''}
                                onChange={(event) =>
                                  updateVariant(index, { color: event.target.value })
                                }
                                placeholder="e.g. Midnight Blue"
                              />
                            </label>
                            <label>
                              Hex
                              <span className="variant-hex-input">
                                <input
                                  type="color"
                                  className="variant-color-swatch-input"
                                  value={
                                    /^#[0-9A-Fa-f]{6}$/.test(variant.colorHex || '')
                                      ? variant.colorHex!
                                      : '#000000'
                                  }
                                  onChange={(event) => {
                                    const hex = normalizeHex(event.target.value)
                                    const preset = COLOR_PRESETS.find(
                                      (item) => item.hex.toUpperCase() === hex,
                                    )
                                    updateVariant(index, {
                                      colorHex: hex,
                                      ...(preset && !variant.color
                                        ? { color: preset.name }
                                        : {}),
                                    })
                                  }}
                                  aria-label="Pick colour"
                                />
                                <input
                                  value={variant.colorHex ?? ''}
                                  onChange={(event) =>
                                    updateVariant(index, {
                                      colorHex: normalizeHex(event.target.value) || event.target.value,
                                    })
                                  }
                                  onBlur={(event) =>
                                    updateVariant(index, {
                                      colorHex: normalizeHex(event.target.value) || '#000000',
                                    })
                                  }
                                  placeholder="#000000"
                                  maxLength={7}
                                />
                              </span>
                            </label>
                          </div>
                          <div className="variant-color-presets" role="listbox" aria-label="Colour options">
                            {COLOR_PRESETS.map((preset) => {
                              const selected =
                                normalizeHex(variant.colorHex || '') === preset.hex.toUpperCase()
                              return (
                                <button
                                  key={preset.hex}
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  title={`${preset.name} (${preset.hex})`}
                                  className={`variant-color-preset${selected ? ' is-selected' : ''}`}
                                  style={{ background: preset.hex }}
                                  onClick={() =>
                                    updateVariant(index, {
                                      color: preset.name,
                                      colorHex: preset.hex,
                                    })
                                  }
                                >
                                  <span className="visually-hidden">{preset.name}</span>
                                </button>
                              )
                            })}
                          </div>
                          <p className="editor-help">
                            Click a colour option, use the picker, or type any custom hex (e.g. #A1B2C3).
                          </p>
                        </div>
                        <label>
                          Regular price
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={variant.mrp || ''}
                            onChange={(event) =>
                              updateVariant(index, { mrp: Number(event.target.value) })
                            }
                          />
                        </label>
                        <label>
                          Sale price
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={variant.price || ''}
                            onChange={(event) =>
                              updateVariant(index, { price: Number(event.target.value) })
                            }
                          />
                        </label>
                        <label>
                          Stock qty
                          <input
                            type="number"
                            min="0"
                            value={variant.stock ?? 0}
                            onChange={(event) =>
                              updateVariant(index, { stock: Number(event.target.value) })
                            }
                          />
                        </label>
                        <label className="settings-checkbox variant-backorder">
                          <input
                            type="checkbox"
                            checked={Boolean(variant.allowBackorder)}
                            onChange={(event) =>
                              updateVariant(index, { allowBackorder: event.target.checked })
                            }
                          />
                          Allow backorders
                        </label>
                      </div>
                      <div className="variant-image-row">
                        <MediaPicker
                          label="Variant image"
                          value={variant.image ?? ''}
                          onChange={(image) => updateVariant(index, { image })}
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
          <button type="button" className="admin-secondary-button" onClick={addVariant}>
            + Add variant
          </button>
        </fieldset>

        <fieldset className="editor-fieldset">
          <legend>Details &amp; shipping</legend>
          <div className="admin-field-grid">
            <label>
              Package weight (grams)
              <input
                required
                type="number"
                min="1"
                value={draft.shippingWeightGrams ?? 500}
                onChange={(event) =>
                  setDraft({ ...draft, shippingWeightGrams: Number(event.target.value) })
                }
              />
            </label>
            <label>
              Length (cm)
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
              Width (cm)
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
              Height (cm)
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
            <div className="full-span product-taxonomy-block">
              <div className="product-taxonomy-head">
                <strong>Product tags</strong>
                <span>Help customers discover this product in filters and collections</span>
              </div>
              {taxonomyTags.length > 0 ? (
                <div className="product-multi-select">
                  {taxonomyTags.map((item) => {
                    const checked = draft.tags.includes(item.name)
                    return (
                      <label key={item.id} className={`product-chip${checked ? ' on' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(event) => {
                            setDraft({
                              ...draft,
                              tags: event.target.checked
                                ? [...draft.tags, item.name]
                                : draft.tags.filter((tag) => tag !== item.name),
                            })
                          }}
                        />
                        {item.name}
                      </label>
                    )
                  })}
                </div>
              ) : (
                <p className="editor-help">
                  No tags yet. Create them under Products → Tags, or enter custom tags below.
                </p>
              )}
              {taxonomyTags.length === 0 && (
                <label>
                  Custom tags <span>One per line</span>
                  <textarea
                    rows={3}
                    value={listToLines(draft.tags)}
                    onChange={(event) => updateText('tags', event.target.value)}
                  />
                </label>
              )}
            </div>
            <label>
              Color inspiration <span>Name|#hex</span>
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
        </fieldset>

        <fieldset className="editor-fieldset">
          <legend>SEO</legend>
          <div className="admin-field-grid">
            <label>
              SEO title
              <input
                maxLength={70}
                value={draft.seoTitle ?? ''}
                onChange={(event) => setDraft({ ...draft, seoTitle: event.target.value })}
                placeholder={draft.name || 'Product title'}
              />
            </label>
            <label>
              Meta keywords
              <input
                maxLength={300}
                value={draft.seoKeywords ?? ''}
                onChange={(event) => setDraft({ ...draft, seoKeywords: event.target.value })}
              />
            </label>
            <label className="full-span">
              Meta description
              <textarea
                maxLength={320}
                rows={3}
                value={draft.seoDescription ?? ''}
                onChange={(event) => setDraft({ ...draft, seoDescription: event.target.value })}
              />
            </label>
            <label>
              Canonical URL
              <input
                maxLength={500}
                value={draft.canonicalUrl ?? ''}
                onChange={(event) => setDraft({ ...draft, canonicalUrl: event.target.value })}
                placeholder="https://…"
              />
            </label>
            <label>
              OG title
              <input
                maxLength={100}
                value={draft.ogTitle ?? ''}
                onChange={(event) => setDraft({ ...draft, ogTitle: event.target.value })}
              />
            </label>
            <label className="full-span">
              OG description
              <textarea
                maxLength={320}
                rows={2}
                value={draft.ogDescription ?? ''}
                onChange={(event) => setDraft({ ...draft, ogDescription: event.target.value })}
              />
            </label>
            <div className="admin-media-field">
              <MediaPicker
                label="OG image"
                value={draft.ogImage ?? ''}
                onChange={(ogImage) => setDraft({ ...draft, ogImage })}
              />
            </div>
          </div>
        </fieldset>

        <div className="admin-form-actions">
          <button type="submit" className="admin-primary-button" disabled={saving}>
            {saving ? 'Saving…' : activeSlug ? 'Save changes' : 'Publish product'}
          </button>
          <button type="button" className="admin-secondary-button" onClick={resetForm}>
            Cancel
          </button>
        </div>
      </form>
    </section>
  )

  const content = (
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
      <div className={`admin-layout${embedded ? ' admin-layout-embedded' : ''} products-workspace`}>
        {view === 'list' ? listView : editorView}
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
          <Link to="/" className="admin-back">
            ← Back to storefront
          </Link>
          <button type="button" className="admin-secondary-button" onClick={() => void logout()}>
            Sign out
          </button>
        </div>
      </header>
      {content}
    </main>
  )
}
