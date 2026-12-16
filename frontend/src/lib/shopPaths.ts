export function categoryShopHref(slug: string) {
  const value = slug.trim()
  if (!value) return '/shop'
  return `/shop?category=${encodeURIComponent(value)}`
}

export function tagShopHref(tagName: string) {
  const value = tagName.trim()
  if (!value) return '/shop'
  return `/shop?filter=${encodeURIComponent(value)}`
}

export function isCategoryShopHref(href: string) {
  try {
    const url = new URL(href, 'https://example.com')
    return url.pathname === '/shop' && Boolean(url.searchParams.get('category'))
  } catch {
    return false
  }
}

export function categorySlugFromHref(href: string) {
  try {
    const url = new URL(href, 'https://example.com')
    return url.searchParams.get('category') || ''
  } catch {
    return ''
  }
}
