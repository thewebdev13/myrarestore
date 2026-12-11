import { useEffect, useMemo, useState } from 'react'
import { apiResourceUrl } from '../api'
import { Link } from 'react-router-dom'
import ProductCard from '../components/ProductCard'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useCart } from '../context/CartContext'
import { useHomeContent } from '../context/HomeContentContext'
import {
  categories,
  chips,
  features,
  heroSlides,
  occasions,
  trustItems,
} from '../data/home'
import { useProductCatalog } from '../context/ProductCatalogContext'
import '../styles/mockup.css'

export default function HomePage() {
  const { addToCart, showToast, toast } = useCart()
  const { products } = useProductCatalog()
  const { content } = useHomeContent()
  const [activeChip, setActiveChip] = useState('All')
  const [slide, setSlide] = useState(0)
  const [paused, setPaused] = useState(false)

  const visibleProducts = useMemo(() => {
    if (activeChip === 'All') return products
    if (activeChip === 'Under ₹999') return products.filter((p) => p.price < 999)
    return products.filter((p) => p.tags.includes(activeChip))
  }, [activeChip, products])

  const active = slide === 0
    ? {
        ...heroSlides[0],
        ...content.hero,
        title: content.hero.title.split(' '),
        note: heroSlides[0].note,
      }
    : heroSlides[slide]

  useEffect(() => {
    if (paused) return
    const id = window.setInterval(() => {
      setSlide((prev) => (prev + 1) % heroSlides.length)
    }, 5000)
    return () => window.clearInterval(id)
  }, [paused])

  return (
    <>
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
              backgroundPosition: item.position,
            }}
            aria-hidden={index !== slide}
          />
        ))}
        <div className="wrap hero-inner">
          <div className="hero-copy" key={active.id}>
            <span className="pill">{active.pill}</span>
            <h1>
              {active.title.map((line) => (
                <span className="line" key={line}>
                  {line.split(active.emphasis).map((part, j, parts) => (
                    <span key={`${line}-${j}`}>
                      {part}
                      {j < parts.length - 1 ? <em>{active.emphasis}</em> : null}
                    </span>
                  ))}
                </span>
              ))}
            </h1>
            <p>{active.text}</p>
            <a href={active.href} className="btn-primary">
              {active.cta}
            </a>
          </div>
          <div className="hero-art">
            <div className="note" aria-hidden="true">
              {active.note.split('\n').map((line) => (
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

        <section className="cats" id="categories">
          {categories.map((cat) => (
            <a
              key={cat.title}
              href="#trending"
              className={`cat ${cat.big ? 'big' : ''}`}
              style={{ ['--cat-img' as string]: `url(${cat.image})` }}
            >
              <div className="cat-body">
                <h3>
                  {cat.title.split('\n').map((line) => (
                    <span className="line" key={line}>
                      {line}
                    </span>
                  ))}
                </h3>
                <span className="go" aria-hidden="true">
                  →
                </span>
              </div>
            </a>
          ))}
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
            <a href="#trending" className="btn-light">
              {content.promotion.cta} →
            </a>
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
              <a href="#trending" className="occ" key={occ.title}>
                <span aria-hidden="true">{occ.icon}</span>
                {occ.title}
              </a>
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
            <a href="#categories" className="btn-primary">
              {content.story.cta} →
            </a>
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
