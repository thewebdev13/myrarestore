import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch, apiResourceUrl } from '../api'
import MediaPicker from '../components/MediaPicker'
import { ArrowLeftIcon, EyeIcon, PencilIcon, TrashIcon } from '../components/Icons'
import RichTextEditor from '../components/RichTextEditor'
import TaxonomyChecklist from '../components/TaxonomyChecklist'
import {
  products as starterProducts,
  type Product,
  type ProductAttribute,
  type ProductVariant,
} from '../data/home'
import { useProductCatalog } from '../context/ProductCatalogContext'
import { COLOR_PRESETS, normalizeHex } from '../lib/colorPresets'
import {
  emptyAttribute,
  generateVariantsFromAttributes,
  inferAttributesFromVariants,
  isColorAttribute,
  parseTermsLines,
  termsToLines,
  variantDisplayLabel,
} from '../lib/productAttributes'
import '../styles/admin.css'
import '../styles/admin-editor-layout.css'

const EMPTY_VARIANT = (): ProductVariant => ({
  id: `var_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
  sku: '',
  size: '',
  color: '',
  colorHex: '#000000',
  attributes: {},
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
  parentId?: number | null
  sortOrder?: number
  active: boolean
}

type TaxonomyTag = {
  id: number
  slug: string
  name: string
  parentId?: number | null
  sortOrder?: number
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
  attributes: [],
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
    attributes:
      product.attributes && product.attributes.length > 0
        ? product.attributes
        : inferAttributesFromVariants(product.variants ?? []),
    variants: (product.variants ?? []).map((variant) => ({
      ...EMPTY_VARIANT(),
      ...variant,
      attributes: variant.attributes ?? {},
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
  const [termDrafts, setTermDrafts] = useState<Record<string, string>>({})
  const [collapsedAttributes, setCollapsedAttributes] = useState<Record<string, boolean>>({})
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

  const variantTitle = (variant: ProductVariant, index: number) =>
    variantDisplayLabel(variant, index)

  const updateAttribute = (index: number, patch: Partial<ProductAttribute>) => {
    setDraft((current) => {
      const attributes = [...(current.attributes ?? [])]
      attributes[index] = { ...attributes[index], ...patch }
      return { ...current, attributes }
    })
  }

  const addAttribute = () => {
    setDraft((current) => ({
      ...current,
      attributes: [...(current.attributes ?? []), emptyAttribute('')],
    }))
  }

  const removeAttribute = (index: number) => {
    setDraft((current) => ({
      ...current,
      attributes: (current.attributes ?? []).filter((_, i) => i !== index),
    }))
  }

  const generateVariations = () => {
    const attributes = draft.attributes ?? []
    const next = generateVariantsFromAttributes(
      attributes,
      draft.variants ?? [],
      { price: draft.price, mrp: draft.mrp },
      () => EMPTY_VARIANT().id,
    )
    if (next.length === 0) {
      setError('Add at least one attribute with terms and “Used for variations” enabled.')
      return
    }
    setError(null)
    setDraft((current) => ({ ...current, variants: next }))
    setExpandedVariantId(next[0]?.id ?? null)
    setNotice(`Generated ${next.length} variation${next.length === 1 ? '' : 's'} from attributes.`)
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
      attributes: (draft.attributes ?? [])
        .map((attribute) => ({
          ...attribute,
          name: attribute.name.trim(),
          terms: attribute.terms
            .map((term) => ({
              ...term,
              name: term.name.trim(),
              colorHex: term.colorHex?.trim() || undefined,
            }))
            .filter((term) => term.name),
        }))
        .filter((attribute) => attribute.name && attribute.terms.length > 0),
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
                        aria-label="Edit product"
                        title="Edit"
                        onClick={() => onEditProduct?.(product.slug)}
                      >
                        <PencilIcon />
                      </button>
                      <span className="products-table-sep" aria-hidden="true">
                        |
                      </span>
                      <Link
                        to={`/product/${product.slug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="admin-text-button"
                        aria-label="View product"
                        title="View"
                      >
                        <EyeIcon />
                      </Link>
                      <span className="products-table-sep" aria-hidden="true">
                        |
                      </span>
                      <button
                        type="button"
                        className="admin-delete-button"
                        aria-label="Delete product"
                        title="Delete"
                        onClick={() => void deleteProduct(product)}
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
          <ArrowLeftIcon /> All products
        </button>
      </div>

      <form className="admin-form product-editor-form" onSubmit={saveProduct}>
        <div className="wp-editor-layout">
          <div className="wp-editor-main">
            <div className="wp-panel">
              <input
                className="wp-title-input"
                required
                maxLength={200}
                value={draft.name}
                placeholder="Product name"
                onChange={(event) => setDraft({ ...draft, name: event.target.value })}
              />
              <div className="admin-field-grid" style={{ marginBottom: 12 }}>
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
                </label>
              </div>
              <RichTextEditor
                label="Description"
                value={draft.description}
                onChange={(description) => setDraft({ ...draft, description })}
                placeholder="Describe the product…"
                minHeight={200}
              />
            </div>

            <div className="wp-panel">
              <h3 className="wp-panel-title">Gallery</h3>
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
                <div className="gallery-grid" style={{ marginTop: 12 }}>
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

            <div className="wp-panel">
              <div className="wp-panel-toolbar">
                <h3 className="wp-panel-title">Attributes</h3>
                <button type="button" className="admin-secondary-button" onClick={addAttribute}>
                  + Add attribute
                </button>
              </div>
              <p className="editor-help wp-panel-help">
                Define attributes like Size or Color, then generate variations from their
                combinations. For Color terms use <code>Name|#hex</code> per line.
              </p>
              {(draft.attributes ?? []).length === 0 ? (
                <p className="admin-empty">No attributes yet. Add Size, Color, Material, etc.</p>
              ) : (
                <div className="attribute-editor-list">
                  {(draft.attributes ?? []).map((attribute, index) => {
                    const asColor = isColorAttribute(attribute.name)
                    const collapsed = Boolean(collapsedAttributes[attribute.id])
                    const termCount = attribute.terms.filter((term) => term.name.trim()).length
                    return (
                      <div
                        key={attribute.id}
                        className={`attribute-editor-card${collapsed ? ' is-collapsed' : ''}`}
                      >
                        <div className="attribute-editor-toolbar">
                          <button
                            type="button"
                            className="attribute-editor-toggle"
                            aria-expanded={!collapsed}
                            onClick={() =>
                              setCollapsedAttributes((current) => ({
                                ...current,
                                [attribute.id]: !current[attribute.id],
                              }))
                            }
                          >
                            <span className="attribute-editor-chevron" aria-hidden="true">
                              {collapsed ? '▸' : '▾'}
                            </span>
                            <strong>
                              {attribute.name.trim() || `Attribute ${index + 1}`}
                            </strong>
                            <small>
                              {termCount} {termCount === 1 ? 'term' : 'terms'}
                            </small>
                          </button>
                          <button
                            type="button"
                            className="admin-delete-button"
                            onClick={() => removeAttribute(index)}
                          >
                            Remove
                          </button>
                        </div>
                        {collapsed ? null : (
                        <div className="attribute-editor-body">
                          <label className="attribute-field">
                            <span className="attribute-field-label">Name</span>
                            <input
                              value={attribute.name}
                              placeholder="e.g. Size, Color"
                              maxLength={80}
                              onChange={(event) =>
                                updateAttribute(index, { name: event.target.value })
                              }
                            />
                          </label>
                          <div className="attribute-editor-flags">
                            <label className="settings-checkbox">
                              <input
                                type="checkbox"
                                checked={attribute.variation !== false}
                                onChange={(event) =>
                                  updateAttribute(index, { variation: event.target.checked })
                                }
                              />
                              Used for variations
                            </label>
                            <label className="settings-checkbox">
                              <input
                                type="checkbox"
                                checked={attribute.visible !== false}
                                onChange={(event) =>
                                  updateAttribute(index, { visible: event.target.checked })
                                }
                              />
                              Visible on product page
                            </label>
                          </div>
                          <label className="attribute-field">
                            <span className="attribute-field-label">
                              Terms
                              <em>{asColor ? 'Name|#hex per line' : 'One per line'}</em>
                            </span>
                            <textarea
                              rows={asColor ? 4 : 3}
                              value={
                                termDrafts[attribute.id] ??
                                termsToLines(attribute.terms, asColor)
                              }
                              placeholder={asColor ? 'Red|#FF0000\nBlue|#0000FF' : 'S\nM\nL'}
                              onChange={(event) => {
                                const value = event.target.value
                                setTermDrafts((current) => ({
                                  ...current,
                                  [attribute.id]: value,
                                }))
                                updateAttribute(index, {
                                  terms: parseTermsLines(value, asColor, attribute.terms),
                                })
                              }}
                            />
                          </label>
                        </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
              <div className="attribute-editor-actions">
                <button
                  type="button"
                  className="admin-primary-button"
                  onClick={generateVariations}
                  disabled={(draft.attributes ?? []).length === 0}
                >
                  Generate variations
                </button>
              </div>
            </div>

            <div className="wp-panel">
              <div className="wp-panel-toolbar">
                <h3 className="wp-panel-title">Variations &amp; inventory</h3>
                <button type="button" className="admin-secondary-button" onClick={addVariant}>
                  + Add variation
                </button>
              </div>
              <p className="editor-help wp-panel-help">
                Pricing, stock, SKU, and images for each generated combination. Leave empty for a
                simple single-price product.
              </p>
              <div className="variant-list">
                {(draft.variants ?? []).map((variant, index) => {
                  const open = expandedVariantId === variant.id
                  const attrEntries = Object.entries(variant.attributes ?? {})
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
                          {attrEntries.length > 0 ? (
                            <div className="variant-section">
                              <h4 className="variant-section-title">Attributes</h4>
                              <div className="variant-attr-chips">
                                {attrEntries.map(([name, value]) => (
                                  <span key={name} className="variant-attr-chip">
                                    <em>{name}</em> {value}
                                  </span>
                                ))}
                              </div>
                            </div>
                          ) : null}

                          <div className="variant-section">
                            <h4 className="variant-section-title">Basics</h4>
                            <div className="variant-row variant-row-basics">
                              <label>
                                SKU
                                <input
                                  value={variant.sku ?? ''}
                                  onChange={(event) =>
                                    updateVariant(index, { sku: event.target.value })
                                  }
                                />
                              </label>
                              {(draft.attributes ?? []).length === 0 ? (
                                <label>
                                  Size
                                  <input
                                    value={variant.size ?? ''}
                                    onChange={(event) =>
                                      updateVariant(index, { size: event.target.value })
                                    }
                                    placeholder="e.g. S, M, L"
                                  />
                                </label>
                              ) : null}
                            </div>
                          </div>

                          {(draft.attributes ?? []).length === 0 ||
                          attrEntries.some(([name]) => isColorAttribute(name)) ||
                          variant.color ||
                          variant.colorHex ? (
                            <div className="variant-section">
                              <h4 className="variant-section-title">Colour</h4>
                              <div className="variant-color-field">
                                <div className="variant-color-controls">
                                  {(draft.attributes ?? []).length === 0 ? (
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
                                  ) : null}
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
                                          updateVariant(index, { colorHex: hex })
                                        }}
                                        aria-label="Pick colour"
                                      />
                                      <input
                                        value={variant.colorHex ?? ''}
                                        onChange={(event) =>
                                          updateVariant(index, {
                                            colorHex:
                                              normalizeHex(event.target.value) ||
                                              event.target.value,
                                          })
                                        }
                                        onBlur={(event) =>
                                          updateVariant(index, {
                                            colorHex:
                                              normalizeHex(event.target.value) || '#000000',
                                          })
                                        }
                                        placeholder="#000000"
                                        maxLength={7}
                                      />
                                    </span>
                                  </label>
                                </div>
                                <div
                                  className="variant-color-presets"
                                  role="listbox"
                                  aria-label="Colour options"
                                >
                                  {COLOR_PRESETS.map((preset) => {
                                    const selected =
                                      normalizeHex(variant.colorHex || '') ===
                                      preset.hex.toUpperCase()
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
                                            ...(variant.color ? {} : { color: preset.name }),
                                            colorHex: preset.hex,
                                          })
                                        }
                                      >
                                        <span className="visually-hidden">{preset.name}</span>
                                      </button>
                                    )
                                  })}
                                </div>
                              </div>
                            </div>
                          ) : null}

                          <div className="variant-section">
                            <h4 className="variant-section-title">Pricing &amp; stock</h4>
                            <div className="variant-row variant-row-pricing">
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
                                    updateVariant(index, {
                                      allowBackorder: event.target.checked,
                                    })
                                  }
                                />
                                Allow backorders
                              </label>
                            </div>
                          </div>

                          <div className="variant-section">
                            <h4 className="variant-section-title">Variation image</h4>
                            <div className="variant-image-row">
                              <MediaPicker
                                label="Image for this variation"
                                value={variant.image ?? ''}
                                onChange={(image) => updateVariant(index, { image })}
                              />
                            </div>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="wp-panel">
              <h3 className="wp-panel-title">Details &amp; shipping</h3>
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
                <label className="full-span">
                  Color inspiration <span>Name|#hex. Saved for reference; product page colours come from variations.</span>
                  <textarea
                    rows={4}
                    value={colorsToLines(draft.colors)}
                    onChange={(event) => updateText('colors', event.target.value)}
                  />
                </label>
                <label className="full-span">
                  Product details <span>One per line</span>
                  <textarea
                    rows={4}
                    value={listToLines(draft.details)}
                    onChange={(event) => updateText('details', event.target.value)}
                  />
                </label>
                <label className="full-span">
                  Shipping and returns <span>One per line</span>
                  <textarea
                    rows={4}
                    value={listToLines(draft.shipping)}
                    onChange={(event) => updateText('shipping', event.target.value)}
                  />
                </label>
              </div>
            </div>
          </div>

          <aside className="wp-editor-sidebar">
            <div className="wp-panel">
              <h3 className="wp-panel-title">Publish</h3>
              <div className="wp-status-row">
                <span>Status</span>
                <strong>{activeSlug ? 'Saved' : 'New'}</strong>
              </div>
              <div className="wp-sidebar-actions">
                <button type="submit" className="admin-primary-button" disabled={saving}>
                  {saving ? 'Saving…' : activeSlug ? 'Update' : 'Publish product'}
                </button>
                <button type="button" className="admin-secondary-button" onClick={resetForm}>
                  Cancel
                </button>
              </div>
            </div>

            <div className="wp-panel">
              <h3 className="wp-panel-title">Product</h3>
              <label className="wp-side-field">
                Slug / permalink
                <input
                  required
                  maxLength={120}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  title="Lowercase letters, numbers, and hyphens"
                  placeholder="rare-product-name"
                  value={draft.slug}
                  onChange={(event) => setDraft({ ...draft, slug: event.target.value })}
                />
              </label>
              <p className="editor-help">Live URL: /product/{draft.slug || '…'}</p>
            </div>

            <div className="wp-panel">
              <h3 className="wp-panel-title">Cover image</h3>
              <MediaPicker
                label="Featured image"
                value={draft.image}
                onChange={(image) => setDraft({ ...draft, image })}
              />
            </div>

            <div className="wp-panel">
              <h3 className="wp-panel-title">Categories</h3>
              <TaxonomyChecklist
                items={taxonomyCategories}
                selected={[...(draft.categories ?? []), draft.category].filter(Boolean)}
                emptyLabel="No categories yet. Create them under Products → Categories first."
                onToggle={(item, checked) => {
                  const current = new Set(draft.categories ?? [])
                  if (checked) current.add(item.slug)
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
            </div>

            <div className="wp-panel">
              <h3 className="wp-panel-title">Tags</h3>
              {taxonomyTags.length > 0 ? (
                <TaxonomyChecklist
                  items={taxonomyTags}
                  selected={draft.tags}
                  getLabel={(item) => item.name}
                  onToggle={(item, checked) => {
                    setDraft({
                      ...draft,
                      tags: checked
                        ? [...draft.tags, item.name]
                        : draft.tags.filter((tag) => tag !== item.name),
                    })
                  }}
                />
              ) : (
                <>
                  <p className="editor-help">
                    No tags yet. Create them under Products → Tags, or enter custom tags below.
                  </p>
                  <label className="wp-side-field">
                    Custom tags
                    <textarea
                      rows={3}
                      value={listToLines(draft.tags)}
                      onChange={(event) => updateText('tags', event.target.value)}
                      placeholder="One per line"
                    />
                  </label>
                </>
              )}
            </div>

            <div className="wp-panel">
              <h3 className="wp-panel-title">SEO</h3>
              <label className="wp-side-field">
                SEO title
                <input
                  maxLength={70}
                  value={draft.seoTitle ?? ''}
                  onChange={(event) => setDraft({ ...draft, seoTitle: event.target.value })}
                  placeholder={draft.name || 'Product title'}
                />
              </label>
              <label className="wp-side-field">
                Meta description
                <textarea
                  maxLength={320}
                  rows={3}
                  value={draft.seoDescription ?? ''}
                  onChange={(event) => setDraft({ ...draft, seoDescription: event.target.value })}
                />
              </label>
              <label className="wp-side-field">
                Meta keywords
                <input
                  maxLength={300}
                  value={draft.seoKeywords ?? ''}
                  onChange={(event) => setDraft({ ...draft, seoKeywords: event.target.value })}
                />
              </label>
              <label className="wp-side-field">
                Canonical URL
                <input
                  maxLength={500}
                  value={draft.canonicalUrl ?? ''}
                  onChange={(event) => setDraft({ ...draft, canonicalUrl: event.target.value })}
                  placeholder="https://…"
                />
              </label>
              <label className="wp-side-field">
                OG title
                <input
                  maxLength={100}
                  value={draft.ogTitle ?? ''}
                  onChange={(event) => setDraft({ ...draft, ogTitle: event.target.value })}
                />
              </label>
              <label className="wp-side-field">
                OG description
                <textarea
                  maxLength={320}
                  rows={2}
                  value={draft.ogDescription ?? ''}
                  onChange={(event) => setDraft({ ...draft, ogDescription: event.target.value })}
                />
              </label>
              <MediaPicker
                label="OG image"
                value={draft.ogImage ?? ''}
                onChange={(ogImage) => setDraft({ ...draft, ogImage })}
              />
            </div>
          </aside>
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
            <ArrowLeftIcon /> Back to storefront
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
