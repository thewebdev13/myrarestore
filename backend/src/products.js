const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const IMAGE_PATTERN = /^(\/[^\s]*|https:\/\/[^\s]+)$/i

function isString(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength
}

function isStringArray(value, maxItems = 30) {
  return (
    Array.isArray(value) &&
    value.length <= maxItems &&
    value.every((item) => isString(item, 500))
  )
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
    return 'MRP must be a number equal to or greater than the price.'
  }
  if (!isString(product.bg, 40)) return 'Product background is required.'
  if (!isString(product.image, 500) || !IMAGE_PATTERN.test(product.image)) {
    return 'Image must be a root-relative path or an HTTPS URL.'
  }
  if (!isStringArray(product.tags)) return 'Tags must be a list of up to 30 strings.'
  if (!isString(product.category, 100)) return 'Category is required.'
  if (!isString(product.categoryLabel, 150)) return 'Category label is required.'
  if (!isString(product.description, 2000)) return 'Description is required.'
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

  return null
}

module.exports = { validateProduct }
