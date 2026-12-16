const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const IMAGE_PATTERN = /^(\/[^\s]*|https:\/\/[^\s]+)$/i

function isString(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength
}

function isOptionalString(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength
}

function isStringArray(value, maxItems = 30) {
  return (
    Array.isArray(value) &&
    value.length <= maxItems &&
    value.every((item) => isString(item, 500))
  )
}

function variantDisplayLabel(variant) {
  if (variant?.attributes && typeof variant.attributes === 'object' && !Array.isArray(variant.attributes)) {
    const values = Object.values(variant.attributes).filter(
      (value) => typeof value === 'string' && value.trim(),
    )
    if (values.length > 0) return values.join(' / ')
  }
  return [variant?.size, variant?.color].filter(Boolean).join(' / ')
}

function validateAttributes(attributes) {
  if (attributes === undefined) return null
  if (!Array.isArray(attributes) || attributes.length > 20) {
    return 'Attributes must be a list of up to 20 items.'
  }
  for (const attribute of attributes) {
    if (!attribute || typeof attribute !== 'object' || Array.isArray(attribute)) {
      return 'Each attribute must be an object.'
    }
    if (!isString(attribute.id, 80)) return 'Each attribute needs an id.'
    if (!isString(attribute.name, 80)) return 'Each attribute needs a name.'
    if (attribute.visible !== undefined && typeof attribute.visible !== 'boolean') {
      return 'Attribute visible must be a boolean.'
    }
    if (attribute.variation !== undefined && typeof attribute.variation !== 'boolean') {
      return 'Attribute variation must be a boolean.'
    }
    if (!Array.isArray(attribute.terms) || attribute.terms.length > 50) {
      return 'Each attribute can have up to 50 terms.'
    }
    for (const term of attribute.terms) {
      if (!term || typeof term !== 'object' || Array.isArray(term)) {
        return 'Each attribute term must be an object.'
      }
      if (!isString(term.id, 80)) return 'Each attribute term needs an id.'
      if (!isString(term.name, 80)) return 'Each attribute term needs a name.'
      if (
        term.colorHex !== undefined &&
        term.colorHex !== '' &&
        (typeof term.colorHex !== 'string' || !/^#[0-9a-f]{6}$/i.test(term.colorHex))
      ) {
        return 'Attribute term colour hex must be a six-digit hex value.'
      }
    }
  }
  return null
}

function validateVariants(variants) {
  if (variants === undefined) return null
  if (!Array.isArray(variants) || variants.length > 50) {
    return 'Variants must be a list of up to 50 items.'
  }
  for (const variant of variants) {
    if (!variant || typeof variant !== 'object' || Array.isArray(variant)) {
      return 'Each variant must be an object.'
    }
    if (!isString(variant.id, 80)) return 'Each variant needs an id.'
    if (variant.sku !== undefined && !isOptionalString(variant.sku, 80)) {
      return 'Variant SKU is too long.'
    }
    if (variant.size !== undefined && !isOptionalString(variant.size, 80)) {
      return 'Variant size is too long.'
    }
    if (variant.color !== undefined && !isOptionalString(variant.color, 80)) {
      return 'Variant colour is too long.'
    }
    if (
      variant.colorHex !== undefined &&
      variant.colorHex !== '' &&
      (typeof variant.colorHex !== 'string' || !/^#[0-9a-f]{6}$/i.test(variant.colorHex))
    ) {
      return 'Variant colour hex must be a six-digit hex value.'
    }
    if (variant.attributes !== undefined) {
      if (
        !variant.attributes ||
        typeof variant.attributes !== 'object' ||
        Array.isArray(variant.attributes)
      ) {
        return 'Variant attributes must be an object map.'
      }
      const entries = Object.entries(variant.attributes)
      if (entries.length > 20) return 'Variant attributes are limited to 20 keys.'
      for (const [key, value] of entries) {
        if (!isString(key, 80) || !isString(String(value), 80)) {
          return 'Variant attribute keys and values must be short text.'
        }
      }
    }
    if (!Number.isFinite(variant.price) || variant.price <= 0) {
      return 'Each variant needs a positive price.'
    }
    if (!Number.isFinite(variant.mrp) || variant.mrp < variant.price) {
      return 'Each variant regular price must be equal to or greater than its sale price.'
    }
    if (
      variant.stock !== undefined &&
      (!Number.isInteger(variant.stock) || variant.stock < 0 || variant.stock > 1000000)
    ) {
      return 'Variant stock must be a non-negative integer.'
    }
    if (variant.allowBackorder !== undefined && typeof variant.allowBackorder !== 'boolean') {
      return 'Variant allowBackorder must be a boolean.'
    }
    if (
      variant.image !== undefined &&
      variant.image !== '' &&
      (!isString(variant.image, 500) || !IMAGE_PATTERN.test(variant.image))
    ) {
      return 'Variant image must be a root-relative path or an HTTPS URL.'
    }
  }
  return null
}

function validateGallery(gallery) {
  if (gallery === undefined) return null
  if (!Array.isArray(gallery) || gallery.length > 20) {
    return 'Gallery must be a list of up to 20 images.'
  }
  for (const image of gallery) {
    if (!isString(image, 500) || !IMAGE_PATTERN.test(image)) {
      return 'Gallery images must be root-relative paths or HTTPS URLs.'
    }
  }
  return null
}

function validateProduct(product) {
  if (!product || typeof product !== 'object' || Array.isArray(product)) {
    return 'Product must be an object.'
  }

  if (!isString(product.slug, 120) || !SLUG_PATTERN.test(product.slug)) {
    return 'Slug must contain lowercase letters, numbers, and hyphens only.'
  }
  if (!isString(product.name, 200)) return 'Name is required (maximum 200 characters).'
  if (!Number.isFinite(product.price) || product.price <= 0) {
    return 'Price must be a positive number.'
  }
  if (!Number.isFinite(product.mrp) || product.mrp < product.price) {
    return 'Regular price must be equal to or greater than the sale price.'
  }
  if (product.bg !== undefined && !isOptionalString(product.bg, 40)) {
    return 'Product background class is too long.'
  }
  if (!isString(product.image, 500) || !IMAGE_PATTERN.test(product.image)) {
    return 'Image must be a root-relative path or an HTTPS URL.'
  }
  const galleryError = validateGallery(product.gallery)
  if (galleryError) return galleryError
  if (!isStringArray(product.tags)) return 'Tags must be a list of up to 30 strings.'
  if (product.categories !== undefined) {
    if (
      !Array.isArray(product.categories) ||
      product.categories.length > 20 ||
      !product.categories.every((item) => isString(item, 100))
    ) {
      return 'Categories must be a list of up to 20 category slugs or names.'
    }
  }
  const hasCategories =
    Array.isArray(product.categories) &&
    product.categories.some((item) => typeof item === 'string' && item.trim())
  if (!hasCategories) {
    if (!isString(product.category, 100)) return 'Select at least one category.'
    if (!isString(product.categoryLabel, 150)) return 'Category label is required.'
  } else {
    if (product.category !== undefined && !isOptionalString(product.category, 100)) {
      return 'Category is too long.'
    }
    if (product.categoryLabel !== undefined && !isOptionalString(product.categoryLabel, 150)) {
      return 'Category label is too long.'
    }
  }
  if (!isString(product.description, 20000)) return 'Description is required.'
  if (
    !Array.isArray(product.colors) ||
    product.colors.length > 20 ||
    !product.colors.every(
      (color) =>
        color &&
        isString(color.name, 80) &&
        typeof color.hex === 'string' &&
        /^#[0-9a-f]{6}$/i.test(color.hex),
    )
  ) {
    return 'Colors must contain a name and a six-digit hex color.'
  }
  const attributesError = validateAttributes(product.attributes)
  if (attributesError) return attributesError
  const variantsError = validateVariants(product.variants)
  if (variantsError) return variantsError
  if (!isStringArray(product.details)) return 'Details must be a list of up to 30 strings.'
  if (!isStringArray(product.shipping)) return 'Shipping must be a list of up to 30 strings.'
  for (const [field, max] of [
    ['shippingWeightGrams', 100000],
    ['shippingLengthCm', 500],
    ['shippingWidthCm', 500],
    ['shippingHeightCm', 500],
  ]) {
    if (
      product[field] !== undefined &&
      (!Number.isFinite(product[field]) || product[field] <= 0 || product[field] > max)
    ) {
      return `${field} must be greater than zero and no larger than ${max}.`
    }
  }

  for (const [field, max] of [
    ['seoTitle', 70],
    ['seoDescription', 320],
    ['seoKeywords', 300],
    ['canonicalUrl', 500],
    ['ogTitle', 100],
    ['ogDescription', 320],
    ['ogImage', 500],
  ]) {
    if (product[field] !== undefined && !isOptionalString(product[field], max)) {
      return `${field} must be ${max} characters or fewer.`
    }
  }
  if (
    product.ogImage &&
    product.ogImage.trim() &&
    !IMAGE_PATTERN.test(product.ogImage.trim()) &&
    !/^https?:\/\//i.test(product.ogImage.trim())
  ) {
    return 'OG image must be a path or URL.'
  }

  return null
}

function validateSeoSettings(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'SEO settings are required.'
  }
  for (const [field, max] of [
    ['siteTitle', 120],
    ['metaDescription', 320],
    ['metaKeywords', 400],
    ['ogImage', 500],
    ['twitterHandle', 80],
    ['organizationName', 120],
    ['organizationUrl', 500],
  ]) {
    if (typeof body[field] !== 'string' || body[field].length > max) {
      return `${field} must be a string of up to ${max} characters.`
    }
  }
  return null
}

function toSeoSettings(row) {
  return {
    siteTitle: row?.site_title || 'My Rare Store | Ordinary Ends Here',
    metaDescription:
      row?.meta_description ||
      'A curated collection of rare, fun and unique finds you will not get everywhere.',
    metaKeywords: row?.meta_keywords || 'rare finds, unique gifts, my rare store',
    ogImage: row?.og_image || '/logo.jpg',
    twitterHandle: row?.twitter_handle || '',
    organizationName: row?.organization_name || 'My Rare Store',
    organizationUrl: row?.organization_url || '',
  }
}

module.exports = {
  validateProduct,
  validateSeoSettings,
  toSeoSettings,
  variantDisplayLabel,
}
