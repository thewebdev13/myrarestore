const test = require('node:test')
const assert = require('node:assert/strict')
const {
  calculateShipping,
  validateShippingSettings,
} = require('./shipping')

const settings = {
  enabled: true,
  provider: 'manual',
  flatFeePaise: 9900,
  freeThresholdPaise: 99900,
  serviceablePins: ['560001'],
  pickupPostcode: '',
  pickupLocation: 'Primary',
  defaultWeightGrams: 500,
  defaultLengthCm: 20,
  defaultWidthCm: 15,
  defaultHeightCm: 10,
  autoCreateShipment: false,
}

test('validates shipping settings', () => {
  assert.equal(validateShippingSettings(settings), null)
  assert.match(
    validateShippingSettings({ ...settings, serviceablePins: ['12345'] }),
    /six-digit/,
  )
})

test('calculates PIN eligibility and free shipping', () => {
  assert.deepEqual(calculateShipping(settings, 50000, '560001'), {
    serviceable: true,
    feePaise: 9900,
    reason: 'Flat shipping fee',
  })
  assert.deepEqual(calculateShipping(settings, 99900, '560001'), {
    serviceable: true,
    feePaise: 0,
    reason: 'Free shipping',
  })
  assert.equal(calculateShipping(settings, 50000, '110001').serviceable, false)
})
