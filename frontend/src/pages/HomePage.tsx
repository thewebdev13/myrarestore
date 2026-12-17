import { useEffect, useMemo, useState } from 'react'
import { apiFetch, apiResourceUrl } from '../api'
import { Link } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import SeoHead from '../components/SeoHead'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useCart } from '../context/CartContext'
import { useHomeContent } from '../context/HomeContentContext'
import { useSiteSettings } from '../context/SiteSettingsContext'
import { features, occasions, trustItems } from '../data/home'
import { categoryShopHref } from '../lib/shopPaths'
import { useProductCatalog } from '../context/ProductCatalogContext'
import '../styles/mockup.css'

type HomeCategory = {
  slug: string
  name: string
  label: string
  image?: string
}

type HomeTag = {
  name: string
}

const slugifyCategory = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

type SiteSeo = {
  siteTitle: string
  metaDescription: string
  metaKeywords: string
  ogImage: string
  organizationName: string
  organizationUrl: string
}

export default function HomePage() {
  const { addToCart, showToast, toast } = useCart()
  const { products } = useProductCatalog()
  const { content } = useHomeContent()
  const { settings: siteSettings } = useSiteSettings()
  const [activeChip, setActiveChip] = useState('All')
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)
  const [seo, setSeo] = useState<SiteSeo | null>(null)
  const [homeCategories, setHomeCategories] = useState<HomeCategory[]>([])
  const [homeTags, setHomeTags] = useState<HomeTag[]>([])

  useEffect(() => {
    let active = true
    apiFetch('/seo')
      .then(async (response) => (response.ok ? ((await response.json()) as SiteSeo) : null))
      .then((data) => {
        if (active && data) setSeo(data)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([apiFetch('/categories'), apiFetch('/tags')])
      .then(async ([categoriesResponse, tagsResponse]) => {
        const categories = categoriesResponse.ok
          ? ((await categoriesResponse.json()) as HomeCategory[])
          : []
        const tags = tagsResponse.ok ? ((await tagsResponse.json()) as HomeTag[]) : []
        if (!active) return
        setHomeCategories(categories)
        setHomeTags(tags)
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [])

  const chips = useMemo(() => {
    const tagNames = homeTags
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
  }, [homeTags, products])

  const visibleProducts = useMemo(() => {
    if (activeChip === 'All') return products
    if (activeChip === 'Under ₹999') return products.filter((p) => p.price < 999)
    return products.filter((p) => p.tags.includes(activeChip))
  }, [activeChip, products])

  const heroSlides = useMemo(() => {
    const slides = (content.heroSlides ?? []).filter((item) => item.active !== false)
    return slides.length > 0
      ? [...slides].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
      : []
  }, [content.heroSlides])

  const activeSlide = heroSlides[slide] ?? heroSlides[0]
  const activeTitleLines = (activeSlide?.title || '').split(/\n+/).filter(Boolean)
  const titleLines =
    activeTitleLines.length > 1
      ? activeTitleLines
      : (activeSlide?.title || '').split(' ').reduce<string[]>((lines, word, index, words) => {
          if (index === 0) return [word]
          if (index === Math.ceil(words.length / 2)) return [...lines, word]
          lines[lines.length - 1] = `${lines[lines.length - 1]} ${word}`
          return lines
        }, [])

  useEffect(() => {
    setSlide(0)
  }, [heroSlides.length])

  useEffect(() => {
    if (paused || heroSlides.length < 2) return
    const id = window.setInterval(() => {
      setSlide((prev) => (prev + 1) % heroSlides.length)
    }, 5000)
    return () => window.clearInterval(id)
  }, [paused, heroSlides.length])

  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const logoPath = apiResourceUrl(siteSettings.logoUrl || '/logo.jpg')
  const logoAbsolute = logoPath.startsWith('http') ? logoPath : `${origin}${logoPath}`
  const ogImage = seo?.ogImage
    ? seo.ogImage.startsWith('http')
      ? seo.ogImage
      : `${origin}${apiResourceUrl(seo.ogImage)}`
    : logoAbsolute

  return (
    <>
      <SeoHead
        title={seo?.siteTitle || `${siteSettings.siteName} | Ordinary Ends Here`}
        description={
          seo?.metaDescription ||
          'A curated collection of rare, fun and unique finds you will not get everywhere.'
        }
        keywords={seo?.metaKeywords}
        canonical={`${origin}/`}
        ogImage={ogImage}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Organization',
          name: seo?.organizationName || siteSettings.siteName,
          url: seo?.organizationUrl || origin,
          logo: logoAbsolute,
        }}
      />
      <SiteHeader />

      <section
        className="hero"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        aria-roledescription="carousel"
        aria-label="Featured collections"
      >
        {heroSlides.map((item, index) => (
          <div
            key={item.id}
            className={`hero-bg${index === slide ? ' on' : ''}`}
            style={{
              backgroundImage: `url(${apiResourceUrl(item.image)})`,
              backgroundPosition: item.position || 'center center',
            }}
            aria-hidden={index !== slide}
          />
        ))}
        <div className="wrap hero-inner">
          <div className="hero-copy" key={activeSlide?.id || 'hero'}>
            <span className="pill">{activeSlide?.pill}</span>
            <h1>
              {titleLines.map((line) => (
                <span className="line" key={line}>
                  {(activeSlide?.emphasis
                    ? line.split(activeSlide.emphasis)
                    : [line]
                  ).map((part, j, parts) => (
                    <span key={`${line}-${j}`}>
                      {part}
                      {j < parts.length - 1 ? <em>{activeSlide?.emphasis}</em> : null}
                    </span>
                  ))}
                </span>
              ))}
            </h1>
            <p>{activeSlide?.text}</p>
            <a href={activeSlide?.href || '/shop'} className="btn-primary">
              {activeSlide?.cta}
            </a>
          </div>
          <div className="hero-art">
            <div className="note" aria-hidden="true">
              {(activeSlide?.note || '').split('\n').map((line) => (
                <span className="line" key={line}>
                  {line}
                </span>
              ))}
            </div>
            <div className="dots" role="tablist" aria-label="Hero slides">
              {heroSlides.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={index === slide}
                  aria-label={`Go to slide ${index + 1}`}
                  className={index === slide ? 'on' : undefined}
                  onClick={() => setSlide(index)}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="features">
        <div className="wrap">
          {features.map((feat) => (
            <div className="feat" key={feat.label}>
              <span>{feat.icon}</span> {feat.label}
            </div>
          ))}
        </div>
      </section>

      <main className="wrap">
        <div className="welcome">
          <h2>
            {content.welcome.title.split(' ').reduce<string[]>((lines, word, index, words) => {
              const lineIndex = index < Math.ceil(words.length / 2) ? 0 : 1
              lines[lineIndex] = `${lines[lineIndex] ?? ''} ${word}`.trim()
              return lines
            }, []).map((line) => (
              <span className="line" key={line}>{line}</span>
            ))}
          </h2>
          <p className="lede">{content.welcome.text}</p>
        </div>

        <section className="cats" id="categories" aria-label="Shop by category">
          {homeCategories.length === 0 ? (
            <Link to="/shop" className="cat big">
              <div className="cat-body">
                <h3>
                  <span className="line">Shop all</span>
                  <span className="line">categories</span>
                </h3>
                <span className="go" aria-hidden="true">
                  →
                </span>
              </div>
            </Link>
          ) : (
            homeCategories.map((cat, index) => {
              const title = cat.label || cat.name
              const lines = title.includes(' ')
                ? [
                    title.split(' ').slice(0, Math.ceil(title.split(' ').length / 2)).join(' '),
                    title.split(' ').slice(Math.ceil(title.split(' ').length / 2)).join(' '),
                  ].filter(Boolean)
                : [title]
              const matchedProduct = products.find(
                (product) =>
                  slugifyCategory(product.category) === cat.slug ||
                  product.category === cat.name ||
                  (product.categories ?? []).includes(cat.slug),
              )
              const image = cat.image
                ? apiResourceUrl(cat.image)
                : matchedProduct?.image
                  ? apiResourceUrl(matchedProduct.image)
                  : '/images/Produc_banner.webp'
              return (
                <Link
                  key={cat.slug}
                  to={categoryShopHref(cat.slug)}
                  className={`cat${index === 0 ? ' big' : ''}`}
                  style={{ ['--cat-img' as string]: `url(${image})` }}
                >
                  <div className="cat-body">
                    <h3>
                      {lines.map((line) => (
                        <span className="line" key={line}>
                          {line}
                        </span>
                      ))}
                    </h3>
                    <span className="go" aria-hidden="true">
                      →
                    </span>
                  </div>
                </Link>
              )
            })
          )}
        </section>

        <div className="sec-head" id="trending">
          <div>
            <div className="eyebrow">Shop our picks</div>
            <h2>Trending Products</h2>
          </div>
          <Link to="/shop">View All →</Link>
        </div>

        <div className="chips" role="tablist">
          {chips.map((chip) => (
            <button
              key={chip}
              type="button"
              className={`chip${activeChip === chip ? ' on' : ''}`}
              onClick={() => setActiveChip(chip)}
            >
              {chip}
            </button>
          ))}
        </div>

        <div className="grid" id="products">
          {visibleProducts.map((product) => (
            <ProductCard key={product.slug} product={product} />
          ))}
        </div>

        <section className="promo space">
          <div className="promo-copy">
            <span className="tag">{content.promotion.tag}</span>
            <h2>{content.promotion.title}</h2>
            <p>{content.promotion.text}</p>
            <Link to="/shop" className="btn-light">
              {content.promotion.cta} →
            </Link>
          </div>
        </section>

        <section className="promo lucky">
          <div className="promo-copy">
            <h2>{content.lucky.title} <span>✱</span></h2>
            <p>{content.lucky.text}</p>
            <button
              type="button"
              className="btn-red"
              onClick={() => {
                addToCart('Mystery Box', 1, 'mystery-box')
                showToast('Mystery box added to your cart')
              }}
            >
              {content.lucky.cta} →
            </button>
          </div>
        </section>

        <section className="occasion" id="occasions">
          <h2>Shop by Occasion</h2>
          <p>Find the perfect rare gift for every moment.</p>
          <div className="occ-row">
            {occasions.map((occ) => (
              <Link to="/shop" className="occ" key={occ.title}>
                <span aria-hidden="true">{occ.icon}</span>
                {occ.title}
              </Link>
            ))}
          </div>
        </section>

        <section className="story">
          <div className="stay">
            <div className="board">
              STAY WEIRD.
              <span>STAY RARE.</span>
            </div>
          </div>
          <div className="our">
            <div className="eyebrow">Our Story</div>
            <h2>{content.story.title}</h2>
            <p>{content.story.text}</p>
            <Link to="/shop" className="btn-primary">
              {content.story.cta} →
            </Link>
          </div>
        </section>

        <div className="trust">
          {trustItems.map((item) => (
            <div key={item.title}>
              <span>{item.icon}</span>
              <div>
                {item.title}
                <small>{item.sub}</small>
              </div>
            </div>
          ))}
        </div>
      </main>

      <SiteFooter />
      <div className={`toast${toast ? ' show' : ''}`}>{toast}</div>
    </>
  )
}
