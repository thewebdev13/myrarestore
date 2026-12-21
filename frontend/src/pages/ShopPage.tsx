import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api'
import ProductCard from '../components/ProductCard'
import SeoHead from '../components/SeoHead'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useCart } from '../context/CartContext'
import { useProductCatalog } from '../context/ProductCatalogContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { formatInr, type Product } from '../data/home'
import { categoryShopHref, productMatchesCategory, slugifyCategory } from '../lib/shopPaths'
import { flattenTaxonomyTree } from '../lib/taxonomyTree'
import '../styles/mockup.css'
import '../styles/shop.css'

const SORTS = [
  { id: 'featured', label: 'Featured' },
  { id: 'price-asc', label: 'Price: Low to High' },
  { id: 'price-desc', label: 'Price: High to Low' },
  { id: 'name', label: 'Name: A–Z' },
] as const

type SortId = (typeof SORTS)[number]['id']

const PAGE_SIZE = 12

type ShopCategory = {
  id?: number
  slug: string
  name: string
  label: string
  parentId?: number | null
}

type ShopTag = {
  slug: string
  name: string
}

function attributeParam(name: string) {
  return `attr.${name}`
}

function productAttributeValues(product: Product, attributeName: string) {
  const values = new Set<string>()
  const wanted = attributeName.trim().toLowerCase()
  for (const attribute of product.attributes ?? []) {
    if (attribute.name.trim().toLowerCase() !== wanted || attribute.visible === false) continue
    for (const term of attribute.terms ?? []) {
      if (term.name.trim()) values.add(term.name.trim())
    }
  }
  for (const variant of product.variants ?? []) {
    for (const [name, value] of Object.entries(variant.attributes ?? {})) {
      if (name.trim().toLowerCase() === wanted && value.trim()) values.add(value.trim())
    }
    if (wanted === 'size' && variant.size?.trim()) values.add(variant.size.trim())
    if ((wanted === 'color' || wanted === 'colour') && variant.color?.trim()) {
      values.add(variant.color.trim())
    }
  }
  return values
}

function productIsOnSale(product: Product) {
  if (product.mrp > product.price) return true
  return (product.variants ?? []).some((variant) => variant.mrp > variant.price)
}

export default function ShopPage() {
  const { toast } = useCart()
  const { products } = useProductCatalog()
  const { settings: siteSettings } = useSiteSettings()
  const shopFilters = siteSettings.shopFilters
  const navigate = useNavigate()
  const { categorySlug: categoryFromPath } = useParams<{ categorySlug?: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const [sort, setSort] = useState<SortId>('featured')
  const [pagination, setPagination] = useState({ key: '', page: 1 })
  const [filtersOpen, setFiltersOpen] = useState(false)
  const toolbarRef = useRef<HTMLDivElement>(null)
  const [taxonomyCategories, setTaxonomyCategories] = useState<ShopCategory[]>([])
  const [taxonomyTags, setTaxonomyTags] = useState<ShopTag[]>([])

  // Legacy /shop?category=slug → pretty /category/slug
  useEffect(() => {
    if (categoryFromPath) return
    const legacy = searchParams.get('category')
    if (!legacy) return
    const next = new URLSearchParams(searchParams)
    next.delete('category')
    const query = next.toString()
    navigate(`${categoryShopHref(legacy)}${query ? `?${query}` : ''}`, { replace: true })
  }, [categoryFromPath, navigate, searchParams])

  useEffect(() => {
    let active = true
    Promise.all([apiFetch('/categories'), apiFetch('/tags')])
      .then(async ([categoriesResponse, tagsResponse]) => {
        const categories = categoriesResponse.ok
          ? ((await categoriesResponse.json()) as ShopCategory[])
          : []
        const tags = tagsResponse.ok ? ((await tagsResponse.json()) as ShopTag[]) : []
        if (!active) return
        setTaxonomyCategories(categories)
        setTaxonomyTags(tags)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const categoryOptions = useMemo(() => {
    const options =
      taxonomyCategories.length > 0
        ? flattenTaxonomyTree(
            taxonomyCategories.map((item) => ({
              ...item,
              id: item.id ?? 0,
            })),
          ).map((item) => ({
            slug: item.slug,
            label: item.label || item.name,
            depth: item.depth,
          }))
        : Array.from(
            new Map(
              products.map((product) => [
                slugifyCategory(product.category),
                {
                  slug: slugifyCategory(product.category),
                  label: product.categoryLabel?.split('·')[0].trim() || product.category,
                  depth: 0,
                },
              ]),
            ).values(),
          )
    const withCounts = options.map((item) => ({
      ...item,
      count: products.filter((product) =>
        productMatchesCategory(product, item.slug, taxonomyCategories),
      ).length,
    }))
    return [
      { slug: '', label: 'All Categories', depth: 0, count: products.length },
      ...withCounts,
    ]
  }, [products, taxonomyCategories])

  const chips = useMemo(() => {
    const tagNames = taxonomyTags
      .map((tag) => tag.name)
      .filter((name) => name && name !== 'All')
    const fromProducts = Array.from(
      new Set(products.flatMap((product) => product.tags || [])),
    ).filter((tag) => tag && tag !== 'All')
    const names = tagNames.length > 0 ? tagNames : fromProducts
    return [
      'All',
      'Under ₹999',
      ...names.filter((name) => name !== 'Under ₹999' && name !== 'All'),
    ]
  }, [products, taxonomyTags])

  const activeChip = shopFilters.collections ? searchParams.get('filter') || 'All' : 'All'
  const activeCategory = categoryFromPath || searchParams.get('category') || ''
  const query = searchParams.get('q') || ''

  const priceBounds = useMemo(() => {
    if (products.length === 0) return { min: 0, max: 0 }
    const prices = products.map((product) => product.price)
    return {
      min: Math.floor(Math.min(...prices)),
      max: Math.ceil(Math.max(...prices)),
    }
  }, [products])

  const parsePriceParam = (key: string, fallback: number) => {
    const raw = searchParams.get(key)
    if (raw === null || raw.trim() === '') return fallback
    const value = Number(raw)
    return Number.isFinite(value) ? value : fallback
  }

  const selectedMinPrice = Math.min(
    Math.max(parsePriceParam('minPrice', priceBounds.min), priceBounds.min),
    priceBounds.max,
  )
  const selectedMaxPrice = Math.max(
    Math.min(parsePriceParam('maxPrice', priceBounds.max), priceBounds.max),
    priceBounds.min,
  )
  const priceFilterActive =
    shopFilters.price &&
    (selectedMinPrice > priceBounds.min || selectedMaxPrice < priceBounds.max)

  const saleFilterActive = shopFilters.sale && searchParams.get('sale') === '1'

  const attributeGroups = useMemo(() => {
    const scoped = activeCategory
      ? products.filter((product) =>
          productMatchesCategory(product, activeCategory, taxonomyCategories),
        )
      : products
    const groups = new Map<string, { name: string; terms: string[] }>()
    for (const product of scoped) {
      const names = new Set<string>()
      for (const attribute of product.attributes ?? []) {
        if (attribute.visible === false || !attribute.name.trim()) continue
        names.add(attribute.name.trim())
      }
      for (const variant of product.variants ?? []) {
        for (const name of Object.keys(variant.attributes ?? {})) {
          if (name.trim()) names.add(name.trim())
        }
        if (variant.size?.trim()) names.add('Size')
        if (variant.color?.trim()) names.add('Color')
      }
      for (const name of names) {
        const key = name.toLowerCase()
        const group = groups.get(key) ?? { name, terms: [] }
        for (const value of productAttributeValues(product, name)) {
          if (!group.terms.some((term) => term.toLowerCase() === value.toLowerCase())) {
            group.terms.push(value)
          }
        }
        if (group.terms.length > 0) groups.set(key, group)
      }
    }
    return [...groups.values()]
  }, [products, activeCategory, taxonomyCategories])

  const selectedAttributes = useMemo(() => {
    const selected = new Map<string, string[]>()
    if (!shopFilters.attributes) return selected
    for (const group of attributeGroups) {
      const values = searchParams
        .getAll(attributeParam(group.name))
        .flatMap((value) => value.split(','))
        .map((value) => value.trim())
        .filter(Boolean)
      if (values.length > 0) selected.set(group.name, values)
    }
    return selected
  }, [attributeGroups, searchParams, shopFilters.attributes])

  const attributeFilterKey = [...selectedAttributes.entries()]
    .map(([name, values]) => `${name}:${values.join(',')}`)
    .join('|')

  useEffect(() => {
    if (!filtersOpen) return
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [filtersOpen])

  const setFilter = (filter: string) => {
    const next = new URLSearchParams(searchParams)
    if (filter === 'All') next.delete('filter')
    else next.set('filter', filter)
    setSearchParams(next, { replace: true })
    setFiltersOpen(false)
  }

  const setCategory = (slug: string) => {
    const next = new URLSearchParams(searchParams)
    next.delete('category')
    const queryString = next.toString()
    setFiltersOpen(false)
    if (!slug) {
      navigate(queryString ? `/shop?${queryString}` : '/shop')
      return
    }
    navigate(`${categoryShopHref(slug)}${queryString ? `?${queryString}` : ''}`)
  }

  const toggleAttributeValue = (name: string, value: string) => {
    const next = new URLSearchParams(searchParams)
    const key = attributeParam(name)
    const current = next
      .getAll(key)
      .flatMap((item) => item.split(','))
      .map((item) => item.trim())
      .filter(Boolean)
    const exists = current.some((item) => item.toLowerCase() === value.toLowerCase())
    const updated = exists
      ? current.filter((item) => item.toLowerCase() !== value.toLowerCase())
      : [...current, value]
    next.delete(key)
    for (const item of updated) next.append(key, item)
    setSearchParams(next, { replace: true })
  }

  const toggleSaleFilter = (enabled: boolean) => {
    const next = new URLSearchParams(searchParams)
    if (enabled) next.set('sale', '1')
    else next.delete('sale')
    setSearchParams(next, { replace: true })
  }

  const clearParam = (key: string) => {
    const next = new URLSearchParams(searchParams)
    next.delete(key)
    setSearchParams(next, { replace: true })
  }

  const setPriceRange = (min: number, max: number) => {
    const next = new URLSearchParams(searchParams)
    const low = Math.min(min, max)
    const high = Math.max(min, max)
    if (low <= priceBounds.min) next.delete('minPrice')
    else next.set('minPrice', String(Math.round(low)))
    if (high >= priceBounds.max) next.delete('maxPrice')
    else next.set('maxPrice', String(Math.round(high)))
    setSearchParams(next, { replace: true })
  }

  const visibleProducts = useMemo(() => {
    let list = [...products]

    if (activeChip === 'Under ₹999') {
      list = list.filter((product) => product.price < 999)
    } else if (activeChip !== 'All') {
      list = list.filter((product) => product.tags.includes(activeChip))
    }

    if (activeCategory) {
      list = list.filter((product) =>
        productMatchesCategory(product, activeCategory, taxonomyCategories),
      )
    }

    if (priceFilterActive) {
      list = list.filter(
        (product) => product.price >= selectedMinPrice && product.price <= selectedMaxPrice,
      )
    }

    if (saleFilterActive) {
      list = list.filter(productIsOnSale)
    }

    for (const [name, values] of selectedAttributes) {
      const wanted = values.map((value) => value.toLowerCase())
      list = list.filter((product) =>
        [...productAttributeValues(product, name)].some((value) =>
          wanted.includes(value.toLowerCase()),
        ),
      )
    }

    if (query.trim()) {
      const q = query.trim().toLowerCase()
      list = list.filter(
        (product) =>
          product.name.toLowerCase().includes(q) ||
          product.category.toLowerCase().includes(q) ||
          product.categoryLabel.toLowerCase().includes(q) ||
          product.description.toLowerCase().includes(q),
      )
    }

    switch (sort) {
      case 'price-asc':
        list.sort((a, b) => a.price - b.price)
        break
      case 'price-desc':
        list.sort((a, b) => b.price - a.price)
        break
      case 'name':
        list.sort((a, b) => a.name.localeCompare(b.name))
        break
      default:
        break
    }

    return list
  }, [
    activeChip,
    activeCategory,
    query,
    sort,
    products,
    taxonomyCategories,
    priceFilterActive,
    selectedMinPrice,
    selectedMaxPrice,
    saleFilterActive,
    selectedAttributes,
  ])

  // The page resets to 1 whenever the result set changes (filter/category/query/sort).
  const resultKey = `${activeChip}|${activeCategory}|${query}|${sort}|${selectedMinPrice}|${selectedMaxPrice}|${priceFilterActive}|${saleFilterActive}|${attributeFilterKey}`
  const page = pagination.key === resultKey ? pagination.page : 1
  const pageCount = Math.max(1, Math.ceil(visibleProducts.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const pagedProducts = visibleProducts.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  )

  const goToPage = (next: number) => {
    setPagination({ key: resultKey, page: Math.min(Math.max(next, 1), pageCount) })
    toolbarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const activeCategoryLabel =
    categoryOptions.find(
      (item) => slugifyCategory(item.slug) === slugifyCategory(activeCategory),
    )?.label ||
    activeCategory ||
    'Shop All'

  const canonicalPath = activeCategory ? categoryShopHref(activeCategory) : '/shop'

  const activeChips: { key: string; label: string; clear: () => void }[] = []
  if (activeCategory && shopFilters.categories) {
    activeChips.push({
      key: 'category',
      label: activeCategoryLabel,
      clear: () => setCategory(''),
    })
  }
  if (activeChip !== 'All') {
    activeChips.push({
      key: 'collection',
      label: activeChip,
      clear: () => setFilter('All'),
    })
  }
  if (priceFilterActive) {
    activeChips.push({
      key: 'price',
      label: `${formatInr(selectedMinPrice)} – ${formatInr(selectedMaxPrice)}`,
      clear: () => setPriceRange(priceBounds.min, priceBounds.max),
    })
  }
  for (const [name, values] of selectedAttributes) {
    for (const value of values) {
      activeChips.push({
        key: `attr-${name}-${value}`,
        label: `${name}: ${value}`,
        clear: () => toggleAttributeValue(name, value),
      })
    }
  }
  if (saleFilterActive) {
    activeChips.push({
      key: 'sale',
      label: 'On sale',
      clear: () => clearParam('sale'),
    })
  }
  const activeFilterCount = activeChips.length

  return (
    <>
      <SeoHead
        title={`${activeCategory ? activeCategoryLabel : 'Shop All'} | My Rare Store`}
        description={
          activeCategory
            ? `Shop ${activeCategoryLabel} at My Rare Store.`
            : 'Browse rare finds, gifts, and unique products at My Rare Store.'
        }
        canonical={`${typeof window !== 'undefined' ? window.location.origin : ''}${canonicalPath}`}
      />
      <SiteHeader />

      <section className="shop-hero" aria-label="Shop banner">
        <div className="shop-hero-bg" aria-hidden="true" />
        <div className="wrap shop-hero-inner">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span>/</span>
            <Link to="/shop">Shop</Link>
            {activeCategory ? (
              <>
                <span>/</span>
                <span>{activeCategoryLabel}</span>
              </>
            ) : null}
          </nav>
          <div className="shop-hero-copy">
            <div className="eyebrow">The Rare Collection</div>
            <h1>{activeCategory ? activeCategoryLabel : 'Shop All'}</h1>
            <p>
              {activeCategory
                ? `Browse products in ${activeCategoryLabel}.`
                : 'Browse unique finds, quirky gifts and everyday curiosities.'}
            </p>
          </div>
        </div>
      </section>

      <main className="wrap shop-page">
        <div className="shop-layout">
          <aside
            className={`shop-side${filtersOpen ? ' open' : ''}`}
            aria-label="Shop filters"
          >
            <div className="shop-side-head">
              <h2>Filters</h2>
              <button
                type="button"
                className="shop-side-close"
                aria-label="Close filters"
                onClick={() => setFiltersOpen(false)}
              >
                ×
              </button>
            </div>
            <div className="shop-side-body">
              {shopFilters.categories ? (
              <div className="shop-side-block shop-category-filter">
                <h2>Category</h2>
                <ul>
                  {categoryOptions.map((category) => {
                    const selected = category.slug
                      ? slugifyCategory(activeCategory) === slugifyCategory(category.slug)
                      : !activeCategory
                    return (
                      <li key={category.slug || 'all'}>
                        <button
                          type="button"
                          className={selected ? 'on' : undefined}
                          style={category.depth ? { paddingLeft: 12 + category.depth * 14 } : undefined}
                          onClick={() => setCategory(category.slug)}
                        >
                          <span>{category.label}</span>
                          <span className="shop-filter-count">{category.count}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
              ) : null}
              {shopFilters.price && priceBounds.max > priceBounds.min ? (
                <div className="shop-side-block shop-price-filter">
                  <h2>Price</h2>
                  <p className="shop-price-values">
                    {formatInr(selectedMinPrice)} – {formatInr(selectedMaxPrice)}
                  </p>
                  <label>
                    <span>Minimum price</span>
                    <input
                      type="range"
                      min={priceBounds.min}
                      max={priceBounds.max}
                      step={1}
                      value={selectedMinPrice}
                      onChange={(event) => {
                        const next = Number(event.target.value)
                        setPriceRange(Math.min(next, selectedMaxPrice), selectedMaxPrice)
                      }}
                    />
                  </label>
                  <label>
                    <span>Maximum price</span>
                    <input
                      type="range"
                      min={priceBounds.min}
                      max={priceBounds.max}
                      step={1}
                      value={selectedMaxPrice}
                      onChange={(event) => {
                        const next = Number(event.target.value)
                        setPriceRange(selectedMinPrice, Math.max(next, selectedMinPrice))
                      }}
                    />
                  </label>
                  <div className="shop-price-inputs">
                    <label>
                      Min (₹)
                      <input
                        type="number"
                        min={priceBounds.min}
                        max={priceBounds.max}
                        value={selectedMinPrice}
                        onChange={(event) =>
                          setPriceRange(
                            Math.min(Number(event.target.value) || priceBounds.min, selectedMaxPrice),
                            selectedMaxPrice,
                          )
                        }
                      />
                    </label>
                    <label>
                      Max (₹)
                      <input
                        type="number"
                        min={priceBounds.min}
                        max={priceBounds.max}
                        value={selectedMaxPrice}
                        onChange={(event) =>
                          setPriceRange(
                            selectedMinPrice,
                            Math.max(Number(event.target.value) || priceBounds.max, selectedMinPrice),
                          )
                        }
                      />
                    </label>
                  </div>
                  {priceFilterActive ? (
                    <button
                      type="button"
                      className="shop-price-reset"
                      onClick={() => setPriceRange(priceBounds.min, priceBounds.max)}
                    >
                      Reset price
                    </button>
                  ) : null}
                </div>
              ) : null}
              {shopFilters.collections ? (
              <div className="shop-side-block">
                <h2>Collections</h2>
                <div className="chips shop-chips">
                  {chips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      className={`chip${activeChip === chip ? ' on' : ''}`}
                      onClick={() => setFilter(chip)}
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
              ) : null}
              {shopFilters.attributes
                ? attributeGroups.map((group) => (
                    <div className="shop-side-block shop-check-filter" key={group.name}>
                      <h2>{group.name}</h2>
                      <ul>
                        {group.terms.map((term) => {
                          const checked = (selectedAttributes.get(group.name) ?? []).some(
                            (value) => value.toLowerCase() === term.toLowerCase(),
                          )
                          return (
                            <li key={term}>
                              <label>
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleAttributeValue(group.name, term)}
                                />
                                <span>{term}</span>
                              </label>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  ))
                : null}
              {shopFilters.sale ? (
                <div className="shop-side-block shop-check-filter">
                  <h2>Sale</h2>
                  <ul>
                    <li>
                      <label>
                        <input
                          type="checkbox"
                          checked={saleFilterActive}
                          onChange={(event) => toggleSaleFilter(event.target.checked)}
                        />
                        <span>On sale</span>
                        <span className="shop-filter-count">
                          {
                            products.filter(
                              (product) =>
                                productIsOnSale(product) &&
                                (!activeCategory ||
                                  productMatchesCategory(
                                    product,
                                    activeCategory,
                                    taxonomyCategories,
                                  )),
                            ).length
                          }
                        </span>
                      </label>
                    </li>
                  </ul>
                </div>
              ) : null}
            </div>
            <button
              type="button"
              className="shop-side-apply"
              onClick={() => setFiltersOpen(false)}
            >
              Show {visibleProducts.length} product
              {visibleProducts.length === 1 ? '' : 's'}
            </button>
          </aside>
          {filtersOpen ? (
            <button
              type="button"
              className="shop-side-scrim"
              aria-label="Close filters"
              onClick={() => setFiltersOpen(false)}
            />
          ) : null}

          <section className="shop-main">
            <div className="shop-toolbar" ref={toolbarRef}>
              <p>
                Showing <b>{visibleProducts.length}</b> product
                {visibleProducts.length === 1 ? '' : 's'}
                {query ? (
                  <>
                    {' '}
                    for “<b>{query}</b>”
                  </>
                ) : null}
              </p>
              <div className="shop-toolbar-actions">
                <button
                  type="button"
                  className="shop-filter-toggle"
                  aria-expanded={filtersOpen}
                  onClick={() => setFiltersOpen(true)}
                >
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M4 5h16l-6 7v7l-4-2v-5z" />
                  </svg>
                  <span>Filters</span>
                  {activeFilterCount > 0 ? <b>{activeFilterCount}</b> : null}
                </button>
                <label className="shop-sort">
                  <span>Sort by</span>
                  <select
                    value={sort}
                    onChange={(event) => setSort(event.target.value as SortId)}
                  >
                    {SORTS.map((option) => (
                      <option key={option.id} value={option.id}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            {activeChips.length > 0 ? (
              <div className="shop-active-filters" aria-label="Active filters">
                {activeChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    className="shop-active-filter"
                    onClick={chip.clear}
                    aria-label={`Remove ${chip.label} filter`}
                  >
                    {chip.label}
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            ) : null}

            {visibleProducts.length === 0 ? (
              <div className="shop-empty">
                <h3>No rare finds here</h3>
                <p>Try another filter or clear your query.</p>
                <button type="button" className="btn-red" onClick={() => navigate('/shop')}>
                  Reset filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid shop-grid">
                  {pagedProducts.map((product) => (
                    <ProductCard key={product.slug} product={product} showBadge />
                  ))}
                </div>
                {pageCount > 1 ? (
                  <nav className="shop-pagination" aria-label="Pagination">
                    <button
                      type="button"
                      className="shop-page-btn"
                      onClick={() => goToPage(currentPage - 1)}
                      disabled={currentPage === 1}
                      aria-label="Previous page"
                    >
                      ←
                    </button>
                    {Array.from({ length: pageCount }, (_, index) => index + 1).map(
                      (pageNumber) => (
                        <button
                          key={pageNumber}
                          type="button"
                          className={`shop-page-btn${pageNumber === currentPage ? ' on' : ''}`}
                          aria-current={pageNumber === currentPage ? 'page' : undefined}
                          onClick={() => goToPage(pageNumber)}
                        >
                          {pageNumber}
                        </button>
                      ),
                    )}
                    <button
                      type="button"
                      className="shop-page-btn"
                      onClick={() => goToPage(currentPage + 1)}
                      disabled={currentPage === pageCount}
                      aria-label="Next page"
                    >
                      →
                    </button>
                  </nav>
                ) : null}
              </>
            )}
          </section>
        </div>
      </main>

      <SiteFooter />
      <div className={`toast${toast ? ' show' : ''}`}>{toast}</div>
    </>
  )
}
