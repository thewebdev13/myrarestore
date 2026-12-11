const test = require('node:test')
const assert = require('node:assert/strict')
const { calculateCouponDiscount, validateCoupon } = require('./commerce')

const validCoupon = {
  code: 'RARE10',
  type: 'percentage',
  value: 10,
  minSubtotal: 0,
  maxDiscount: null,
  usageLimit: null,
  active: true,
  expiresAt: null,
}

test('validates coupon rules', () => {
  assert.equal(validateCoupon(validCoupon), null)
  assert.match(validateCoupon({ ...validCoupon, code: 'x' }), /3–30/)
  assert.match(validateCoupon({ ...validCoupon, type: 'percentage', value: 101 }), /100/)
})

test('calculates capped coupon discounts and respects limits', () => {
  assert.equal(
    calculateCouponDiscount(
      {
        active: true,
        type: 'percentage',
        value: 20,
        min_subtotal_paise: 10000,
        max_discount_paise: 5000,
        usage_limit: null,
        used_count: 0,
        expires_at: null,
      },
      50000,
    ),
    5000,
  )
  assert.equal(
    calculateCouponDiscount(
      {
        active: true,
        type: 'fixed',
        value: 10000,
        min_subtotal_paise: 0,
        max_discount_paise: null,
        usage_limit: 1,
        used_count: 1,
        expires_at: null,
      },
      50000,
    ),
    0,
  )
})
