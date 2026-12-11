const crypto = require('node:crypto')

const ALGORITHM = 'aes-256-gcm'
const IV_LENGTH = 12

function deriveKey(secret) {
  return crypto.createHash('sha256').update(secret).digest()
}

function encryptSecret(value, secret) {
  if (typeof value !== 'string' || !value) return null
  const iv = crypto.randomBytes(IV_LENGTH)
  const cipher = crypto.createCipheriv(ALGORITHM, deriveKey(secret), iv)
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return [
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    encrypted.toString('base64url'),
  ].join('.')
}

function decryptSecret(value, secret) {
  if (!value) return null
  const parts = value.split('.')
  if (parts.length !== 3) throw new Error('Stored credential is invalid.')
  const [ivValue, authTagValue, encryptedValue] = parts
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    deriveKey(secret),
    Buffer.from(ivValue, 'base64url'),
  )
  decipher.setAuthTag(Buffer.from(authTagValue, 'base64url'))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encryptedValue, 'base64url')),
    decipher.final(),
  ])
  return decrypted.toString('utf8')
}

module.exports = { decryptSecret, encryptSecret }
