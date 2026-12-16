import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api'
import ProductCard from '../components/ProductCard'
import SeoHead from '../components/SeoHead'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useCart } from '../context/CartContext'
import { useProductCatalog } from '../context/ProductCatalogContext'
import { categoryShopHref } from '../lib/shopPaths'
import '../styles/mockup.css'
import '../styles/shop.css'

const SORTS = [
  { id: 'featured', label: 'Featured' },
  { id: 'price-asc', label: 'Price: Low to High' },
  { id: 'price-desc', label: 'Price: High to Low' },
  { id: 'name', label: 'Name: A–Z' },
] as const

type SortId = (typeof SORTS)[number]['id']

type ShopCategory = {
  slug: string
  name: string
  label: string
}

type ShopTag = {
  slug: string
  name: string
}

export default function ShopPage() {
  const { toast } = useCart()
  const { products } = useProductCatalog()
  const navigate = useNavigate()
  const { categorySlug: categoryFromPath } = useParams<{ categorySlug?: string }>()
  const [searchParams, setSearchParams] = useSearchParams()
  const [sort, setSort] = useState<SortId>('featured')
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
    if (taxonomyCategories.length > 0) {
      return [
        { slug: '', label: 'All Categories' },
        ...taxonomyCategories.map((item) => ({
          slug: item.slug,
          label: item.label || item.name,
        })),
      ]
    }
    const fromProducts = Array.from(
      new Map(
        products.map((product) => [
          product.category,
          { slug: product.category, label: product.categoryLabel || product.category },
        ]),
      ).values(),
    )
    return [{ slug: '', label: 'All Categories' }, ...fromProducts]
  }, [products, taxonomyCategories])

  const chips = useMemo(() => {
    const tagNames = taxonomyTags.map((tag) => tag.name)
    const fromProducts = Array.from(
      new Set(products.flatMap((product) => product.tags || [])),
    ).filter((tag) => tag && tag !== 'All')
    const names = tagNames.length > 0 ? tagNames : fromProducts
    return ['All', 'Under ₹999', ...names.filter((name) => name !== 'Under ₹999')]
  }, [products, taxonomyTags])

  const activeChip = searchParams.get('filter') || 'All'
  const activeCategory = categoryFromPath || searchParams.get('category') || ''
  const query = searchParams.get('q') || ''

  const setFilter = (filter: string) => {
    const next = new URLSearchParams(searchParams)
    if (filter === 'All') next.delete('filter')
    else next.set('filter', filter)
    setSearchParams(next, { replace: true })
  }

  const setCategory = (slug: string) => {
    const next = new URLSearchParams(searchParams)
    next.delete('category')
    const queryString = next.toString()
    if (!slug) {
      navigate(queryString ? `/shop?${queryString}` : '/shop')
      return
    }
    navigate(`${categoryShopHref(slug)}${queryString ? `?${queryString}` : ''}`)
  }

  const visibleProducts = useMemo(() => {
    let list = [...products]

    if (activeChip === 'Under ₹999') {
      list = list.filter((product) => product.price < 999)
    } else if (activeChip !== 'All') {
      list = list.filter((product) => product.tags.includes(activeChip))
    }

    if (activeCategory) {
      list = list.filter(
        (product) =>
          product.category === activeCategory ||
          (product.categories ?? []).includes(activeCategory),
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
  }, [activeChip, activeCategory, query, sort, products])

  const activeCategoryLabel =
    categoryOptions.find((item) => item.slug === activeCategory)?.label ||
    activeCategory ||
    'Shop All'

  const canonicalPath = activeCategory ? categoryShopHref(activeCategory) : '/shop'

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
          <aside className="shop-side" aria-label="Shop filters">
            <div className="shop-side-block">
              <h2>Categories</h2>
              <ul>
                {categoryOptions.map((category) => (
                  <li key={category.slug || 'all'}>
                    <button
                      type="button"
                      className={activeCategory === category.slug ? 'on' : undefined}
                      onClick={() => setCategory(category.slug)}
                    >
                      {category.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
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
          </aside>

          <section className="shop-main">
            <div className="shop-toolbar">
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
              <label className="shop-sort">
                <span>Sort by</span>
                <select value={sort} onChange={(event) => setSort(event.target.value as SortId)}>
                  {SORTS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {visibleProducts.length === 0 ? (
              <div className="shop-empty">
                <h3>No rare finds here</h3>
                <p>Try another filter or clear your query.</p>
                <button type="button" className="btn-red" onClick={() => navigate('/shop')}>
                  Reset filters
                </button>
              </div>
            ) : (
              <div className="grid shop-grid">
                {visibleProducts.map((product) => (
                  <ProductCard key={product.slug} product={product} showBadge />
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      <SiteFooter />
      <div className={`toast${toast ? ' show' : ''}`}>{toast}</div>
    </>
  )
}
