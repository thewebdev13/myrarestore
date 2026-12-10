const test = require('node:test')
const assert = require('node:assert/strict')
const { validateProduct } = require('./products')

const validProduct = {
  slug: 'rare-item',
  name: 'Rare Item',
  price: 10,
  mrp: 15,
  bg: 'c-pink',
  image: '/images/item.png',
  tags: ['Gifts'],
  category: 'Gadgets',
  categoryLabel: 'Gadgets · Item',
  description: 'A delightful item.',
  colors: [{ name: 'Pink', hex: '#ff00aa' }],
  details: ['One useful detail'],
  shipping: ['Ships in two days'],
}

test('accepts a valid product', () => {
  assert.equal(validateProduct(validProduct), null)
})

test('rejects invalid prices, unsafe image URLs, and malformed colors', () => {
  assert.match(validateProduct({ ...validProduct, price: 0 }), /positive number/)
  assert.match(validateProduct({ ...validProduct, mrp: 5 }), /equal to or greater/)
  assert.match(validateProduct({ ...validProduct, image: 'javascript:alert(1)' }), /HTTPS URL/)
  assert.match(
    validateProduct({ ...validProduct, colors: [{ name: 'Pink', hex: 'pink' }] }),
    /six-digit hex/,
  )
})
