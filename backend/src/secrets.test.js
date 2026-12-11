const test = require('node:test')
const assert = require('node:assert/strict')
const { decryptSecret, encryptSecret } = require('./secrets')

test('encrypts and decrypts credentials with authenticated encryption', () => {
  const secret = 'a-server-secret-that-is-at-least-32-bytes'
  const encrypted = encryptSecret('rzp_test_secret', secret)
  assert.notEqual(encrypted, 'rzp_test_secret')
  assert.equal(decryptSecret(encrypted, secret), 'rzp_test_secret')
})

test('rejects credentials encrypted with a different server secret', () => {
  const encrypted = encryptSecret('rzp_test_secret', 'first-server-secret-32-bytes-long')
  assert.throws(
    () => decryptSecret(encrypted, 'second-server-secret-32-bytes-long'),
    /Unsupported state|authenticate/i,
  )
})
