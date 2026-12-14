import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import SeoHead from '../components/SeoHead'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useCart } from '../context/CartContext'
import { chips } from '../data/home'
import { useProductCatalog } from '../context/ProductCatalogContext'
import '../styles/mockup.css'
import '../styles/shop.css'

const SORTS = [
  { id: 'featured', label: 'Featured' },
  { id: 'price-asc', label: 'Price: Low to High' },
  { id: 'price-desc', label: 'Price: High to Low' },
  { id: 'name', label: 'Name: A–Z' },
] as const

type SortId = (typeof SORTS)[number]['id']

export default function ShopPage() {
  const { toast } = useCart()
  const { products } = useProductCatalog()
  const categories = ['All Categories', ...Array.from(new Set(products.map((p) => p.category)))]
  const [searchParams, setSearchParams] = useSearchParams()
  const [sort, setSort] = useState<SortId>('featured')

  const activeChip = searchParams.get('filter') || 'All'
  const activeCategory = searchParams.get('category') || 'All Categories'
  const query = searchParams.get('q') || ''

  const setFilter = (filter: string) => {
    const next = new URLSearchParams(searchParams)
    if (filter === 'All') next.delete('filter')
    else next.set('filter', filter)
    setSearchParams(next, { replace: true })
  }

  const setCategory = (category: string) => {
    const next = new URLSearchParams(searchParams)
    if (category === 'All Categories') next.delete('category')
    else next.set('category', category)
    setSearchParams(next, { replace: true })
  }

  const visibleProducts = useMemo(() => {
    let list = [...products]

    if (activeChip === 'Under ₹999') {
      list = list.filter((p) => p.price < 999)
    } else if (activeChip !== 'All') {
      list = list.filter((p) => p.tags.includes(activeChip))
    }

    if (activeCategory !== 'All Categories') {
      list = list.filter((p) => p.category === activeCategory)
    }

    if (query.trim()) {
      const q = query.trim().toLowerCase()
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q),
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

  return (
    <>
      <SeoHead
        title="Shop All | My Rare Store"
        description="Browse rare finds, gifts, and unique products at My Rare Store."
        canonical={`${typeof window !== 'undefined' ? window.location.origin : ''}/shop`}
      />
      <SiteHeader />

      <section className="shop-hero" aria-label="Shop banner">
        <div className="shop-hero-bg" aria-hidden="true" />
        <div className="wrap shop-hero-inner">
          <nav className="crumbs" aria-label="Breadcrumb">
            <Link to="/">Home</Link>
            <span>/</span>
            <span>Shop</span>
          </nav>
          <div className="shop-hero-copy">
            <div className="eyebrow">The Rare Collection</div>
            <h1>Shop All</h1>
            <p>Browse unique finds, quirky gifts and everyday curiosities.</p>
          </div>
        </div>
      </section>

      <main className="wrap shop-page">
        <div className="shop-layout">
          <aside className="shop-side" aria-label="Shop filters">
            <div className="shop-side-block">
              <h2>Categories</h2>
              <ul>
                {categories.map((category) => (
                  <li key={category}>
                    <button
                      type="button"
                      className={activeCategory === category ? 'on' : undefined}
                      onClick={() => setCategory(category)}
                    >
                      {category}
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
                <button
                  type="button"
                  className="btn-red"
                  onClick={() => setSearchParams({}, { replace: true })}
                >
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
