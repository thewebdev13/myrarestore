const crypto = require('node:crypto')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')

const TOKEN_ISSUER = 'myrarestore-api'
const TOKEN_AUDIENCE = 'myrarestore-admin'
const TOKEN_LIFETIME = '1h'
const BCRYPT_ROUNDS = 12
const DUMMY_PASSWORD_HASH = bcrypt.hashSync(crypto.randomBytes(32).toString('hex'), BCRYPT_ROUNDS)

function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase() : ''
}

function validateCredentials(email, password) {
  const normalizedEmail = normalizeEmail(email)
  if (
    normalizedEmail.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
  ) {
    return { error: 'Enter a valid email address.' }
  }
  if (typeof password !== 'string' || password.length < 12) {
    return { error: 'Password must be at least 12 characters.' }
  }
  if (Buffer.byteLength(password, 'utf8') > 72) {
    return { error: 'Password must be no more than 72 bytes.' }
  }
  return { email: normalizedEmail }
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

function signAdminToken(user, secret) {
  return jwt.sign(
    { email: user.email, role: user.role },
    secret,
    {
      algorithm: 'HS256',
      audience: TOKEN_AUDIENCE,
      expiresIn: TOKEN_LIFETIME,
      issuer: TOKEN_ISSUER,
      subject: String(user.id),
    },
  )
}

function verifyAdminToken(token, secret) {
  return jwt.verify(token, secret, {
    algorithms: ['HS256'],
    audience: TOKEN_AUDIENCE,
    issuer: TOKEN_ISSUER,
  })
}

module.exports = {
  hashPassword,
  matchesSetupKey,
  normalizeEmail,
  signAdminToken,
  validateCredentials,
  verifyAdminToken,
  verifyPassword,
}
