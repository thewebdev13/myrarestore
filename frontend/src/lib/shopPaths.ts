export function slugifyCategory(value: string) {
  return value
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

type CategoryRef = {
  slug: string
  name: string
  label?: string
  parentId?: number | null
  id?: number
}

type ProductCategoryRef = {
  category?: string
  categoryLabel?: string
  categories?: string[]
}

function categoryKeys(category: CategoryRef) {
  return [category.slug, category.name, category.label ?? '']
    .map((value) => slugifyCategory(value))
    .filter(Boolean)
}

/** True when a product belongs to the category permalink, including child categories. */
export function productMatchesCategory(
  product: ProductCategoryRef,
  categorySlug: string,
  taxonomy: CategoryRef[] = [],
) {
  const target = slugifyCategory(decodeURIComponent(categorySlug))
  if (!target) return true

  const matched = taxonomy.find((item) => categoryKeys(item).includes(target))
  const accepted = new Set<string>([target])
  if (matched) {
    for (const key of categoryKeys(matched)) accepted.add(key)
    if (matched.id != null) {
      const queue = [matched.id]
      const seen = new Set<number>()
      while (queue.length) {
        const parentId = queue.shift()!
        if (seen.has(parentId)) continue
        seen.add(parentId)
        for (const child of taxonomy) {
          if (child.parentId === parentId && child.id != null) {
            for (const key of categoryKeys(child)) accepted.add(key)
            queue.push(child.id)
          }
        }
      }
    }
  }

  const labelHead = (product.categoryLabel ?? '').split('·')[0]
  const productKeys = [
    product.category ?? '',
    labelHead,
    ...(product.categories ?? []),
  ]
    .map((value) => slugifyCategory(value))
    .filter(Boolean)

  return productKeys.some((key) => {
    if (accepted.has(key)) return true
    // Legacy accent slugs such as home-d-cor vs home-decor.
    const compact = key.replace(/-/g, '')
    return [...accepted].some((item) => {
      const other = item.replace(/-/g, '')
      return compact === other || (compact.length > 4 && other.length > 4 && (compact.includes(other) || other.includes(compact) || levenshteinClose(compact, other)))
    })
  })
}

function levenshteinClose(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  let j = 0
  let edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1
      j += 1
      continue
    }
    edits += 1
    if (edits > 1) return false
    if (a.length > b.length) i += 1
    else if (b.length > a.length) j += 1
    else {
      i += 1
      j += 1
    }
  }
  edits += a.length - i + b.length - j
  return edits <= 1
}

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
