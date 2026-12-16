/** WordPress-style category permalink: /category/home-decor */
export function categoryShopHref(slug: string) {
  const value = slug.trim()
  if (!value) return '/shop'
  return `/category/${encodeURIComponent(value)}`
}

export function tagShopHref(tagName: string) {
  const value = tagName.trim()
  if (!value) return '/shop'
  return `/shop?filter=${encodeURIComponent(value)}`
}

export function isCategoryShopHref(href: string) {
  try {
    const url = new URL(href, 'https://example.com')
    if (url.pathname.startsWith('/category/') && url.pathname !== '/category/') return true
    return url.pathname === '/shop' && Boolean(url.searchParams.get('category'))
  } catch {
    return false
  }
}

export function categorySlugFromHref(href: string) {
  try {
    const url = new URL(href, 'https://example.com')
    if (url.pathname.startsWith('/category/')) {
      const slug = decodeURIComponent(url.pathname.replace(/^\/category\//, '').replace(/\/$/, ''))
      return slug || ''
    }
    return url.searchParams.get('category') || ''
  } catch {
    return ''
  }
}
