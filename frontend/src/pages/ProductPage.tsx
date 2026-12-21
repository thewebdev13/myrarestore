import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { apiResourceUrl } from '../api'
import { CartIcon, HeartIcon } from '../components/Icons'
import ProductCard from '../components/ProductCard'
import SeoHead from '../components/SeoHead'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { useCart } from '../context/CartContext'
import { useWishlist } from '../context/WishlistContext'
import { discountPct, formatInr } from '../data/home'
import { getMaxPurchaseQty, isInStock, stockLabel } from '../lib/inventory'
import {
  findVariantIndex,
  isColorAttribute,
  variationAttributes,
  variantDisplayLabel,
} from '../lib/productAttributes'
import { useProductCatalog } from '../context/ProductCatalogContext'
import '../styles/mockup.css'
import '../styles/product.css'
import '../styles/rich-text-editor.css'

export default function ProductPage() {
  const { slug = '' } = useParams()
  const { products } = useProductCatalog()
  const product = products.find((item) => item.slug === slug)
  const related = useMemo(() => {
    const others = products.filter((item) => item.slug !== slug)
    const sameCategory = others.filter((item) => item.category === product?.category)
    const rest = others.filter((item) => item.category !== product?.category)
    return [...sameCategory, ...rest].slice(0, 4)
  }, [products, product?.category, slug])
  const { addToCart, toast } = useCart()
  const { isWishlisted, toggleWishlist } = useWishlist()

  const [qty, setQty] = useState(1)
  const [variantIndex, setVariantIndex] = useState(0)
  const [selectedAttrs, setSelectedAttrs] = useState<Record<string, string>>({})
  const [galleryIndex, setGalleryIndex] = useState(0)
  const [openPanel, setOpenPanel] = useState<'details' | 'shipping'>('details')

  const variants = product?.variants ?? []
  const varAttrs = variationAttributes(product?.attributes ?? [])
  const useAttributePicker =
    varAttrs.length > 0 && variants.some((variant) => variant.attributes && Object.keys(variant.attributes).length > 0)
  const missingAttributes = useAttributePicker
    ? varAttrs.filter((attribute) => !selectedAttrs[attribute.name]).map((attribute) => attribute.name)
    : []
  const matchedVariantIndex = useAttributePicker
    ? missingAttributes.length === 0
      ? findVariantIndex(variants, selectedAttrs)
      : -1
    : variantIndex
  const selectedVariant = matchedVariantIndex >= 0 ? variants[matchedVariantIndex] : undefined
  const selectionComplete =
    !useAttributePicker || (missingAttributes.length === 0 && matchedVariantIndex >= 0)
  const maxQty = selectionComplete ? getMaxPurchaseQty(product, selectedVariant?.id) : null

  useEffect(() => {
    setQty(1)
    setVariantIndex(0)
    setGalleryIndex(0)
    setSelectedAttrs({})
  }, [product?.slug])

  useEffect(() => {
    setQty(1)
  }, [variantIndex, product?.slug])

  useEffect(() => {
    if (!useAttributePicker) return
    const index = matchedVariantIndex
    if (index >= 0 && index !== variantIndex) {
      setVariantIndex(index)
      const matched = variants[index]
      if (matched?.image) {
        const gallery = [
          product?.image,
          ...(product?.gallery ?? []),
          matched.image,
        ].filter(Boolean) as string[]
        const unique = gallery.filter((image, i, list) => list.indexOf(image) === i)
        const imgIndex = unique.indexOf(matched.image)
        if (imgIndex >= 0) setGalleryIndex(imgIndex)
      }
    }
  }, [matchedVariantIndex, useAttributePicker, variants, variantIndex, product?.image, product?.gallery])

  useEffect(() => {
    if (maxQty !== null && qty > maxQty) setQty(Math.max(1, maxQty))
  }, [maxQty, qty])

  if (!product) {
    return <Navigate to="/" replace />
  }

  const price = selectedVariant?.price ?? product.price
  const mrp = selectedVariant?.mrp ?? product.mrp
  const available = isInStock(product, selectedVariant?.id)
  const availabilityText = stockLabel(product, selectedVariant?.id)
  const gallery = [
    product.image,
    ...(product.gallery ?? []).filter((image) => image && image !== product.image),
    ...(selectedVariant?.image ? [selectedVariant.image] : []),
  ].filter((image, index, list) => list.indexOf(image) === index)
  const activeImage = gallery[Math.min(galleryIndex, gallery.length - 1)] || product.image
  const off = discountPct(price, mrp)
  const lineTotal = price * qty
  const wishlisted = isWishlisted(product.name)
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  const pageUrl = `${origin}/product/${product.slug}`
  const seoTitle = product.seoTitle || `${product.name} | My Rare Store`
  const seoDescription = product.seoDescription || product.description
  const ogImage = apiResourceUrl(product.ogImage || product.image)

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    image: gallery.map((image) =>
      image.startsWith('http') ? image : `${origin}${apiResourceUrl(image)}`,
    ),
    sku: selectedVariant?.sku || product.slug,
    brand: { '@type': 'Brand', name: 'My Rare Store' },
    offers: {
      '@type': 'Offer',
      url: pageUrl,
      priceCurrency: 'INR',
      price: price.toFixed(2),
      availability: available
        ? selectedVariant?.allowBackorder && (selectedVariant.stock ?? 0) <= 0
          ? 'https://schema.org/BackOrder'
          : 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    },
  }

  return (
    <>
      <SeoHead
        title={seoTitle}
        description={seoDescription}
        keywords={product.seoKeywords}
        canonical={product.canonicalUrl || pageUrl}
        ogTitle={product.ogTitle || seoTitle}
        ogDescription={product.ogDescription || seoDescription}
        ogImage={ogImage.startsWith('http') ? ogImage : `${origin}${ogImage}`}
        ogType="product"
        jsonLd={jsonLd}
      />
      <SiteHeader />

      <main className="wrap product-page">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <Link to="/shop">Shop All</Link>
          <span>/</span>
          <span>{product.name}</span>
        </nav>

        <section className="pdp">
          <div className="pdp-gallery">
            <div className={`pdp-media ${product.bg}`}>
              <img src={apiResourceUrl(activeImage)} alt={product.name} />
            </div>
            {gallery.length > 1 && (
              <div className="pdp-thumbs" role="list">
                {gallery.map((image, index) => (
                  <button
                    key={`${image}-${index}`}
                    type="button"
                    className={`pdp-thumb${galleryIndex === index ? ' on' : ''}`}
                    onClick={() => setGalleryIndex(index)}
                    aria-label={`View image ${index + 1}`}
                  >
                    <img src={apiResourceUrl(image)} alt="" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="pdp-info">
            <div className="pdp-cat">{product.categoryLabel}</div>
            <h1>{product.name}</h1>
            {/<\/?[a-z][\s\S]*>/i.test(product.description) ? (
              <div
                className="pdp-desc rich-text-content"
                dangerouslySetInnerHTML={{ __html: product.description }}
              />
            ) : (
              <p className="pdp-desc">{product.description}</p>
            )}

            <div className="pdp-price">
              <b>{formatInr(price)}</b>
              <s>{formatInr(mrp)}</s>
              <em>-{off}%</em>
            </div>

            {useAttributePicker ? (
              varAttrs.map((attribute) => (
                <div className="pdp-field" key={attribute.id}>
                  <span className="pdp-label">{attribute.name}</span>
                  <div className="variant-options">
                    {attribute.terms.map((term) => {
                      const active = selectedAttrs[attribute.name] === term.name
                      const probe = { ...selectedAttrs, [attribute.name]: term.name }
                      const candidates = variants.filter((variant) =>
                        Object.entries(probe).every(
                          ([name, value]) => variant.attributes?.[name] === value,
                        ),
                      )
                      const match = candidates[0]
                      const optionInStock = candidates.some((variant) =>
                        isInStock(product, variant.id),
                      )
                      const swatch =
                        term.colorHex ||
                        (isColorAttribute(attribute.name) ? match?.colorHex : undefined)
                      return (
                        <button
                          key={term.id}
                          type="button"
                          className={`variant-chip${active ? ' on' : ''}${
                            optionInStock ? '' : ' sold-out'
                          }`}
                          onClick={() =>
                            setSelectedAttrs((current) => ({
                              ...current,
                              [attribute.name]: term.name,
                            }))
                          }
                        >
                          {swatch ? (
                            <i style={{ background: swatch }} aria-hidden="true" />
                          ) : null}
                          <span>{term.name}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))
            ) : variants.length > 0 ? (
              <div className="pdp-field">
                <span className="pdp-label">Options</span>
                <div className="variant-options">
                  {variants.map((variant, index) => {
                    const label = variantDisplayLabel(variant, index)
                    const optionInStock = isInStock(product, variant.id)
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        className={`variant-chip${variantIndex === index ? ' on' : ''}${
                          optionInStock ? '' : ' sold-out'
                        }`}
                        onClick={() => {
                          setVariantIndex(index)
                          if (variant.image) {
                            const idx = gallery.indexOf(variant.image)
                            if (idx >= 0) setGalleryIndex(idx)
                          }
                        }}
                      >
                        {variant.colorHex ? (
                          <i style={{ background: variant.colorHex }} aria-hidden="true" />
                        ) : null}
                        <span>{label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            ) : null}

            {product.attributes
              ?.filter((attribute) => attribute.visible !== false && !attribute.variation)
              .map((attribute) => (
                <div className="pdp-field" key={`visible-${attribute.id}`}>
                  <span className="pdp-label">{attribute.name}</span>
                  <p className="pdp-attr-terms">
                    {attribute.terms.map((term) => term.name).join(', ')}
                  </p>
                </div>
              ))}

            {availabilityText ? (
              <p className={`pdp-stock${available ? '' : ' out'}`}>{availabilityText}</p>
            ) : null}

            <div className="pdp-field">
              <span className="pdp-label">Quantity</span>
              <div className="qty">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQty((value) => Math.max(1, value - 1))}
                >
                  −
                </button>
                <span>{qty}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={maxQty !== null && qty >= maxQty}
                  onClick={() =>
                    setQty((value) =>
                      maxQty === null ? value + 1 : Math.min(maxQty, value + 1),
                    )
                  }
                >
                  +
                </button>
              </div>
            </div>

            {!selectionComplete ? (
              <p className="pdp-stock out" role="status">
                {missingAttributes.length > 0
                  ? `Please select ${missingAttributes.join(' and ')}.`
                  : 'This combination is unavailable. Please choose another option.'}
              </p>
            ) : null}

            <div className="pdp-actions">
              <button
                type="button"
                className="btn-cart"
                disabled={!selectionComplete || !available || (maxQty !== null && maxQty < 1)}
                onClick={() => {
                  if (!selectionComplete || !selectedVariant) return
                  addToCart(product.name, qty, product.slug, selectedVariant.id)
                }}
              >
                <CartIcon />{' '}
                {available
                  ? `Add to Cart — ${formatInr(lineTotal)}`
                  : selectedVariant?.allowBackorder
                    ? 'Unavailable'
                    : 'Out of stock'}
              </button>
              <button
                type="button"
                className={`btn-wish${wishlisted ? ' on' : ''}`}
                onClick={() => toggleWishlist(product.name)}
              >
                <HeartIcon filled={wishlisted} />
                {wishlisted ? 'Saved' : 'Save to wishlist'}
              </button>
            </div>

            <div className="pdp-accordions">
              <div className={`acc${openPanel === 'details' ? ' open' : ''}`}>
                <button
                  type="button"
                  className="acc-head"
                  onClick={() => setOpenPanel('details')}
                >
                  <span>Details</span>
                  <span>{openPanel === 'details' ? '−' : '+'}</span>
                </button>
                {openPanel === 'details' && (
                  <ul className="acc-body">
                    {product.details.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className={`acc${openPanel === 'shipping' ? ' open' : ''}`}>
                <button
                  type="button"
                  className="acc-head"
                  onClick={() => setOpenPanel('shipping')}
                >
                  <span>Shipping & returns</span>
                  <span>{openPanel === 'shipping' ? '−' : '+'}</span>
                </button>
                {openPanel === 'shipping' && (
                  <ul className="acc-body">
                    {product.shipping.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>

        <section className="related">
          <div className="sec-head related-head">
            <h2>You may also like</h2>
          </div>
          <div className="grid">
            {related.map((item) => (
              <ProductCard key={item.slug} product={item} showBadge />
            ))}
          </div>
        </section>
      </main>

      <SiteFooter />
      {toast && <div className="toast">{toast}</div>}
    </>
  )
}
