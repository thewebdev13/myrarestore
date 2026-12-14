const crypto = require('node:crypto')

const SHIPPING_FEE_PAISE = 9900
const FREE_SHIPPING_THRESHOLD_PAISE = 99900
const MYSTERY_BOX = {
  slug: 'mystery-box',
  name: 'Mystery Box',
  pricePaise: 99900,
  image: '/images/Mystery_banner.png',
}

function validateCustomer(customer) {
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
    return 'Customer details are required.'
  }

  const textFields = [
    ['email', 254],
    ['phone', 30],
    ['firstName', 80],
    ['lastName', 80],
    ['address', 300],
    ['city', 100],
    ['state', 100],
    ['pin', 10],
    ['country', 100],
  ]

  for (const [field, maxLength] of textFields) {
    if (
      typeof customer[field] !== 'string' ||
      !customer[field].trim() ||
      customer[field].length > maxLength
    ) {
      return `${field} is required and must be no longer than ${maxLength} characters.`
    }
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email.trim())) {
    return 'Enter a valid email address.'
  }
  if (!/^[0-9]{6}$/.test(customer.pin.trim())) {
    return 'PIN code must contain 6 digits.'
  }

  return null
}

function validateCartItems(items) {
  if (!Array.isArray(items) || items.length === 0 || items.length > 100) {
    return 'Cart items are required.'
  }

  for (const item of items) {
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.slug !== 'string' ||
      !item.slug ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 99
    ) {
      return 'Each cart item needs a valid slug and quantity.'
    }
    if (
      item.variantId !== undefined &&
      item.variantId !== null &&
      (typeof item.variantId !== 'string' || item.variantId.length > 80)
    ) {
      return 'Each cart item variant id must be a short string.'
    }
  }

  return null
}

function verifyRazorpaySignature(orderId, paymentId, signature, secret) {
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')
  const provided = Buffer.from(signature || '', 'utf8')
  const actual = Buffer.from(expected, 'utf8')
  return provided.length === actual.length && crypto.timingSafeEqual(provided, actual)
}

function orderReceipt(orderId) {
  return `mrs_${orderId}`
}

module.exports = {
  FREE_SHIPPING_THRESHOLD_PAISE,
  MYSTERY_BOX,
  SHIPPING_FEE_PAISE,
  orderReceipt,
  validateCartItems,
  validateCustomer,
  verifyRazorpaySignature,
}
