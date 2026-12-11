const test = require('node:test')
const assert = require('node:assert/strict')
const {
  validateCartItems,
  validateCustomer,
  verifyRazorpaySignature,
} = require('./payments')

test('validates checkout customer and cart details', () => {
  assert.equal(validateCartItems([{ slug: 'rare-item', quantity: 2 }]), null)
  assert.match(validateCartItems([{ slug: '', quantity: 1 }]), /valid slug/)
  assert.match(validateCustomer({}), /email is required/)
})

test('verifies Razorpay signatures with timing-safe comparison', () => {
  const crypto = require('node:crypto')
  const secret = 'test-secret'
  const signature = crypto
    .createHmac('sha256', secret)
    .update('order_123|pay_456')
    .digest('hex')
  assert.equal(verifyRazorpaySignature('order_123', 'pay_456', signature, secret), true)
  assert.equal(verifyRazorpaySignature('order_123', 'pay_456', 'invalid', secret), false)
})
