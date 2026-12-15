const crypto = require('node:crypto')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

const TOKEN_ISSUER = 'myrarestore-api'
const ADMIN_TOKEN_AUDIENCE = 'myrarestore-admin'
const CUSTOMER_TOKEN_AUDIENCE = 'myrarestore-customer'
const TOKEN_LIFETIME = '1h'
const BCRYPT_ROUNDS = 12
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), BCRYPT_ROUNDS)

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

function validateEmail(email) {
  const normalizedEmail = normalizeEmail(email)
  if (
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    return { error: 'Enter a valid email address.' }
  }
  return { email: normalizedEmail }
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 12) {
    return { error: 'Password must be at least 12 characters.' }
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return { error: 'Password must be no more than 72 bytes.' }
  }
  return {}
}

function validateCredentials(email, password) {
  const emailResult = validateEmail(email)
  if (emailResult.error) return emailResult
  const passwordResult = validatePassword(password)
  if (passwordResult.error) return passwordResult
  return { email: emailResult.email }
}

function matchesSetupKey(provided, expected) {
  if (typeof provided !== 'string' || typeof expected !== 'string') return false
  const providedDigest = crypto.createHash('sha256').update(provided).digest()
  const expectedDigest = crypto.createHash('sha256').update(expected).digest()
  return crypto.timingSafeEqual(providedDigest, expectedDigest)
}

async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS)
}

async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash || DUMMY_PASSWORD_HASH)
}

function signToken(user, secret, audience) {
  return jwt.sign(
    { email: user.email, role: user.role },
    secret,
    {
      algorithm: 'HS256',
      audience,
      expiresIn: TOKEN_LIFETIME,
      issuer: TOKEN_ISSUER,
      subject: String(user.id),
    },
  )
}

function verifyToken(token, secret, audience) {
  return jwt.verify(token, secret, {
    algorithms: ['HS256'],
    audience,
    issuer: TOKEN_ISSUER,
  })
}

const signAdminToken = (user, secret) =>
  signToken(user, secret, ADMIN_TOKEN_AUDIENCE)
const verifyAdminToken = (token, secret) =>
  verifyToken(token, secret, ADMIN_TOKEN_AUDIENCE)
const signCustomerToken = (user, secret) =>
  signToken(user, secret, CUSTOMER_TOKEN_AUDIENCE)
const verifyCustomerToken = (token, secret) =>
  verifyToken(token, secret, CUSTOMER_TOKEN_AUDIENCE)

module.exports = {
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
}
