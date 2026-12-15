const test = require('node:test')
const assert = require('node:assert/strict')
const {
  hashPassword,
  matchesSetupKey,
  normalizeEmail,
  signAdminToken,
  signCustomerToken,
  validateCredentials,
  validateEmail,
  validatePassword,
  verifyAdminToken,
  verifyCustomerToken,
  verifyPassword,
} = require('./auth')

test('keeps admin and customer tokens isolated', () => {
  const secret = 'test-secret-that-is-at-least-32-bytes'
  const user = { id: 42, email: 'person@example.com', role: 'customer' }
  const customerToken = signCustomerToken(user, secret)
  assert.equal(verifyCustomerToken(customerToken, secret).role, 'customer')
  assert.throws(() => verifyAdminToken(customerToken, secret))
})

test('normalizes email and enforces password length and bcrypt byte limits', () => {
  assert.equal(normalizeEmail(' Admin@Example.com '), 'admin@example.com')
  assert.deepEqual(validateCredentials('Admin@Example.com', 'correct horse battery'), {
    email: 'admin@example.com',
  })
  assert.match(validateCredentials('bad-email', 'correct horse battery').error, /email/)
  assert.match(validateCredentials('admin@example.com', 'short').error, /12 characters/)
  assert.match(
    validateCredentials('admin@example.com', 'é'.repeat(37)).error,
    /72 bytes/,
  )
  assert.deepEqual(validateEmail(' Admin@Example.com '), { email: 'admin@example.com' })
  assert.match(validateEmail('bad-email').error, /email/)
  assert.equal(validatePassword('correct horse battery').error, undefined)
  assert.match(validatePassword('short').error, /12 characters/)
})

test('compares admin setup keys and hashes passwords', async () => {
  assert.equal(matchesSetupKey('the-setup-key', 'the-setup-key'), true)
  assert.equal(matchesSetupKey('wrong-key', 'the-setup-key'), false)
  assert.equal(matchesSetupKey(undefined, 'the-setup-key'), false)

  const hash = await hashPassword('a long password')
  assert.equal(await verifyPassword('a long password', hash), true)
  assert.equal(await verifyPassword('a different password', hash), false)
})

test('signs admin tokens with the expected issuer, audience, and role', () => {
  const secret = 'a-test-secret-that-is-at-least-32-bytes-long'
  const token = signAdminToken({ id: 7, email: 'admin@example.com', role: 'admin' }, secret)
  const claims = verifyAdminToken(token, secret)

  assert.equal(claims.sub, '7')
  assert.equal(claims.email, 'admin@example.com')
  assert.equal(claims.role, 'admin')
  assert.throws(() => verifyAdminToken(token, 'a-different-test-secret-that-is-32-bytes'))
})
