function validateCoupon(coupon) {
  if (!coupon || typeof coupon !== 'object' || Array.isArray(coupon)) {
    return 'Coupon details are required.'
  }

  if (
    typeof coupon.code !== 'string' ||
    !/^[-A-Z0-9]{3,30}$/i.test(coupon.code.trim())
  ) {
    return 'Coupon code must contain 3–30 letters, numbers, or hyphens.'
  }
  if (!['percentage', 'fixed'].includes(coupon.type)) {
    return 'Coupon type must be percentage or fixed.'
  }
  if (!Number.isFinite(coupon.value) || coupon.value <= 0) {
    return 'Coupon value must be greater than zero.'
  }
  if (coupon.type === 'percentage' && coupon.value > 100) {
    return 'Percentage discounts cannot exceed 100%.'
  }
  if (
    !Number.isInteger(coupon.minSubtotal) ||
    coupon.minSubtotal < 0 ||
    coupon.minSubtotal > 10000000
  ) {
    return 'Minimum subtotal must be a whole number between 0 and 10,000,000 paise.'
  }
  if (
    coupon.maxDiscount !== null &&
    (!Number.isInteger(coupon.maxDiscount) ||
      coupon.maxDiscount < 1 ||
      coupon.maxDiscount > 10000000)
  ) {
    return 'Maximum discount must be a positive whole number in paise.'
  }
  if (
    coupon.usageLimit !== null &&
    (!Number.isInteger(coupon.usageLimit) ||
      coupon.usageLimit < 1 ||
      coupon.usageLimit > 1000000)
  ) {
    return 'Usage limit must be a positive whole number.'
  }
  if (
    coupon.expiresAt !== null &&
    (typeof coupon.expiresAt !== 'string' || Number.isNaN(Date.parse(coupon.expiresAt)))
  ) {
    return 'Expiration date is invalid.'
  }

  return null
}

function calculateCouponDiscount(coupon, subtotalPaise) {
  if (!coupon || !coupon.active || subtotalPaise < coupon.min_subtotal_paise) return 0
  if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= Date.now()) return 0
  if (coupon.usage_limit !== null && coupon.used_count >= coupon.usage_limit) return 0

  const discount =
    coupon.type === 'percentage'
      ? Math.round((subtotalPaise * coupon.value) / 100)
      : coupon.value
  const capped = coupon.max_discount_paise
    ? Math.min(discount, coupon.max_discount_paise)
    : discount
  return Math.min(capped, subtotalPaise)
}

module.exports = { calculateCouponDiscount, validateCoupon }
