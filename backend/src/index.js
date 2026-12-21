require('dotenv').config()

const crypto = require('node:crypto')
const cors = require('cors')
const express = require('express')
const cookieParser = require('cookie-parser')
const rateLimit = require('express-rate-limit')
const jwt = require('jsonwebtoken')
const multer = require('multer')
const Razorpay = require('razorpay')
const expressStatic = require('express').static
const {
  hashPassword,
  matchesSetupKey,
  signAdminToken,
  signCustomerToken,
  validateCredentials,
  validateEmail,
  validatePassword,
  verifyAdminToken,
  verifyCustomerToken,
  verifyPassword,
} = require('./auth')
const { initializeDatabase, pool, toProduct } = require('./db')
const { toHomeContent, validateHomeContent } = require('./content')
const {
  toSeoSettings,
  validateProduct,
  validateSeoSettings,
  variantDisplayLabel,
} = require('./products')
const {
  sanitizeSiteSettings,
  toSiteSettings,
  validateSiteSettings,
} = require('./site-settings')
const {
  normalizeParentId,
  toCategory,
  toCmsPage,
  toEmailTemplate,
  toTag,
  validateCategory,
  validateCmsPage,
  validateEmailTemplate,
  validateTag,
} = require('./cms')

async function resolveTaxonomyParentId(table, parentId, selfId = null) {
  const normalized = normalizeParentId(parentId)
  if (normalized === undefined) return { error: 'Parent is invalid.' }
  if (normalized === null) return { parentId: null }
  if (selfId != null && Number(selfId) === normalized) {
    return { error: 'An item cannot be its own parent.' }
  }
  const { rows } = await pool.query(`SELECT id, parent_id FROM ${table}`)
  const byId = new Map(rows.map((row) => [Number(row.id), row.parent_id == null ? null : Number(row.parent_id)]))
  if (!byId.has(normalized)) return { error: 'Parent not found.' }
  if (selfId != null) {
    let cursor = normalized
    const seen = new Set()
    while (cursor != null) {
      if (Number(cursor) === Number(selfId)) {
        return { error: 'Parent would create a circular hierarchy.' }
      }
      if (seen.has(cursor)) break
      seen.add(cursor)
      cursor = byId.get(cursor) ?? null
    }
  }
  return { parentId: normalized }
}
const { calculateCouponDiscount, validateCoupon } = require('./commerce')
const { hasPermission, ROLE_PERMISSIONS, validateUser } = require('./roles')
const { decryptSecret, encryptSecret } = require('./secrets')
const { MEDIA_DIR, deleteImage, storeImage, upload } = require('./media')
const {
  calculateShipping,
  toShippingSettings,
  validateShippingSettings,
} = require('./shipping')
const {
  clearShiprocketToken,
  createShiprocketShipment,
  trackShiprocketShipment,
} = require('./shipping-provider')
const {
  MYSTERY_BOX,
  orderReceipt,
  validateCartItems,
  validateCustomer,
  verifyRazorpaySignature,
} = require('./payments')
const { loadEmailSettings, sendTemplatedEmail, sendTestEmail, sendWelcomeEmail } = require('./mail')
const { validateEmailSettings } = require('./email-settings')

const app = express()
app.set('trust proxy', 'loopback');
const PORT = process.env.PORT || 4000
const HOST = process.env.NODE_ENV === 'development' ? '127.0.0.1' : '0.0.0.0'
const CLIENT_ORIGINS = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)
const JWT_SECRET = process.env.JWT_SECRET
const ADMIN_SETUP_KEY = process.env.ADMIN_SETUP_KEY
const ADMIN_COOKIE = 'myrarestore_admin'
const CUSTOMER_COOKIE = 'myrarestore_customer'
const COOKIE_SAME_SITE = process.env.COOKIE_SAME_SITE || 'strict'
const COOKIE_SECURE =
  process.env.COOKIE_SECURE === 'true' ||
  (process.env.COOKIE_SECURE !== 'false' && process.env.NODE_ENV === 'production')

if (!['lax', 'strict', 'none'].includes(COOKIE_SAME_SITE)) {
  throw new Error('COOKIE_SAME_SITE must be lax, strict, or none.')
}
if (COOKIE_SAME_SITE === 'none' && !COOKIE_SECURE) {
  throw new Error('COOKIE_SECURE must be true when COOKIE_SAME_SITE is none.')
}

const COOKIE_OPTIONS = {
  httpOnly: true,
  maxAge: 60 * 60 * 1000,
  path: '/api',
  sameSite: COOKIE_SAME_SITE,
  secure: COOKIE_SECURE,
}

if (!JWT_SECRET || Buffer.byteLength(JWT_SECRET) < 32) {
  throw new Error('JWT_SECRET must be set to a random value of at least 32 bytes.')
}
if (!ADMIN_SETUP_KEY || Buffer.byteLength(ADMIN_SETUP_KEY) < 32) {
  throw new Error('ADMIN_SETUP_KEY must be set to a random value of at least 32 bytes.')
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || CLIENT_ORIGINS.includes(origin)) return callback(null, true)
      return callback(new Error('The request origin is not allowed.'))
    },
    credentials: true,
  }),
)
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())
app.use('/api/media', expressStatic(MEDIA_DIR, { fallthrough: false, maxAge: '7d' }))

async function getPaymentCredentials() {
  const { rows } = await pool.query(
    `SELECT razorpay_key_id_encrypted, razorpay_key_secret_encrypted
       FROM store_settings
      WHERE id = 1`,
  )
  const settings = rows[0]
  const keyId =
    (settings?.razorpay_key_id_encrypted &&
      decryptSecret(settings.razorpay_key_id_encrypted, JWT_SECRET)) ||
    process.env.RAZORPAY_KEY_ID ||
    null
  const keySecret =
    (settings?.razorpay_key_secret_encrypted &&
      decryptSecret(settings.razorpay_key_secret_encrypted, JWT_SECRET)) ||
    process.env.RAZORPAY_KEY_SECRET ||
    null
  return { keyId, keySecret }
}

async function getRazorpay() {
  const { keyId, keySecret } = await getPaymentCredentials()
  if (!keyId || !keySecret) {
    throw Object.assign(new Error('Razorpay is not configured.'), { status: 503 })
  }
  return { client: new Razorpay({ key_id: keyId, key_secret: keySecret }), keyId }
}

async function getStoreSettings() {
  const { rows } = await pool.query(
    'SELECT razorpay_enabled, cod_enabled FROM store_settings WHERE id = 1',
  )
  return rows[0] ?? { razorpay_enabled: true, cod_enabled: true }
}

async function getShippingSettings() {
  const { rows } = await pool.query('SELECT * FROM shipping_settings WHERE id = 1')
  return rows[0] ? toShippingSettings(rows[0]) : null
}

async function getShippingCredentials() {
  const { rows } = await pool.query(
    `SELECT shiprocket_email_encrypted, shiprocket_password_encrypted
       FROM shipping_settings
      WHERE id = 1`,
  )
  const settings = rows[0]
  return {
    email:
      (settings?.shiprocket_email_encrypted &&
        decryptSecret(settings.shiprocket_email_encrypted, JWT_SECRET)) ||
      process.env.SHIPROCKET_EMAIL ||
      '',
    password:
      (settings?.shiprocket_password_encrypted &&
        decryptSecret(settings.shiprocket_password_encrypted, JWT_SECRET)) ||
      process.env.SHIPROCKET_PASSWORD ||
      '',
  }
}

async function createShipmentForOrder(orderId) {
  const settings = await getShippingSettings()
  if (settings.provider !== 'shiprocket') {
    throw Object.assign(new Error('Select Shiprocket in Shipping settings first.'), {
      status: 400,
    })
  }
  const credentials = await getShippingCredentials()
  if (!credentials.email || !credentials.password) {
    throw Object.assign(new Error('Shiprocket credentials are not configured.'), {
      status: 400,
    })
  }
  const { rows } = await pool.query(
    `SELECT id, created_at, payment_method, amount_paise, customer, items
       FROM orders
      WHERE id = $1`,
    [orderId],
  )
  if (rows.length === 0) {
    throw Object.assign(new Error('Order not found.'), { status: 404 })
  }
  const shipment = await createShiprocketShipment(rows[0], settings, credentials)
  const updated = await pool.query(
    `UPDATE orders
        SET fulfillment_status = 'shipped',
            shipping_provider = 'shiprocket',
        shipping_provider_order_id = $2,
            tracking_number = $1,
            shipped_at = NOW(),
            updated_at = NOW()
      WHERE id = $3
      RETURNING id, fulfillment_status, shipping_provider, tracking_number, shipped_at`,
    [shipment.trackingNumber, shipment.providerOrderId, orderId],
  )
  return { ...updated.rows[0], providerOrderId: shipment.providerOrderId }
}

async function resolveCartItems(requestedItems) {
  const slugs = [...new Set(requestedItems.map((item) => item.slug))]
  const { rows: products } = await pool.query(
    `SELECT slug, name, price, image, variants, shipping_weight_grams,
            shipping_length_cm, shipping_width_cm, shipping_height_cm
       FROM products
      WHERE slug = ANY($1::text[])`,
    [slugs.filter((slug) => slug !== MYSTERY_BOX.slug)],
  )
  const productBySlug = new Map(products.map((product) => [product.slug, product]))
  return requestedItems.map((item) => {
    if (item.slug === MYSTERY_BOX.slug) {
      return { ...MYSTERY_BOX, quantity: item.quantity }
    }
    const product = productBySlug.get(item.slug)
    if (!product) {
      throw Object.assign(new Error('A cart item is no longer available.'), { status: 409 })
    }

    const variants = Array.isArray(product.variants) ? product.variants : []
    let variant = null
    if (item.variantId) {
      variant = variants.find((entry) => entry && entry.id === item.variantId) || null
      if (!variant) {
        throw Object.assign(new Error('A selected product option is no longer available.'), {
          status: 409,
        })
      }
    } else if (variants.length === 1) {
      variant = variants[0]
    }

    if (variant && typeof variant.stock === 'number' && !variant.allowBackorder) {
      if (variant.stock <= 0) {
        throw Object.assign(new Error(`${product.name} is out of stock.`), { status: 409 })
      }
      if (item.quantity > variant.stock) {
        throw Object.assign(
          new Error(
            `Only ${variant.stock} unit${variant.stock === 1 ? '' : 's'} of ${product.name} ${
              variantDisplayLabel(variant) ? `(${variantDisplayLabel(variant)}) ` : ''
            }are available.`,
          ),
          { status: 409 },
        )
      }
    }

    const unitPrice = Number(variant?.price ?? product.price)
    const labelParts = variant ? variantDisplayLabel(variant) : ''
    const displayName = labelParts ? `${product.name} (${labelParts})` : product.name

    return {
      slug: product.slug,
      variantId: variant?.id || null,
      name: displayName,
      pricePaise: Math.round(unitPrice * 100),
      image: variant?.image || product.image,
      weightGrams: product.shipping_weight_grams,
      lengthCm: Number(product.shipping_length_cm),
      widthCm: Number(product.shipping_width_cm),
      heightCm: Number(product.shipping_height_cm),
      quantity: item.quantity,
    }
  })
}

function couponValues(coupon) {
  return [
    coupon.code.trim().toUpperCase(),
    coupon.type,
    coupon.type === 'fixed' ? coupon.value * 100 : coupon.value,
    coupon.minSubtotal,
    coupon.maxDiscount,
    coupon.usageLimit,
    coupon.active,
    coupon.expiresAt,
  ]
}

function toCoupon(row) {
  return {
    id: row.id,
    code: row.code,
    type: row.type,
    value: row.type === 'fixed' ? row.value / 100 : row.value,
    minSubtotal: row.min_subtotal_paise,
    maxDiscount: row.max_discount_paise,
    usageLimit: row.usage_limit,
    usedCount: row.used_count,
    active: row.active,
    expiresAt: row.expires_at,
  }
}

function createOrderId() {
  return `MRS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
}

function storefrontOrigin() {
  const origin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((value) => value.trim())
    .find(Boolean)
  return (origin || 'http://localhost:5173').replace(/\/$/, '')
}

function hashResetToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Try again later.' },
})
const registrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many setup attempts. Try again later.' },
})
const passwordResetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many password reset attempts. Try again later.' },
})

function clearAdminCookie(res) {
  res.clearCookie(ADMIN_COOKIE, {
    httpOnly: COOKIE_OPTIONS.httpOnly,
    path: COOKIE_OPTIONS.path,
    sameSite: COOKIE_OPTIONS.sameSite,
    secure: COOKIE_OPTIONS.secure,
  })
}

function clearCustomerCookie(res) {
  res.clearCookie(CUSTOMER_COOKIE, {
    httpOnly: COOKIE_OPTIONS.httpOnly,
    path: COOKIE_OPTIONS.path,
    sameSite: COOKIE_OPTIONS.sameSite,
    secure: COOKIE_OPTIONS.secure,
  })
}

async function getAdminFromRequest(req) {
  const token = req.cookies[ADMIN_COOKIE]
  if (!token) return null

  let claims
  try {
    claims = verifyAdminToken(token, JWT_SECRET)
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.NotBeforeError) {
      return null
    }
    throw error
  }

  if (!['admin', 'manager'].includes(claims.role) || !/^\d+$/.test(claims.sub)) return null
  const { rows } = await pool.query(
    `SELECT id, email, role, first_name, last_name, phone, address, city, state, pin, country
       FROM users WHERE id = $1 AND role IN ('admin', 'manager')`,
    [claims.sub],
  )
  return rows[0] ?? null
}

async function getCustomerFromRequest(req) {
  const token = req.cookies[CUSTOMER_COOKIE]
  if (!token) return null

  let claims
  try {
    claims = verifyCustomerToken(token, JWT_SECRET)
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.NotBeforeError) {
      return null
    }
    throw error
  }

  if (claims.role !== 'customer' || !/^\d+$/.test(claims.sub)) return null
  const { rows } = await pool.query(
    `SELECT id, email, role, first_name, last_name, phone, address, city, state, pin, country
       FROM users
      WHERE id = $1 AND role = 'customer'`,
    [claims.sub],
  )
  return rows[0] ?? null
}

function storefrontAccount(user) {
  if (!user) return null
  return {
    id: user.id,
    email: user.email,
    role: user.role,
    firstName: user.first_name || '',
    lastName: user.last_name || '',
    phone: user.phone || '',
    address: user.address || '',
    city: user.city || '',
    state: user.state || '',
    pin: user.pin || '',
    country: user.country || 'India',
  }
}

async function withCheckoutAddress(user) {
  const account = storefrontAccount(user)
  if (!account) return null
  if (account.address && account.pin) return account
  const { rows } = await pool.query(
    `SELECT customer
       FROM orders
      WHERE customer_id = $1 OR lower(customer->>'email') = lower($2)
      ORDER BY created_at DESC
      LIMIT 1`,
    [user.id, user.email],
  )
  const previous = rows[0]?.customer
  if (!previous || typeof previous !== 'object') return account
  return {
    ...account,
    firstName: account.firstName || previous.firstName || '',
    lastName: account.lastName || previous.lastName || '',
    phone: account.phone || previous.phone || '',
    address: account.address || previous.address || '',
    city: account.city || previous.city || '',
    state: account.state || previous.state || '',
    pin: account.pin || previous.pin || '',
    country: account.country || previous.country || 'India',
  }
}

async function requireCustomer(req, res, next) {
  try {
    const user = await getCustomerFromRequest(req)
    if (!user) {
      clearCustomerCookie(res)
      return res.status(401).json({ error: 'Please sign in to your account.' })
    }
    req.customerUser = user
    next()
  } catch (error) {
    next(error)
  }
}

async function requireAdmin(req, res, next) {
  try {
    const user = await getAdminFromRequest(req)
    if (!user) {
      clearAdminCookie(res)
      return res.status(401).json({ error: 'Admin authentication is required.' })
    }
    if (user.role !== 'admin') {
      return res.status(403).json({ error: 'Administrator access is required.' })
    }
    req.adminUser = user
    next()
  } catch (error) {
    next(error)
  }
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.adminUser || !hasPermission(req.adminUser.role, permission)) {
      return res.status(403).json({ error: 'You do not have permission for this action.' })
    }
    next()
  }
}

async function requireStaff(req, res, next) {
  try {
    const user = await getAdminFromRequest(req)
    if (!user) {
      clearAdminCookie(res)
      return res.status(401).json({ error: 'Staff authentication is required.' })
    }
    req.adminUser = user
    next()
  } catch (error) {
    next(error)
  }
}

function toUser(row) {
  return {
    id: row.id,
    email: row.email,
    role: row.role,
    firstName: row.first_name,
    lastName: row.last_name,
    phone: row.phone,
    createdAt: row.created_at,
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'myrarestore-api',
    timestamp: new Date().toISOString(),
  })
})

app.get('/api/auth/status', async (req, res) => {
  const [adminResult, adminUser, customerUser] = await Promise.all([
    pool.query("SELECT EXISTS (SELECT 1 FROM users WHERE role = 'admin') AS exists"),
    getAdminFromRequest(req),
    getCustomerFromRequest(req),
  ])
  if (req.cookies[ADMIN_COOKIE] && !adminUser) clearAdminCookie(res)
  if (req.cookies[CUSTOMER_COOKIE] && !customerUser) clearCustomerCookie(res)
  res.json({
    needsAdminSetup: !adminResult.rows[0].exists,
    user: adminUser
      ? { id: adminUser.id, email: adminUser.email, role: adminUser.role }
      : null,
    customer: await withCheckoutAddress(customerUser || adminUser),
  })
})

app.post('/api/account/register', loginLimiter, async (req, res) => {
  const credentials = validateCredentials(req.body?.email, req.body?.password)
  if (credentials.error) return res.status(400).json({ error: credentials.error })

  const firstName = typeof req.body?.firstName === 'string' ? req.body.firstName.trim() : ''
  const lastName = typeof req.body?.lastName === 'string' ? req.body.lastName.trim() : ''
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : ''
  if (!firstName || firstName.length > 80 || !lastName || lastName.length > 80) {
    return res.status(400).json({ error: 'Enter your first and last name.' })
  }
  if (phone.length > 30) {
    return res.status(400).json({ error: 'Phone number is too long.' })
  }

  const passwordHash = await hashPassword(req.body.password)
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, role, first_name, last_name, phone)
       VALUES ($1, $2, 'customer', $3, $4, $5)
       RETURNING id, email, role, first_name, last_name, phone`,
      [credentials.email, passwordHash, firstName, lastName, phone],
    )
    const user = rows[0]
    res.cookie(CUSTOMER_COOKIE, signCustomerToken(user, JWT_SECRET), COOKIE_OPTIONS)
    res.status(201).json({
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        firstName: user.first_name,
        lastName: user.last_name,
        phone: user.phone,
      },
    })

    void sendWelcomeEmail({ to: user.email, firstName: user.first_name }, JWT_SECRET).catch(
      (mailError) => {
        console.error('[mail] Welcome email failed:', mailError.message || mailError)
      },
    )
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'An account with this email already exists.' })
    }
    throw error
  }
})

app.post('/api/account/login', loginLimiter, async (req, res) => {
  const credentials = validateCredentials(req.body?.email, req.body?.password)
  if (credentials.error) return res.status(400).json({ error: credentials.error })

  const { rows } = await pool.query(
    `SELECT id, email, role, password_hash, first_name, last_name, phone
       FROM users
      WHERE email = $1 AND role = 'customer'`,
    [credentials.email],
  )
  const user = rows[0]
  const passwordMatches = await verifyPassword(req.body.password, user?.password_hash)
  if (!user || !passwordMatches) {
    return res.status(401).json({ error: 'Email or password is incorrect.' })
  }

  res.cookie(CUSTOMER_COOKIE, signCustomerToken(user, JWT_SECRET), COOKIE_OPTIONS)
  res.json({
    user: {
      id: user.id,
      email: user.email,
      role: user.role,
      firstName: user.first_name,
      lastName: user.last_name,
      phone: user.phone,
    },
  })
})

app.post('/api/account/forgot-password', passwordResetLimiter, async (req, res) => {
  const emailResult = validateEmail(req.body?.email)
  if (emailResult.error) return res.status(400).json({ error: emailResult.error })

  const genericMessage =
    'If an account exists for that email, we sent a password reset link. Check your inbox.'

  const { rows } = await pool.query(
    `SELECT id, email, first_name
       FROM users
      WHERE email = $1 AND role = 'customer'`,
    [emailResult.email],
  )
  const user = rows[0]
  if (!user) {
    return res.json({ message: genericMessage })
  }

  const token = crypto.randomBytes(32).toString('hex')
  const tokenHash = hashResetToken(token)
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000)

  await pool.query(
    `DELETE FROM password_reset_tokens
      WHERE user_id = $1 OR expires_at < NOW() OR used_at IS NOT NULL`,
    [user.id],
  )
  await pool.query(
    `INSERT INTO password_reset_tokens (user_id, token_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [user.id, tokenHash, expiresAt],
  )

  const resetUrl = `${storefrontOrigin()}/reset-password?token=${token}`
  void sendTemplatedEmail(
    {
      to: user.email,
      key: 'password_reset',
      vars: {
        firstName: user.first_name?.trim() || 'there',
        resetUrl,
        resetLink: resetUrl,
      },
    },
    JWT_SECRET,
  ).catch((mailError) => {
    console.error('[mail] Password reset email failed:', mailError.message || mailError)
  })

  res.json({ message: genericMessage })
})

app.post('/api/account/reset-password', passwordResetLimiter, async (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : ''
  if (!token || token.length < 32 || token.length > 200) {
    return res.status(400).json({ error: 'This reset link is invalid or has expired.' })
  }

  const passwordResult = validatePassword(req.body?.password)
  if (passwordResult.error) return res.status(400).json({ error: passwordResult.error })

  const tokenHash = hashResetToken(token)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(
      `SELECT t.id, t.user_id, u.email, u.role, u.first_name, u.last_name, u.phone
         FROM password_reset_tokens t
         JOIN users u ON u.id = t.user_id
        WHERE t.token_hash = $1
          AND t.used_at IS NULL
          AND t.expires_at > NOW()
          AND u.role = 'customer'
        FOR UPDATE OF t`,
      [tokenHash],
    )
    const row = rows[0]
    if (!row) {
      await client.query('ROLLBACK')
      return res.status(400).json({ error: 'This reset link is invalid or has expired.' })
    }

    const passwordHash = await hashPassword(req.body.password)
    await client.query(`UPDATE users SET password_hash = $1 WHERE id = $2`, [
      passwordHash,
      row.user_id,
    ])
    await client.query(
      `UPDATE password_reset_tokens
          SET used_at = NOW()
        WHERE id = $1`,
      [row.id],
    )
    await client.query(
      `DELETE FROM password_reset_tokens
        WHERE user_id = $1 AND id <> $2`,
      [row.user_id, row.id],
    )
    await client.query('COMMIT')

    clearCustomerCookie(res)
    res.json({ message: 'Your password has been updated. You can sign in now.' })
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      console.error('Password reset rollback failed:', rollbackError)
    }
    throw error
  } finally {
    client.release()
  }
})

app.post('/api/account/logout', (_req, res) => {
  clearCustomerCookie(res)
  clearAdminCookie(res)
  res.status(204).end()
})

async function requireStorefrontAccount(req, res, next) {
  try {
    const user = (await getCustomerFromRequest(req)) || (await getAdminFromRequest(req))
    if (!user) return res.status(401).json({ error: 'Please sign in to your account.' })
    req.customerUser = user
    next()
  } catch (error) {
    next(error)
  }
}

app.get('/api/account/profile', requireStorefrontAccount, async (req, res) => {
  res.json(await withCheckoutAddress(req.customerUser))
})

app.put('/api/account/profile', requireStorefrontAccount, async (req, res) => {
  const firstName = typeof req.body?.firstName === 'string' ? req.body.firstName.trim() : ''
  const lastName = typeof req.body?.lastName === 'string' ? req.body.lastName.trim() : ''
  const phone = typeof req.body?.phone === 'string' ? req.body.phone.trim() : ''
  if (!firstName || firstName.length > 80 || !lastName || lastName.length > 80) {
    return res.status(400).json({ error: 'Enter your first and last name.' })
  }
  if (phone.length > 30) {
    return res.status(400).json({ error: 'Phone number is too long.' })
  }
  const text = (key, max, fallback = '') =>
    typeof req.body?.[key] === 'string' ? req.body[key].trim().slice(0, max) : fallback
  const address = text('address', 300, req.customerUser.address || '')
  const city = text('city', 100, req.customerUser.city || '')
  const state = text('state', 100, req.customerUser.state || '')
  const pin = text('pin', 10, req.customerUser.pin || '')
  const country = text('country', 100, req.customerUser.country || 'India') || 'India'
  if (pin && !/^[0-9]{6}$/.test(pin)) {
    return res.status(400).json({ error: 'PIN code must contain 6 digits.' })
  }

  const { rows } = await pool.query(
    `UPDATE users
        SET first_name = $1, last_name = $2, phone = $3,
            address = $4, city = $5, state = $6, pin = $7, country = $8
      WHERE id = $9
      RETURNING id, email, role, first_name, last_name, phone, address, city, state, pin, country`,
    [firstName, lastName, phone, address, city, state, pin, country, req.customerUser.id],
  )
  res.json(storefrontAccount(rows[0]))
})

app.get('/api/account/orders', requireStorefrontAccount, async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, amount_paise, subtotal_paise, shipping_paise, discount_paise,
            coupon_code, currency, payment_method, status, items,
            fulfillment_status, shipping_provider, shipping_provider_order_id,
            tracking_number, created_at
       FROM orders
      WHERE customer_id = $1
      ORDER BY created_at DESC
      LIMIT 100`,
    [req.customerUser.id],
  )
  res.json(rows)
})

app.post('/api/auth/register-admin', registrationLimiter, async (req, res) => {
  if (!matchesSetupKey(req.get('x-admin-setup-key'), ADMIN_SETUP_KEY)) {
    return res.status(403).json({ error: 'The admin setup key is invalid.' })
  }

  const credentials = validateCredentials(req.body?.email, req.body?.password)
  if (credentials.error) return res.status(400).json({ error: credentials.error })

  const passwordHash = await hashPassword(req.body.password)
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('LOCK TABLE users IN EXCLUSIVE MODE')
    const { rows: existingAdmins } = await client.query(
      "SELECT EXISTS (SELECT 1 FROM users WHERE role = 'admin') AS exists",
    )
    if (existingAdmins[0].exists) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: 'Admin setup has already been completed.' })
    }

    const { rows } = await client.query(
      `INSERT INTO users (email, password_hash, role)
       VALUES ($1, $2, 'admin')
       RETURNING id, email, role`,
      [credentials.email, passwordHash],
    )
    await client.query('COMMIT')

    const user = rows[0]
    res.cookie(ADMIN_COOKIE, signAdminToken(user, JWT_SECRET), COOKIE_OPTIONS)
    res.status(201).json({ user })
  } catch (error) {
    try {
      await client.query('ROLLBACK')
    } catch (rollbackError) {
      console.error('Admin registration rollback failed:', rollbackError)
    }
    if (error.code === '23505') {
      return res.status(409).json({ error: 'An account with this email already exists.' })
    }
    throw error
  } finally {
    client.release()
  }
})

app.post('/api/auth/login', loginLimiter, async (req, res) => {
  const credentials = validateCredentials(req.body?.email, req.body?.password)
  if (credentials.error) return res.status(400).json({ error: credentials.error })

  const email = credentials.email
  const password = req.body?.password

  const { rows } = await pool.query(
    `SELECT id, email, role, password_hash
       FROM users
      WHERE email = $1 AND role IN ('admin', 'manager')`,
    [email],
  )
  const user = rows[0]
  const passwordMatches = await verifyPassword(password, user?.password_hash)
  if (!user || !passwordMatches) {
    return res.status(401).json({ error: 'Email or password is incorrect.' })
  }

  res.cookie(ADMIN_COOKIE, signAdminToken(user, JWT_SECRET), COOKIE_OPTIONS)
  res.json({ user: { id: user.id, email: user.email, role: user.role } })
})

app.post('/api/auth/logout', (_req, res) => {
  clearAdminCookie(res)
  res.status(204).end()
})

app.get('/api/products', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT slug, name, price, mrp, bg, image, gallery, tags, category, category_label,
            categories, description, colors, attributes, variants, details, shipping, shipping_weight_grams,
            shipping_length_cm, shipping_width_cm, shipping_height_cm,
            seo_title, seo_description, seo_keywords, canonical_url,
            og_title, og_description, og_image
       FROM products
      ORDER BY created_at DESC, name ASC`,
  )
  res.json(rows.map(toProduct))
})

app.get('/api/categories', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM categories WHERE active = TRUE ORDER BY sort_order ASC, name ASC`,
  )
  res.json(rows.map(toCategory))
})

app.get('/api/tags', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM tags WHERE active = TRUE ORDER BY sort_order ASC, name ASC`,
  )
  res.json(rows.map(toTag))
})

app.get('/api/pages', async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT slug, title, eyebrow, summary, updated_at
       FROM cms_pages
      WHERE published = TRUE
      ORDER BY title ASC`,
  )
  res.json(
    rows.map((row) => ({
      slug: row.slug,
      title: row.title,
      eyebrow: row.eyebrow,
      summary: row.summary,
      updatedAt: row.updated_at,
    })),
  )
})

app.get('/api/pages/:slug', async (req, res) => {
  const { rows } = await pool.query(
    `SELECT * FROM cms_pages WHERE slug = $1 AND published = TRUE`,
    [req.params.slug],
  )
  if (rows.length === 0) return res.status(404).json({ error: 'Page not found.' })
  res.json(toCmsPage(rows[0]))
})

app.get('/api/seo', async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM seo_settings WHERE id = 1')
  res.json(toSeoSettings(rows[0]))
})

app.get('/api/site-settings', async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM site_settings WHERE id = 1')
  res.json(toSiteSettings(rows[0]))
})

app.get('/api/sitemap.xml', async (_req, res) => {
  const origin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/$/, '')
  const { rows } = await pool.query(
    `SELECT slug, updated_at FROM products ORDER BY updated_at DESC, slug ASC`,
  )
  const staticPaths = [
    '/',
    '/shop',
    '/page/shipping-delivery',
    '/page/returns-refunds',
    '/page/track-order',
    '/page/contact-faqs',
    '/page/our-story',
    '/page/privacy-policy',
    '/page/terms-conditions',
    '/page/the-rare-universe',
  ]
  const urls = [
    ...staticPaths.map(
      (path) => `
  <url>
    <loc>${origin}${path}</loc>
    <changefreq>${path === '/' ? 'daily' : 'weekly'}</changefreq>
    <priority>${path === '/' ? '1.0' : '0.7'}</priority>
  </url>`,
    ),
    ...rows.map(
      (row) => `
  <url>
    <loc>${origin}/product/${encodeURIComponent(row.slug)}</loc>
    <lastmod>${new Date(row.updated_at).toISOString()}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`,
    ),
  ]
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}
</urlset>`
  res.type('application/xml').send(xml)
})

app.get('/robots.txt', (_req, res) => {
  const origin = (process.env.CLIENT_ORIGIN || 'http://localhost:5173').replace(/\/$/, '')
  const apiOrigin = `http://${HOST === '0.0.0.0' ? '127.0.0.1' : HOST}:${PORT}`
  res.type('text/plain').send(
    `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /account\nDisallow: /checkout\n\nSitemap: ${apiOrigin}/api/sitemap.xml\nSitemap: ${origin}/sitemap.xml\n`,
  )
})

app.get('/api/content/home', async (_req, res) => {
  const { rows } = await pool.query('SELECT content FROM site_content WHERE id = 1')
  res.json(toHomeContent(rows[0]))
})

app.get('/api/admin/media', requireStaff, requirePermission('products:manage'), async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT id, filename, original_name, mime_type, size_bytes, width, height, url, created_at
       FROM media
      ORDER BY created_at DESC
      LIMIT 500`,
  )
  res.json(
    rows.map((row) => ({
      id: row.id,
      filename: row.filename,
      originalName: row.original_name,
      mimeType: row.mime_type,
      sizeBytes: row.size_bytes,
      width: row.width,
      height: row.height,
      url: row.url,
      createdAt: row.created_at,
    })),
  )
})

app.post(
  '/api/admin/media',
  requireStaff,
  requirePermission('products:manage'),
  upload.single('image'),
  async (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Choose an image to upload.' })
    let image
    try {
      image = await storeImage(req.file.buffer, req.file.originalname)
      const { rows } = await pool.query(
        `INSERT INTO media (
           id, filename, original_name, mime_type, size_bytes, width, height, url
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, filename, original_name, mime_type, size_bytes, width, height, url, created_at`,
        [
          image.id,
          image.filename,
          image.originalName,
          image.mimeType,
          image.sizeBytes,
          image.width,
          image.height,
          image.url,
        ],
      )
      const row = rows[0]
      res.status(201).json({
        id: row.id,
        filename: row.filename,
        originalName: row.original_name,
        mimeType: row.mime_type,
        sizeBytes: row.size_bytes,
        width: row.width,
        height: row.height,
        url: row.url,
        createdAt: row.created_at,
      })
    } catch (error) {
      if (image) await deleteImage(image.filename).catch(() => undefined)
      throw error
    }
  },
)

app.delete(
  '/api/admin/media/:id',
  requireStaff,
  requirePermission('products:manage'),
  async (req, res) => {
    const { rows } = await pool.query(
      'SELECT filename FROM media WHERE id = $1',
      [req.params.id],
    )
    if (rows.length === 0) return res.status(404).json({ error: 'Media not found.' })
    const mediaUrl = `/api/media/${rows[0].filename}`
    const [{ rows: productReferences }, { rows: contentReferences }] = await Promise.all([
      pool.query('SELECT slug FROM products WHERE image = $1 LIMIT 1', [mediaUrl]),
      pool.query(
        `SELECT id FROM site_content
           WHERE content->'hero'->>'image' = $1
           LIMIT 1`,
        [mediaUrl],
      ),
    ])
    if (productReferences.length > 0 || contentReferences.length > 0) {
      return res.status(409).json({
        error: 'This image is in use. Replace it in the product or homepage first.',
      })
    }
    await deleteImage(rows[0].filename)
    await pool.query('DELETE FROM media WHERE id = $1', [req.params.id])
    res.status(204).end()
  },
)

app.get('/api/payments/config', async (_req, res) => {
  const credentials = await getPaymentCredentials()
  const settings = await getStoreSettings()
  res.json({
    razorpayEnabled: settings.razorpay_enabled && Boolean(credentials.keyId && credentials.keySecret),
    codEnabled: settings.cod_enabled,
    keyId: credentials.keyId,
  })
})

app.get('/api/shipping/config', async (_req, res) => {
  const settings = await getShippingSettings()
  res.json({
    enabled: settings?.enabled ?? true,
    provider: settings?.provider ?? 'manual',
    flatFeePaise: settings?.flatFeePaise ?? 9900,
    freeThresholdPaise: settings?.freeThresholdPaise ?? 99900,
    serviceablePins: settings?.serviceablePins ?? [],
  })
})

app.post('/api/shipping/quote', async (req, res) => {
  const cartError = validateCartItems(req.body?.items)
  if (cartError) return res.status(400).json({ error: cartError })
  if (!/^[0-9]{6}$/.test(String(req.body?.pin ?? ''))) {
    return res.status(400).json({ error: 'Enter a valid six-digit PIN code.' })
  }

  const settings = await getShippingSettings()
  const items = await resolveCartItems(req.body.items)
  const subtotalPaise = items.reduce(
    (sum, item) => sum + item.pricePaise * item.quantity,
    0,
  )
  const quote = calculateShipping(settings, subtotalPaise, req.body.pin)
  res.json({ ...quote, subtotalPaise })
})

app.post('/api/orders', async (req, res) => {
  const paymentMethod = req.body?.paymentMethod
  if (!['razorpay', 'cod'].includes(paymentMethod)) {
    return res.status(400).json({ error: 'Choose a valid payment method.' })
  }
  const settings = await getStoreSettings()
  const credentials = await getPaymentCredentials()
  if (
    paymentMethod === 'razorpay' &&
    (!settings.razorpay_enabled || !credentials.keyId || !credentials.keySecret)
  ) {
    return res.status(503).json({ error: 'Online payments are currently unavailable.' })
  }
  if (paymentMethod === 'cod' && !settings.cod_enabled) {
    return res.status(409).json({ error: 'Cash on delivery is currently unavailable.' })
  }

  const customerError = validateCustomer(req.body?.customer)
  if (customerError) return res.status(400).json({ error: customerError })
  const cartError = validateCartItems(req.body?.items)
  if (cartError) return res.status(400).json({ error: cartError })

  const items = await resolveCartItems(req.body.items)

  const subtotalPaise = items.reduce(
    (sum, item) => sum + item.pricePaise * item.quantity,
    0,
  )
  const shippingSettings = await getShippingSettings()
  const shippingQuote = calculateShipping(
    shippingSettings,
    subtotalPaise,
    req.body.customer.pin,
  )
  if (!shippingQuote.serviceable) {
    return res.status(409).json({ error: shippingQuote.reason })
  }
  const shippingPaise = shippingQuote.feePaise
  let couponCode = null
  let discountPaise = 0
  if (typeof req.body?.couponCode === 'string' && req.body.couponCode.trim()) {
    const { rows: coupons } = await pool.query(
      'SELECT * FROM coupons WHERE code = $1',
      [req.body.couponCode.trim().toUpperCase()],
    )
    const coupon = coupons[0]
    discountPaise = calculateCouponDiscount(coupon, subtotalPaise)
    if (!coupon || discountPaise === 0) {
      return res.status(400).json({ error: 'The coupon is invalid or no longer available.' })
    }
    couponCode = coupon.code
  }
  const amountPaise = subtotalPaise + shippingPaise - discountPaise
  const orderId = createOrderId()
  const customerUser = (await getCustomerFromRequest(req)) || (await getAdminFromRequest(req))
  if (!customerUser) {
    const siteRows = await pool.query('SELECT * FROM site_settings WHERE id = 1')
    const site = toSiteSettings(siteRows.rows[0])
    if (site.checkout?.allowGuestCheckout === false) {
      return res.status(401).json({ error: 'Please log in to place your order.' })
    }
  }

  let razorpayOrderId = null
  if (paymentMethod === 'razorpay') {
    const razorpay = await getRazorpay()
    const razorpayOrder = await razorpay.client.orders.create({
      amount: amountPaise,
      currency: 'INR',
      receipt: orderReceipt(orderId),
      notes: { orderId, customerEmail: req.body.customer.email.trim() },
    })
    razorpayOrderId = razorpayOrder.id
  }

  const { rows } = await pool.query(
    `INSERT INTO orders (
       id, razorpay_order_id, amount_paise, currency, payment_method,
       subtotal_paise, shipping_paise, discount_paise, coupon_code,
       customer_id, shipping_provider, status, customer, items, customer_ip
     )
     VALUES ($1, $2, $3, 'INR', $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13::jsonb, $14)
     RETURNING id, amount_paise, currency, payment_method, subtotal_paise,
               shipping_paise, discount_paise, coupon_code, status, razorpay_order_id`,
    [
      orderId,
      razorpayOrderId,
      amountPaise,
      paymentMethod,
      subtotalPaise,
      shippingPaise,
      discountPaise,
      couponCode,
      customerUser?.id ?? null,
      shippingSettings.provider,
      paymentMethod === 'cod' ? 'cod_confirmed' : 'pending',
      JSON.stringify(req.body.customer),
      JSON.stringify(items),
      String(req.ip || '').replace(/^::ffff:/, '').slice(0, 64),
    ],
  )

  if (couponCode) {
    await pool.query(
      'UPDATE coupons SET used_count = used_count + 1, updated_at = NOW() WHERE code = $1',
      [couponCode],
    )
  }

  if (customerUser) {
    const details = req.body.customer
    await pool.query(
      `UPDATE users
          SET first_name = CASE WHEN first_name = '' THEN $1 ELSE first_name END,
              last_name = CASE WHEN last_name = '' THEN $2 ELSE last_name END,
              phone = $3,
              address = $4,
              city = $5,
              state = $6,
              pin = $7,
              country = $8
        WHERE id = $9`,
      [
        String(details.firstName || '').trim(),
        String(details.lastName || '').trim(),
        String(details.phone || '').trim(),
        String(details.address || '').trim(),
        String(details.city || '').trim(),
        String(details.state || '').trim(),
        String(details.pin || '').trim(),
        String(details.country || 'India').trim() || 'India',
        customerUser.id,
      ],
    )
  }

  if (paymentMethod === 'cod') {
    const settings = await getShippingSettings()
    if (settings.autoCreateShipment) {
      void createShipmentForOrder(orderId).catch((error) => {
        console.error(`Automatic shipment creation failed for ${orderId}:`, error)
      })
    }
  }

  res.status(201).json({
    order: rows[0],
    keyId: paymentMethod === 'razorpay' ? credentials.keyId : null,
  })
})

app.post('/api/payments/verify', async (req, res) => {
  const { orderId, razorpayOrderId, razorpayPaymentId, razorpaySignature } = req.body ?? {}
  if (
    typeof orderId !== 'string' ||
    typeof razorpayOrderId !== 'string' ||
    typeof razorpayPaymentId !== 'string' ||
    typeof razorpaySignature !== 'string'
  ) {
    return res.status(400).json({ error: 'Payment verification details are required.' })
  }

  const { rows } = await pool.query(
    `SELECT id, razorpay_order_id, amount_paise, status
       FROM orders
      WHERE id = $1`,
    [orderId],
  )
  const order = rows[0]
  if (
    !order ||
    order.razorpay_order_id !== razorpayOrderId ||
    order.status !== 'pending'
  ) {
    return res.status(409).json({ error: 'This payment cannot be verified.' })
  }

  const credentials = await getPaymentCredentials()
  if (!credentials.keySecret ||
      !verifyRazorpaySignature(
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        credentials.keySecret,
      )) {
    return res.status(400).json({ error: 'Payment signature is invalid.' })
  }

  const updated = await pool.query(
    `UPDATE orders
        SET razorpay_payment_id = $1, status = 'paid', updated_at = NOW()
      WHERE id = $2
      RETURNING id, amount_paise, currency, status`,
    [razorpayPaymentId, orderId],
  )
  const shippingSettings = await getShippingSettings()
  if (shippingSettings.autoCreateShipment) {
    void createShipmentForOrder(orderId).catch((error) => {
      console.error(`Automatic shipment creation failed for ${orderId}:`, error)
    })
  }
  res.json({ order: updated.rows[0] })
})

app.put('/api/admin/content/home', requireStaff, requirePermission('home:manage'), async (req, res) => {
  const error = validateHomeContent(req.body)
  if (error) return res.status(400).json({ error })

  const { rows } = await pool.query(
    `INSERT INTO site_content (id, content)
     VALUES (1, $1::jsonb)
     ON CONFLICT (id) DO UPDATE
        SET content = EXCLUDED.content, updated_at = NOW()
     RETURNING content`,
    [JSON.stringify(req.body)],
  )
  res.json(toHomeContent(rows[0]))
})

app.get('/api/admin/settings/payment', requireAdmin, requirePermission('payments:manage'), async (_req, res) => {
  const settings = await getStoreSettings()
  const credentials = await getPaymentCredentials()
  const maskedKeyId = credentials.keyId
    ? `${credentials.keyId.slice(0, 12)}${'•'.repeat(Math.max(4, credentials.keyId.length - 12))}`
    : ''
  res.json({
    razorpayEnabled: settings.razorpay_enabled,
    codEnabled: settings.cod_enabled,
    razorpayConfigured: Boolean(credentials.keyId && credentials.keySecret),
    keyIdConfigured: Boolean(credentials.keyId),
    maskedKeyId,
  })
})

app.put('/api/admin/settings/payment', requireAdmin, requirePermission('payments:manage'), async (req, res) => {
  if (
    typeof req.body?.razorpayEnabled !== 'boolean' ||
    typeof req.body?.codEnabled !== 'boolean'
  ) {
    return res.status(400).json({ error: 'Payment settings must be boolean values.' })
  }
  if (!req.body.razorpayEnabled && !req.body.codEnabled) {
    return res.status(400).json({ error: 'At least one payment method must remain enabled.' })
  }

  const keyId = typeof req.body?.keyId === 'string' ? req.body.keyId.trim() : ''
  const keySecret =
    typeof req.body?.keySecret === 'string' ? req.body.keySecret.trim() : ''
  const currentCredentials = await getPaymentCredentials()
  if (keyId && keySecret.length < 12) {
    return res.status(400).json({ error: 'Razorpay key secret is too short.' })
  }
  if (keyId && !/^rzp_(test|live)_[A-Za-z0-9]+$/.test(keyId)) {
    return res.status(400).json({ error: 'Razorpay key ID format is invalid.' })
  }
  if (keySecret && keySecret.length > 256) {
    return res.status(400).json({ error: 'Razorpay key secret is too long.' })
  }
  if (
    keyId &&
    !keySecret &&
    currentCredentials.keyId &&
    keyId !== currentCredentials.keyId
  ) {
    return res.status(400).json({
      error: 'Enter the new key secret when changing the Razorpay key ID.',
    })
  }

  if (req.body.razorpayEnabled && !keyId && !currentCredentials.keyId) {
    return res.status(400).json({ error: 'Add Razorpay credentials before enabling online payments.' })
  }
  if (req.body.razorpayEnabled && !keySecret && !currentCredentials.keySecret) {
    return res.status(400).json({ error: 'Add the Razorpay key secret before enabling online payments.' })
  }

  const nextKeyId = keyId || currentCredentials.keyId
  const nextKeySecret = keySecret || currentCredentials.keySecret
  const { rows } = await pool.query(
    `UPDATE store_settings
        SET razorpay_enabled = $1,
            cod_enabled = $2,
            razorpay_key_id_encrypted = $3,
            razorpay_key_secret_encrypted = $4,
            updated_at = NOW()
      WHERE id = 1
      RETURNING razorpay_enabled, cod_enabled,
                razorpay_key_id_encrypted, razorpay_key_secret_encrypted`,
    [
      req.body.razorpayEnabled,
      req.body.codEnabled,
      nextKeyId ? encryptSecret(nextKeyId, JWT_SECRET) : null,
      nextKeySecret ? encryptSecret(nextKeySecret, JWT_SECRET) : null,
    ],
  )
  const storedKeyId = rows[0].razorpay_key_id_encrypted
    ? decryptSecret(rows[0].razorpay_key_id_encrypted, JWT_SECRET)
    : null
  res.json({
    razorpayEnabled: rows[0].razorpay_enabled,
    codEnabled: rows[0].cod_enabled,
    razorpayConfigured: Boolean(storedKeyId && rows[0].razorpay_key_secret_encrypted),
    keyIdConfigured: Boolean(storedKeyId),
    maskedKeyId: storedKeyId
      ? `${storedKeyId.slice(0, 12)}${'•'.repeat(Math.max(4, storedKeyId.length - 12))}`
      : '',
  })
})

app.get(
  '/api/admin/settings/shipping',
  requireStaff,
  requirePermission('shipping:manage'),
  async (_req, res) => {
    const settings = await getShippingSettings()
    const credentials = await getShippingCredentials()
    res.json({
      ...settings,
      shiprocketEmail: credentials.email
        ? `${credentials.email.slice(0, 3)}••••@${credentials.email.split('@')[1] ?? ''}`
        : '',
      shiprocketConfigured: Boolean(credentials.email && credentials.password),
    })
  },
)

app.put(
  '/api/admin/settings/shipping',
  requireStaff,
  requirePermission('shipping:manage'),
  async (req, res) => {
    const error = validateShippingSettings(req.body)
    if (error) return res.status(400).json({ error })

    const email =
      typeof req.body.shiprocketEmail === 'string' ? req.body.shiprocketEmail.trim() : ''
    const password =
      typeof req.body.shiprocketPassword === 'string'
        ? req.body.shiprocketPassword.trim()
        : ''
    const currentCredentials = await getShippingCredentials()
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Shiprocket email is invalid.' })
    }
    if (password && password.length > 256) {
      return res.status(400).json({ error: 'Shiprocket password is too long.' })
    }
    if (req.body.provider === 'shiprocket' && !email && !currentCredentials.email) {
      return res.status(400).json({ error: 'Add the Shiprocket account email.' })
    }
    if (req.body.provider === 'shiprocket' && !password && !currentCredentials.password) {
      return res.status(400).json({ error: 'Add the Shiprocket account password.' })
    }

    const nextEmail = email || currentCredentials.email
    const nextPassword = password || currentCredentials.password
    await pool.query(
      `UPDATE shipping_settings
          SET enabled = $1, provider = $2, flat_fee_paise = $3,
              free_threshold_paise = $4, serviceable_pins = $5,
              pickup_postcode = $6, pickup_location = $7,
              default_weight_grams = $8, default_length_cm = $9,
              default_width_cm = $10, default_height_cm = $11,
              auto_create_shipment = $12,
              shiprocket_email_encrypted = $13,
              shiprocket_password_encrypted = $14,
              updated_at = NOW()
        WHERE id = 1`,
      [
        req.body.enabled,
        req.body.provider,
        req.body.flatFeePaise,
        req.body.freeThresholdPaise,
        [...new Set(req.body.serviceablePins.map(String))],
        req.body.pickupPostcode,
        req.body.pickupLocation,
        req.body.defaultWeightGrams,
        req.body.defaultLengthCm,
        req.body.defaultWidthCm,
        req.body.defaultHeightCm,
        req.body.autoCreateShipment,
        nextEmail ? encryptSecret(nextEmail, JWT_SECRET) : null,
        nextPassword ? encryptSecret(nextPassword, JWT_SECRET) : null,
      ],
    )
    clearShiprocketToken()
    const settings = await getShippingSettings()
    const credentials = await getShippingCredentials()
    res.json({
      ...settings,
      shiprocketEmail: credentials.email
        ? `${credentials.email.slice(0, 3)}••••@${credentials.email.split('@')[1] ?? ''}`
        : '',
      shiprocketConfigured: Boolean(credentials.email && credentials.password),
    })
  },
)

app.get(
  '/api/admin/settings/email',
  requireStaff,
  requirePermission('email:manage'),
  async (_req, res) => {
    const { settings, passwordConfigured } = await loadEmailSettings(JWT_SECRET)
    res.json({
      ...settings,
      smtpPasswordConfigured: passwordConfigured,
      placeholders: ['{{firstName}}', '{{email}}', '{{storeUrl}}'],
    })
  },
)

app.put(
  '/api/admin/settings/email',
  requireStaff,
  requirePermission('email:manage'),
  async (req, res) => {
    const { passwordConfigured } = await loadEmailSettings(JWT_SECRET)
    const error = validateEmailSettings(req.body, {
      requirePassword: true,
      hasStoredPassword: passwordConfigured,
    })
    if (error) return res.status(400).json({ error })

    const password =
      typeof req.body.smtpPassword === 'string' ? req.body.smtpPassword.trim() : ''
    const { rows: currentRows } = await pool.query(
      'SELECT smtp_pass_encrypted FROM email_settings WHERE id = 1',
    )
    const nextPasswordEncrypted = password
      ? encryptSecret(password, JWT_SECRET)
      : currentRows[0]?.smtp_pass_encrypted || null

    await pool.query(
      `UPDATE email_settings
          SET enabled = $1,
              from_email = $2,
              from_name = $3,
              smtp_host = $4,
              smtp_port = $5,
              smtp_secure = $6,
              smtp_user = $7,
              smtp_pass_encrypted = $8,
              welcome_subject = COALESCE(NULLIF($9, ''), welcome_subject),
              welcome_text = COALESCE(NULLIF($10, ''), welcome_text),
              welcome_html = COALESCE(NULLIF($11, ''), welcome_html),
              updated_at = NOW()
        WHERE id = 1`,
      [
        req.body.enabled,
        req.body.fromEmail.trim(),
        req.body.fromName.trim() || 'My Rare Store',
        req.body.smtpHost.trim(),
        req.body.smtpPort,
        req.body.smtpSecure,
        req.body.smtpUser.trim(),
        nextPasswordEncrypted,
        typeof req.body.welcomeSubject === 'string' ? req.body.welcomeSubject.trim() : '',
        typeof req.body.welcomeText === 'string' ? req.body.welcomeText.trim() : '',
        typeof req.body.welcomeHtml === 'string' ? req.body.welcomeHtml.trim() : '',
      ],
    )

    const { settings, passwordConfigured: configured } = await loadEmailSettings(JWT_SECRET)
    res.json({
      ...settings,
      smtpPasswordConfigured: configured,
      placeholders: ['{{firstName}}', '{{email}}', '{{storeUrl}}'],
    })
  },
)

app.post(
  '/api/admin/settings/email/test',
  requireStaff,
  requirePermission('email:manage'),
  async (req, res) => {
    const to = typeof req.body?.to === 'string' ? req.body.to.trim().toLowerCase() : ''
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
      return res.status(400).json({ error: 'Enter a valid test recipient email.' })
    }
    try {
      await sendTestEmail({ to }, JWT_SECRET)
      res.json({ ok: true })
    } catch (error) {
      const status = error.status || 500
      res.status(status).json({ error: error.message || 'Could not send test email.' })
    }
  },
)

app.get('/api/admin/stats', requireStaff, requirePermission('dashboard:view'), async (_req, res) => {
  const [orders, customers, products, coupons] = await Promise.all([
    pool.query(`
      SELECT COUNT(*)::int AS total_orders,
             COUNT(*) FILTER (
               WHERE status IN ('paid', 'cod_confirmed', 'completed')
             )::int AS completed_orders,
             COALESCE(SUM(amount_paise) FILTER (
               WHERE status IN ('paid', 'cod_confirmed', 'completed')
             ), 0)::bigint AS revenue_paise,
             COALESCE(SUM(discount_paise), 0)::bigint AS discounts_paise
        FROM orders
    `),
    pool.query("SELECT COUNT(*)::int AS count FROM users WHERE role = 'customer'"),
    pool.query('SELECT COUNT(*)::int AS count FROM products'),
    pool.query('SELECT COUNT(*)::int AS count FROM coupons WHERE active = TRUE'),
  ])
  res.json({
    totalOrders: orders.rows[0].total_orders,
    completedOrders: orders.rows[0].completed_orders,
    revenuePaise: Number(orders.rows[0].revenue_paise),
    discountsPaise: Number(orders.rows[0].discounts_paise),
    customers: customers.rows[0].count,
    products: products.rows[0].count,
    activeCoupons: coupons.rows[0].count,
  })
})

app.get('/api/admin/coupons', requireStaff, requirePermission('coupons:manage'), async (_req, res) => {
  const { rows } = await pool.query('SELECT * FROM coupons ORDER BY created_at DESC')
  res.json(rows.map(toCoupon))
})

app.post('/api/admin/coupons', requireStaff, requirePermission('coupons:manage'), async (req, res) => {
  const error = validateCoupon(req.body)
  if (error) return res.status(400).json({ error })

  try {
    const { rows } = await pool.query(
      `INSERT INTO coupons (
         code, type, value, min_subtotal_paise, max_discount_paise,
         usage_limit, active, expires_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      couponValues(req.body),
    )
    res.status(201).json(toCoupon(rows[0]))
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'A coupon with this code already exists.' })
    }
    throw error
  }
})

app.patch('/api/admin/coupons/:id', requireStaff, requirePermission('coupons:manage'), async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ error: 'Coupon ID is invalid.' })
  }
  const error = validateCoupon(req.body)
  if (error) return res.status(400).json({ error })

  try {
    const { rows } = await pool.query(
      `UPDATE coupons
          SET code = $1, type = $2, value = $3, min_subtotal_paise = $4,
              max_discount_paise = $5, usage_limit = $6, active = $7,
              expires_at = $8, updated_at = NOW()
        WHERE id = $9
        RETURNING *`,
      [...couponValues(req.body), id],
    )
    if (rows.length === 0) return res.status(404).json({ error: 'Coupon not found.' })
    res.json(toCoupon(rows[0]))
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'A coupon with this code already exists.' })
    }
    throw error
  }
})

app.delete('/api/admin/coupons/:id', requireStaff, requirePermission('coupons:manage'), async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM coupons WHERE id = $1', [req.params.id])
  if (rowCount === 0) return res.status(404).json({ error: 'Coupon not found.' })
  res.status(204).end()
})

app.get('/api/admin/orders', requireStaff, requirePermission('orders:manage'), async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT id, amount_paise, subtotal_paise, shipping_paise, discount_paise,
            coupon_code, currency, payment_method, status, customer, items,
            fulfillment_status, shipping_provider, tracking_number, created_at,
            customer_id, razorpay_order_id, razorpay_payment_id, updated_at,
            customer_ip, trashed, billing, custom_fields
       FROM orders
      ORDER BY created_at DESC
      LIMIT 2000`,
  )
  res.json(rows)
})

const ORDER_EDIT_COLUMNS = `id, amount_paise, subtotal_paise, shipping_paise, discount_paise,
  coupon_code, currency, payment_method, status, customer, items,
  fulfillment_status, shipping_provider, tracking_number, created_at,
  customer_id, razorpay_order_id, razorpay_payment_id, updated_at,
  customer_ip, trashed, billing, custom_fields`

app.get('/api/admin/orders/:id/notes', requireStaff, requirePermission('orders:manage'), async (req, res) => {
  const { rows } = await pool.query(
    `SELECT id, content, visibility, author, created_at
       FROM order_notes
      WHERE order_id = $1
      ORDER BY created_at DESC, id DESC`,
    [req.params.id],
  )
  res.json(rows)
})

app.post('/api/admin/orders/:id/notes', requireStaff, requirePermission('orders:manage'), async (req, res) => {
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : ''
  const visibility = req.body?.visibility === 'customer' ? 'customer' : 'private'
  if (!content || content.length > 2000) {
    return res.status(400).json({ error: 'Enter a note of up to 2,000 characters.' })
  }
  const order = await pool.query('SELECT id FROM orders WHERE id = $1', [req.params.id])
  if (order.rowCount === 0) return res.status(404).json({ error: 'Order not found.' })
  const author = req.adminUser?.email || 'Admin'
  const { rows } = await pool.query(
    `INSERT INTO order_notes (order_id, content, visibility, author)
     VALUES ($1, $2, $3, $4)
     RETURNING id, content, visibility, author, created_at`,
    [req.params.id, content, visibility, author],
  )
  res.status(201).json(rows[0])
})

app.delete('/api/admin/orders/:id/notes/:noteId', requireStaff, requirePermission('orders:manage'), async (req, res) => {
  const { rowCount } = await pool.query(
    'DELETE FROM order_notes WHERE id = $1 AND order_id = $2',
    [req.params.noteId, req.params.id],
  )
  if (!rowCount) return res.status(404).json({ error: 'Note not found.' })
  res.status(204).end()
})

app.put('/api/admin/orders/:id', requireStaff, requirePermission('orders:manage'), async (req, res) => {
  const allowedStatuses = ['pending', 'paid', 'cod_confirmed', 'completed', 'failed', 'cancelled', 'refunded']
  const status = req.body?.status
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ error: 'Order status is invalid.' })
  }
  const current = await pool.query(
    `SELECT ${ORDER_EDIT_COLUMNS} FROM orders WHERE id = $1`,
    [req.params.id],
  )
  if (current.rowCount === 0) return res.status(404).json({ error: 'Order not found.' })
  const existing = current.rows[0]

  const cleanAddress = (input, fallback) => {
    const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {}
    const base = fallback && typeof fallback === 'object' ? fallback : {}
    const result = { ...base }
    for (const [key, max] of Object.entries({
      email: 254,
      phone: 30,
      firstName: 80,
      lastName: 80,
      address: 300,
      city: 100,
      state: 100,
      pin: 10,
      country: 100,
    })) {
      if (typeof source[key] === 'string') result[key] = source[key].trim().slice(0, max)
    }
    return result
  }

  const customer = cleanAddress(req.body?.customer, existing.customer)
  const billing = cleanAddress(req.body?.billing, existing.billing || existing.customer)
  let createdAt = existing.created_at
  if (typeof req.body?.createdAt === 'string' && req.body.createdAt.trim()) {
    const parsed = new Date(req.body.createdAt)
    if (Number.isNaN(parsed.getTime())) {
      return res.status(400).json({ error: 'Order date is invalid.' })
    }
    createdAt = parsed.toISOString()
  }

  let customerId = existing.customer_id
  if (req.body?.customerId === null || req.body?.customerId === '') customerId = null
  else if (req.body?.customerId !== undefined) {
    if (!/^\d+$/.test(String(req.body.customerId))) {
      return res.status(400).json({ error: 'Customer is invalid.' })
    }
    const user = await pool.query('SELECT id FROM users WHERE id = $1', [req.body.customerId])
    if (user.rowCount === 0) return res.status(400).json({ error: 'Customer was not found.' })
    customerId = req.body.customerId
  }

  const customFields = Array.isArray(req.body?.customFields)
    ? req.body.customFields
        .filter((field) => field && typeof field === 'object')
        .slice(0, 50)
        .map((field) => ({
          name: String(field.name || '').trim().slice(0, 100),
          value: String(field.value || '').slice(0, 1000),
        }))
        .filter((field) => field.name)
    : existing.custom_fields

  const trashed = typeof req.body?.trashed === 'boolean' ? req.body.trashed : existing.trashed

  const { rows } = await pool.query(
    `UPDATE orders
        SET status = $1,
            customer = $2::jsonb,
            billing = $3::jsonb,
            created_at = $4,
            customer_id = $5,
            custom_fields = $6::jsonb,
            trashed = $7,
            updated_at = NOW()
      WHERE id = $8
      RETURNING ${ORDER_EDIT_COLUMNS}`,
    [
      status,
      JSON.stringify(customer),
      JSON.stringify(billing),
      createdAt,
      customerId,
      JSON.stringify(customFields || []),
      trashed,
      req.params.id,
    ],
  )

  if (existing.status !== status) {
    await pool.query(
      `INSERT INTO order_notes (order_id, content, visibility, author)
       VALUES ($1, $2, 'private', $3)`,
      [
        req.params.id,
        `Order status changed from ${existing.status.replace('_', ' ')} to ${status.replace('_', ' ')}.`,
        req.adminUser?.email || 'System',
      ],
    )
  }
  res.json(rows[0])
})

app.post('/api/admin/orders/:id/actions', requireStaff, requirePermission('orders:manage'), async (req, res) => {
  const action = req.body?.action
  const { rows } = await pool.query(`SELECT ${ORDER_EDIT_COLUMNS} FROM orders WHERE id = $1`, [req.params.id])
  if (!rows[0]) return res.status(404).json({ error: 'Order not found.' })
  const order = rows[0]
  const messages = {
    email_invoice: 'Order details email requested for the customer.',
    resend_notification: 'New order notification resend requested.',
  }
  if (!messages[action]) return res.status(400).json({ error: 'Choose an order action.' })

  let sent = false
  if (action === 'email_invoice' && order.customer?.email) {
    try {
      const { sendTemplatedEmail } = require('./mail')
      if (typeof sendTemplatedEmail === 'function') {
        const result = await sendTemplatedEmail(
          {
            to: order.customer.email,
            key: 'order_confirmation',
            vars: {
              orderId: order.id,
              firstName: order.customer.firstName || 'there',
              orderTotal: `₹${(order.amount_paise / 100).toLocaleString('en-IN')}`,
            },
          },
          process.env.JWT_SECRET,
        )
        sent = Boolean(result?.sent)
      }
    } catch (error) {
      console.error('Order email failed:', error.message)
    }
  }

  const content = sent
    ? `Order details emailed to ${order.customer.email}.`
    : `${messages[action]} The email was not sent because email delivery is unavailable or no template is configured.`
  const note = await pool.query(
    `INSERT INTO order_notes (order_id, content, visibility, author)
     VALUES ($1, $2, 'private', $3)
     RETURNING id, content, visibility, author, created_at`,
    [order.id, content, req.adminUser?.email || 'System'],
  )
  res.json({ sent, note: note.rows[0], message: content })
})

app.post('/api/admin/orders/bulk', requireStaff, requirePermission('orders:manage'), async (req, res) => {
  const ids = Array.isArray(req.body?.ids)
    ? req.body.ids.filter((id) => typeof id === 'string' && id.length <= 80)
    : []
  const status = req.body?.status
  const allowedStatuses = ['pending', 'paid', 'cod_confirmed', 'completed', 'failed', 'cancelled', 'refunded']
  if (ids.length === 0 || ids.length > 500) {
    return res.status(400).json({ error: 'Select at least one order.' })
  }
  if (!allowedStatuses.includes(status)) {
    return res.status(400).json({ error: 'Order status is invalid.' })
  }
  const { rows } = await pool.query(
    `UPDATE orders SET status = $1, updated_at = NOW()
      WHERE id = ANY($2::text[])
      RETURNING id, status`,
    [status, ids],
  )
  res.json({ updated: rows.length, orders: rows })
})

app.get('/api/admin/customers', requireStaff, requirePermission('orders:manage'), async (_req, res) => {
  const { rows: users } = await pool.query(
    `SELECT id, email, role, first_name, last_name, phone, address, city, state, pin, country, created_at
       FROM users
      ORDER BY created_at DESC`,
  )
  const { rows: orders } = await pool.query(
    `SELECT id, customer_id, customer, amount_paise, status, payment_method, created_at
       FROM orders
      ORDER BY created_at DESC`,
  )
  const customers = new Map()
  for (const user of users) {
    customers.set(`user:${user.id}`, {
      key: `user:${user.id}`,
      id: String(user.id),
      registered: true,
      role: user.role,
      email: user.email,
      firstName: user.first_name || '',
      lastName: user.last_name || '',
      phone: user.phone || '',
      address: user.address || '',
      city: user.city || '',
      state: user.state || '',
      pin: user.pin || '',
      country: user.country || '',
      createdAt: user.created_at,
      orders: 0,
      spentPaise: 0,
      lastOrderAt: null,
      orderIds: [],
    })
  }
  const byEmail = new Map()
  for (const customer of customers.values()) byEmail.set(customer.email.toLowerCase(), customer)

  for (const order of orders) {
    const details = order.customer && typeof order.customer === 'object' ? order.customer : {}
    const email = String(details.email || '').trim().toLowerCase()
    let customer = order.customer_id ? customers.get(`user:${order.customer_id}`) : undefined
    if (!customer && email) customer = byEmail.get(email)
    if (!customer) {
      const key = email ? `guest:${email}` : `guest:${order.id}`
      customer = {
        key,
        id: null,
        registered: false,
        role: 'guest',
        email: details.email || '',
        firstName: details.firstName || '',
        lastName: details.lastName || '',
        phone: details.phone || '',
        address: details.address || '',
        city: details.city || '',
        state: details.state || '',
        pin: details.pin || '',
        country: details.country || '',
        createdAt: order.created_at,
        orders: 0,
        spentPaise: 0,
        lastOrderAt: null,
        orderIds: [],
      }
      customers.set(key, customer)
      if (email) byEmail.set(email, customer)
    }
    if (!customer.address && details.address) customer.address = details.address
    if (!customer.city && details.city) customer.city = details.city
    if (!customer.state && details.state) customer.state = details.state
    if (!customer.pin && details.pin) customer.pin = details.pin
    if (!customer.phone && details.phone) customer.phone = details.phone
    if (!customer.firstName && details.firstName) customer.firstName = details.firstName
    if (!customer.lastName && details.lastName) customer.lastName = details.lastName
    customer.orders += 1
    customer.orderIds.push(order.id)
    if (['paid', 'cod_confirmed', 'completed'].includes(order.status)) customer.spentPaise += order.amount_paise
    if (!customer.lastOrderAt || new Date(order.created_at) > new Date(customer.lastOrderAt)) {
      customer.lastOrderAt = order.created_at
    }
  }

  res.json(
    [...customers.values()].filter(
      (customer) => customer.role === 'customer' || customer.orders > 0,
    ),
  )
})

app.get('/api/admin/payments', requireStaff, requirePermission('orders:manage'), async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT id, amount_paise, currency, payment_method, status, customer,
            razorpay_order_id, razorpay_payment_id, created_at, updated_at
       FROM orders
      ORDER BY created_at DESC
      LIMIT 2000`,
  )
  res.json(rows)
})

app.get('/api/admin/reports', requireStaff, requirePermission('orders:manage'), async (_req, res) => {
  const { rows: orders } = await pool.query(
    `SELECT id, amount_paise, subtotal_paise, shipping_paise, discount_paise,
            payment_method, status, fulfillment_status, customer, items, created_at
       FROM orders
      ORDER BY created_at DESC`,
  )
  const revenueStatuses = new Set(['paid', 'cod_confirmed', 'completed'])
  const byStatus = {}
  const byPayment = {}
  const byDay = new Map()
  const products = new Map()
  let revenuePaise = 0
  let discountsPaise = 0
  let shippingPaise = 0
  let refundedPaise = 0

  for (const order of orders) {
    byStatus[order.status] = (byStatus[order.status] || 0) + 1
    const method = order.payment_method
    if (!byPayment[method]) byPayment[method] = { orders: 0, revenuePaise: 0 }
    byPayment[method].orders += 1
    if (order.status === 'refunded') refundedPaise += order.amount_paise
    if (!revenueStatuses.has(order.status)) continue
    revenuePaise += order.amount_paise
    discountsPaise += order.discount_paise || 0
    shippingPaise += order.shipping_paise || 0
    byPayment[method].revenuePaise += order.amount_paise
    const day = new Date(order.created_at).toISOString().slice(0, 10)
    const entry = byDay.get(day) || { date: day, orders: 0, revenuePaise: 0 }
    entry.orders += 1
    entry.revenuePaise += order.amount_paise
    byDay.set(day, entry)
    for (const item of Array.isArray(order.items) ? order.items : []) {
      const name = item.name || item.slug || 'Product'
      const current = products.get(name) || { name, quantity: 0, revenuePaise: 0 }
      current.quantity += Number(item.quantity) || 0
      current.revenuePaise += (Number(item.pricePaise) || 0) * (Number(item.quantity) || 0)
      products.set(name, current)
    }
  }

  const paidOrders = orders.filter((order) => revenueStatuses.has(order.status)).length
  res.json({
    totalOrders: orders.length,
    paidOrders,
    revenuePaise,
    averageOrderPaise: paidOrders ? Math.round(revenuePaise / paidOrders) : 0,
    discountsPaise,
    shippingPaise,
    refundedPaise,
    byStatus,
    byPayment,
    byDay: [...byDay.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30),
    topProducts: [...products.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 10),
  })
})

app.patch(
  '/api/admin/orders/:id/fulfillment',
  requireStaff,
  requirePermission('shipping:manage'),
  async (req, res) => {
    const allowedStatuses = ['unfulfilled', 'processing', 'shipped', 'delivered', 'cancelled']
    if (!allowedStatuses.includes(req.body?.status)) {
      return res.status(400).json({ error: 'Fulfillment status is invalid.' })
    }
    const trackingNumber =
      typeof req.body?.trackingNumber === 'string' ? req.body.trackingNumber.trim() : ''
    if (trackingNumber.length > 100) {
      return res.status(400).json({ error: 'Tracking number is too long.' })
    }
    const { rows } = await pool.query(
      `UPDATE orders
          SET fulfillment_status = $1,
              tracking_number = NULLIF($2, ''),
              shipped_at = CASE WHEN $1 = 'shipped' THEN COALESCE(shipped_at, NOW()) ELSE shipped_at END,
              delivered_at = CASE WHEN $1 = 'delivered' THEN COALESCE(delivered_at, NOW()) ELSE delivered_at END,
              updated_at = NOW()
        WHERE id = $3
        RETURNING id, fulfillment_status, shipping_provider, tracking_number, shipped_at, delivered_at`,
      [req.body.status, trackingNumber, req.params.id],
    )
    if (rows.length === 0) return res.status(404).json({ error: 'Order not found.' })
    res.json(rows[0])
  },
)

app.post(
  '/api/admin/orders/:id/ship',
  requireStaff,
  requirePermission('shipping:manage'),
  async (req, res) => {
    res.json(await createShipmentForOrder(req.params.id))
  },
)

app.get(
  '/api/admin/orders/:id/tracking',
  requireStaff,
  requirePermission('shipping:manage'),
  async (req, res) => {
    const { rows } = await pool.query(
      `SELECT tracking_number, shipping_provider
         FROM orders
        WHERE id = $1`,
      [req.params.id],
    )
    if (rows.length === 0) return res.status(404).json({ error: 'Order not found.' })
    if (!rows[0].tracking_number) {
      return res.status(404).json({ error: 'This order has no tracking number.' })
    }
    if (rows[0].shipping_provider !== 'shiprocket') {
      return res.json({ trackingNumber: rows[0].tracking_number, provider: 'manual' })
    }
    const credentials = await getShippingCredentials()
    const result = await trackShiprocketShipment(rows[0].tracking_number, credentials)
    res.json({
      trackingNumber: rows[0].tracking_number,
      provider: 'shiprocket',
      tracking: result,
    })
  },
)

app.patch('/api/admin/orders/:id/status', requireStaff, requirePermission('orders:manage'), async (req, res) => {
  const allowedStatuses = ['pending', 'paid', 'cod_confirmed', 'completed', 'failed', 'cancelled', 'refunded']
  if (!allowedStatuses.includes(req.body?.status)) {
    return res.status(400).json({ error: 'Order status is invalid.' })
  }
  const { rows } = await pool.query(
    `UPDATE orders SET status = $1, updated_at = NOW()
      WHERE id = $2
      RETURNING id, status, updated_at`,
    [req.body.status, req.params.id],
  )
  if (rows.length === 0) return res.status(404).json({ error: 'Order not found.' })
  res.json(rows[0])
})

const PRODUCT_RETURNING = `slug, name, price, mrp, bg, image, gallery, tags, category, category_label,
               categories, description, colors, attributes, variants, details, shipping, shipping_weight_grams,
               shipping_length_cm, shipping_width_cm, shipping_height_cm,
               seo_title, seo_description, seo_keywords, canonical_url,
               og_title, og_description, og_image`

function productValues(product) {
  const categories = (product.categories || [])
    .map((item) => String(item).trim())
    .filter(Boolean)
  const category =
    (typeof product.category === 'string' && product.category.trim()) || categories[0] || ''
  const categoryLabel =
    (typeof product.categoryLabel === 'string' && product.categoryLabel.trim()) || category
  return [
    product.slug,
    product.name.trim(),
    product.price,
    product.mrp,
    (typeof product.bg === 'string' && product.bg.trim()) || 'c-cream',
    product.image.trim(),
    (product.gallery || []).map((item) => String(item).trim()).filter(Boolean),
    product.tags.map((tag) => tag.trim()).filter(Boolean),
    category,
    categoryLabel,
    categories,
    product.description.trim(),
    JSON.stringify(product.colors),
    JSON.stringify(product.attributes || []),
    JSON.stringify(product.variants || []),
    product.details.map((item) => item.trim()).filter(Boolean),
    product.shipping.map((item) => item.trim()).filter(Boolean),
    product.shippingWeightGrams ?? 500,
    product.shippingLengthCm ?? 20,
    product.shippingWidthCm ?? 15,
    product.shippingHeightCm ?? 10,
    (product.seoTitle || '').trim(),
    (product.seoDescription || '').trim(),
    (product.seoKeywords || '').trim(),
    (product.canonicalUrl || '').trim(),
    (product.ogTitle || '').trim(),
    (product.ogDescription || '').trim(),
    (product.ogImage || '').trim(),
  ]
}

async function insertProduct(client, product) {
  const values = productValues(product)
  const { rows } = await client.query(
    `INSERT INTO products
       (slug, name, price, mrp, bg, image, gallery, tags, category, category_label,
        categories, description, colors, attributes, variants, details, shipping, shipping_weight_grams,
        shipping_length_cm, shipping_width_cm, shipping_height_cm,
        seo_title, seo_description, seo_keywords, canonical_url,
        og_title, og_description, og_image)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14::jsonb, $15::jsonb, $16, $17,
             $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28)
     RETURNING ${PRODUCT_RETURNING}`,
    values,
  )
  return toProduct(rows[0])
}

app.post('/api/admin/products/seed', requireStaff, requirePermission('products:manage'), async (req, res) => {
  if (!Array.isArray(req.body) || req.body.length > 500) {
    return res.status(400).json({ error: 'Expected a product list of up to 500 items.' })
  }

  for (const product of req.body) {
    const error = validateProduct(product)
    if (error) return res.status(400).json({ error })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    await client.query('LOCK TABLE products IN EXCLUSIVE MODE')
    const { rows } = await client.query('SELECT COUNT(*)::int AS count FROM products')
    if (rows[0].count > 0) {
      await client.query('ROLLBACK')
      return res.status(409).json({ error: 'The catalog already contains products.' })
    }

    for (const product of req.body) {
      await insertProduct(client, product)
    }
    await client.query('COMMIT')
    res.status(201).json({ count: req.body.length })
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
})

app.get('/api/admin/users', requireAdmin, requirePermission('users:manage'), async (_req, res) => {
  const { rows } = await pool.query(
    `SELECT id, email, role, first_name, last_name, phone, created_at
       FROM users
      ORDER BY created_at DESC`,
  )
  res.json(rows.map(toUser))
})

app.get('/api/admin/users/roles', requireAdmin, requirePermission('users:manage'), (_req, res) => {
  res.json(ROLE_PERMISSIONS)
})

app.post('/api/admin/users', requireAdmin, requirePermission('users:manage'), async (req, res) => {
  const error = validateUser(req.body)
  if (error) return res.status(400).json({ error })

  const passwordHash = await hashPassword(req.body.password)
  try {
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, role, first_name, last_name, phone)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email, role, first_name, last_name, phone, created_at`,
      [
        req.body.email.trim().toLowerCase(),
        passwordHash,
        req.body.role,
        req.body.firstName.trim(),
        req.body.lastName.trim(),
        req.body.phone.trim(),
      ],
    )
    res.status(201).json(toUser(rows[0]))
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'A user with this email already exists.' })
    }
    throw error
  }
})

app.patch('/api/admin/users/:id', requireAdmin, requirePermission('users:manage'), async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'User ID is invalid.' })
  const error = validateUser(req.body, { requirePassword: false })
  if (error) return res.status(400).json({ error })

  const target = await pool.query('SELECT id, role FROM users WHERE id = $1', [id])
  if (target.rows.length === 0) return res.status(404).json({ error: 'User not found.' })
  if (target.rows[0].id === req.adminUser.id && req.body.role !== 'admin') {
    return res.status(400).json({ error: 'You cannot remove your own administrator role.' })
  }

  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    if (target.rows[0].role === 'admin' && req.body.role !== 'admin') {
      const { rows } = await client.query(
        "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin'",
      )
      if (rows[0].count <= 1) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'At least one administrator is required.' })
      }
    }

    const passwordHash = req.body.password
      ? await hashPassword(req.body.password)
      : null
    const { rows } = await client.query(
      `UPDATE users
          SET email = $1,
              role = $2,
              first_name = $3,
              last_name = $4,
              phone = $5,
              password_hash = COALESCE($6, password_hash)
        WHERE id = $7
        RETURNING id, email, role, first_name, last_name, phone, created_at`,
      [
        req.body.email.trim().toLowerCase(),
        req.body.role,
        req.body.firstName.trim(),
        req.body.lastName.trim(),
        req.body.phone.trim(),
        passwordHash,
        id,
      ],
    )
    await client.query('COMMIT')
    res.json(toUser(rows[0]))
  } catch (error) {
    await client.query('ROLLBACK')
    if (error.code === '23505') {
      return res.status(409).json({ error: 'A user with this email already exists.' })
    }
    throw error
  } finally {
    client.release()
  }
})

app.delete('/api/admin/users/:id', requireAdmin, requirePermission('users:manage'), async (req, res) => {
  const id = Number(req.params.id)
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: 'User ID is invalid.' })
  if (id === req.adminUser.id) {
    return res.status(400).json({ error: 'You cannot delete your own account.' })
  }

  const target = await pool.query('SELECT role FROM users WHERE id = $1', [id])
  if (target.rows.length === 0) return res.status(404).json({ error: 'User not found.' })
  if (target.rows[0].role === 'admin') {
    const { rows } = await pool.query(
      "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin'",
    )
    if (rows[0].count <= 1) {
      return res.status(400).json({ error: 'At least one administrator is required.' })
    }
  }

  await pool.query('DELETE FROM users WHERE id = $1', [id])
  res.status(204).end()
})

app.post('/api/admin/products', requireStaff, requirePermission('products:manage'), async (req, res) => {
  const error = validateProduct(req.body)
  if (error) return res.status(400).json({ error })

  try {
    const product = await insertProduct(pool, req.body)
    res.status(201).json(product)
  } catch (cause) {
    if (cause.code === '23505') {
      return res.status(409).json({ error: 'A product with this slug already exists.' })
    }
    throw cause
  }
})

app.put('/api/admin/products/:slug', requireStaff, requirePermission('products:manage'), async (req, res) => {
  const error = validateProduct(req.body)
  if (error) return res.status(400).json({ error })

  const values = productValues(req.body)
  try {
    const { rows } = await pool.query(
      `UPDATE products
          SET slug = $1, name = $2, price = $3, mrp = $4, bg = $5, image = $6,
              gallery = $7, tags = $8, category = $9, category_label = $10, categories = $11,
              description = $12, colors = $13::jsonb, attributes = $14::jsonb, variants = $15::jsonb,
              details = $16, shipping = $17, shipping_weight_grams = $18, shipping_length_cm = $19,
              shipping_width_cm = $20, shipping_height_cm = $21,
              seo_title = $22, seo_description = $23, seo_keywords = $24, canonical_url = $25,
              og_title = $26, og_description = $27, og_image = $28, updated_at = NOW()
        WHERE slug = $29
        RETURNING ${PRODUCT_RETURNING}`,
      [...values, req.params.slug],
    )
    if (rows.length === 0) return res.status(404).json({ error: 'Product not found.' })
    res.json(toProduct(rows[0]))
  } catch (error) {
    if (error.code === '23505') {
      return res.status(409).json({ error: 'A product with this slug already exists.' })
    }
    throw error
  }
})

app.delete('/api/admin/products/:slug', requireStaff, requirePermission('products:manage'), async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM products WHERE slug = $1', [
    req.params.slug,
  ])
  if (rowCount === 0) return res.status(404).json({ error: 'Product not found.' })
  res.status(204).end()
})

app.get(
  '/api/admin/settings/seo',
  requireStaff,
  requirePermission('seo:manage'),
  async (_req, res) => {
    const { rows } = await pool.query('SELECT * FROM seo_settings WHERE id = 1')
    res.json(toSeoSettings(rows[0]))
  },
)

app.put(
  '/api/admin/settings/seo',
  requireStaff,
  requirePermission('seo:manage'),
  async (req, res) => {
    const error = validateSeoSettings(req.body)
    if (error) return res.status(400).json({ error })
    await pool.query(
      `UPDATE seo_settings
          SET site_title = $1,
              meta_description = $2,
              meta_keywords = $3,
              og_image = $4,
              twitter_handle = $5,
              organization_name = $6,
              organization_url = $7,
              updated_at = NOW()
        WHERE id = 1`,
      [
        req.body.siteTitle.trim(),
        req.body.metaDescription.trim(),
        req.body.metaKeywords.trim(),
        req.body.ogImage.trim(),
        req.body.twitterHandle.trim(),
        req.body.organizationName.trim(),
        req.body.organizationUrl.trim(),
      ],
    )
    const { rows } = await pool.query('SELECT * FROM seo_settings WHERE id = 1')
    res.json(toSeoSettings(rows[0]))
  },
)

app.get(
  '/api/admin/settings/site',
  requireStaff,
  requirePermission('site:manage'),
  async (_req, res) => {
    const { rows } = await pool.query('SELECT * FROM site_settings WHERE id = 1')
    res.json(toSiteSettings(rows[0]))
  },
)

app.put(
  '/api/admin/settings/site',
  requireStaff,
  requirePermission('site:manage'),
  async (req, res) => {
    const error = validateSiteSettings(req.body)
    if (error) return res.status(400).json({ error })
    const settings = sanitizeSiteSettings(req.body)
    await pool.query(
      `UPDATE site_settings
          SET settings = $1::jsonb,
              updated_at = NOW()
        WHERE id = 1`,
      [JSON.stringify(settings)],
    )
    const { rows } = await pool.query('SELECT * FROM site_settings WHERE id = 1')
    res.json(toSiteSettings(rows[0]))
  },
)

app.get(
  '/api/admin/email-templates',
  requireStaff,
  requirePermission('email:manage'),
  async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT * FROM email_templates ORDER BY name ASC`,
    )
    res.json(rows.map(toEmailTemplate))
  },
)

app.get(
  '/api/admin/email-templates/:id',
  requireStaff,
  requirePermission('email:manage'),
  async (req, res) => {
    const { rows } = await pool.query(`SELECT * FROM email_templates WHERE id = $1`, [
      req.params.id,
    ])
    if (rows.length === 0) return res.status(404).json({ error: 'Template not found.' })
    res.json(toEmailTemplate(rows[0]))
  },
)

app.post(
  '/api/admin/email-templates',
  requireStaff,
  requirePermission('email:manage'),
  async (req, res) => {
    const error = validateEmailTemplate(req.body)
    if (error) return res.status(400).json({ error })
    try {
      const { rows } = await pool.query(
        `INSERT INTO email_templates
           (key, name, event_label, subject, body_text, body_html, placeholders, enabled)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          req.body.key.trim(),
          req.body.name.trim(),
          req.body.eventLabel.trim(),
          req.body.subject.trim(),
          req.body.bodyText.trim(),
          req.body.bodyHtml.trim(),
          req.body.placeholders || [],
          req.body.enabled !== false,
        ],
      )
      res.status(201).json(toEmailTemplate(rows[0]))
    } catch (cause) {
      if (cause.code === '23505') {
        return res.status(409).json({ error: 'A template with this key already exists.' })
      }
      throw cause
    }
  },
)

app.put(
  '/api/admin/email-templates/:id',
  requireStaff,
  requirePermission('email:manage'),
  async (req, res) => {
    const error = validateEmailTemplate(req.body, { partial: true })
    if (error) return res.status(400).json({ error })
    const { rows } = await pool.query(
      `UPDATE email_templates
          SET name = $1,
              event_label = $2,
              subject = $3,
              body_text = $4,
              body_html = $5,
              placeholders = $6,
              enabled = $7,
              updated_at = NOW()
        WHERE id = $8
        RETURNING *`,
      [
        req.body.name.trim(),
        req.body.eventLabel.trim(),
        req.body.subject.trim(),
        req.body.bodyText.trim(),
        req.body.bodyHtml.trim(),
        req.body.placeholders || [],
        req.body.enabled !== false,
        req.params.id,
      ],
    )
    if (rows.length === 0) return res.status(404).json({ error: 'Template not found.' })

    if (rows[0].key === 'welcome') {
      await pool.query(
        `UPDATE email_settings
            SET welcome_subject = $1, welcome_text = $2, welcome_html = $3, updated_at = NOW()
          WHERE id = 1`,
        [rows[0].subject, rows[0].body_text, rows[0].body_html],
      )
    }

    res.json(toEmailTemplate(rows[0]))
  },
)

app.delete(
  '/api/admin/email-templates/:id',
  requireStaff,
  requirePermission('email:manage'),
  async (req, res) => {
    const { rows } = await pool.query(`SELECT key FROM email_templates WHERE id = $1`, [
      req.params.id,
    ])
    if (rows.length === 0) return res.status(404).json({ error: 'Template not found.' })
    if (rows[0].key === 'welcome') {
      return res.status(400).json({ error: 'The welcome template cannot be deleted.' })
    }
    await pool.query(`DELETE FROM email_templates WHERE id = $1`, [req.params.id])
    res.status(204).end()
  },
)

app.get(
  '/api/admin/categories',
  requireStaff,
  requirePermission('taxonomy:manage'),
  async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT c.*,
              (
                SELECT COUNT(*)::int
                  FROM products p
                 WHERE p.category = c.slug
                    OR c.slug = ANY (COALESCE(p.categories, '{}'::text[]))
              ) AS product_count
         FROM categories c
        ORDER BY c.sort_order ASC, c.name ASC`,
    )
    res.json(rows.map(toCategory))
  },
)

app.post(
  '/api/admin/categories',
  requireStaff,
  requirePermission('taxonomy:manage'),
  async (req, res) => {
    const error = validateCategory(req.body)
    if (error) return res.status(400).json({ error })
    const parent = await resolveTaxonomyParentId('categories', req.body.parentId)
    if (parent.error) return res.status(400).json({ error: parent.error })
    try {
      const { rows } = await pool.query(
        `INSERT INTO categories (slug, name, label, description, image, parent_id, sort_order, active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [
          req.body.slug.trim(),
          req.body.name.trim(),
          (req.body.label || req.body.name).trim(),
          (req.body.description || '').trim(),
          (req.body.image || '').trim(),
          parent.parentId,
          req.body.sortOrder ?? 0,
          req.body.active !== false,
        ],
      )
      res.status(201).json(toCategory(rows[0]))
    } catch (cause) {
      if (cause.code === '23505') {
        return res.status(409).json({ error: 'A category with this slug already exists.' })
      }
      throw cause
    }
  },
)

app.put(
  '/api/admin/categories/:id',
  requireStaff,
  requirePermission('taxonomy:manage'),
  async (req, res) => {
    const error = validateCategory(req.body)
    if (error) return res.status(400).json({ error })
    const parent = await resolveTaxonomyParentId('categories', req.body.parentId, req.params.id)
    if (parent.error) return res.status(400).json({ error: parent.error })
    try {
      const { rows } = await pool.query(
        `UPDATE categories
            SET slug = $1, name = $2, label = $3, description = $4, image = $5,
                parent_id = $6, sort_order = $7, active = $8, updated_at = NOW()
          WHERE id = $9
          RETURNING *`,
        [
          req.body.slug.trim(),
          req.body.name.trim(),
          (req.body.label || req.body.name).trim(),
          (req.body.description || '').trim(),
          (req.body.image || '').trim(),
          parent.parentId,
          req.body.sortOrder ?? 0,
          req.body.active !== false,
          req.params.id,
        ],
      )
      if (rows.length === 0) return res.status(404).json({ error: 'Category not found.' })
      res.json(toCategory(rows[0]))
    } catch (cause) {
      if (cause.code === '23505') {
        return res.status(409).json({ error: 'A category with this slug already exists.' })
      }
      throw cause
    }
  },
)

app.delete(
  '/api/admin/categories/:id',
  requireStaff,
  requirePermission('taxonomy:manage'),
  async (req, res) => {
    const { rowCount } = await pool.query(`DELETE FROM categories WHERE id = $1`, [
      req.params.id,
    ])
    if (rowCount === 0) return res.status(404).json({ error: 'Category not found.' })
    res.status(204).end()
  },
)

app.get(
  '/api/admin/tags',
  requireStaff,
  requirePermission('taxonomy:manage'),
  async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT t.*,
              (
                SELECT COUNT(*)::int
                  FROM products p
                 WHERE t.name = ANY (COALESCE(p.tags, '{}'::text[]))
              ) AS product_count
         FROM tags t
        ORDER BY t.sort_order ASC, t.name ASC`,
    )
    res.json(rows.map(toTag))
  },
)

app.post(
  '/api/admin/tags',
  requireStaff,
  requirePermission('taxonomy:manage'),
  async (req, res) => {
    const error = validateTag(req.body)
    if (error) return res.status(400).json({ error })
    const parent = await resolveTaxonomyParentId('tags', req.body.parentId)
    if (parent.error) return res.status(400).json({ error: parent.error })
    try {
      const { rows } = await pool.query(
        `INSERT INTO tags (slug, name, parent_id, sort_order, active)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [
          req.body.slug.trim(),
          req.body.name.trim(),
          parent.parentId,
          req.body.sortOrder ?? 0,
          req.body.active !== false,
        ],
      )
      res.status(201).json(toTag(rows[0]))
    } catch (cause) {
      if (cause.code === '23505') {
        return res.status(409).json({ error: 'A tag with this slug already exists.' })
      }
      throw cause
    }
  },
)

app.put(
  '/api/admin/tags/:id',
  requireStaff,
  requirePermission('taxonomy:manage'),
  async (req, res) => {
    const error = validateTag(req.body)
    if (error) return res.status(400).json({ error })
    const parent = await resolveTaxonomyParentId('tags', req.body.parentId, req.params.id)
    if (parent.error) return res.status(400).json({ error: parent.error })
    try {
      const { rows } = await pool.query(
        `UPDATE tags
            SET slug = $1, name = $2, parent_id = $3, sort_order = $4, active = $5, updated_at = NOW()
          WHERE id = $6
          RETURNING *`,
        [
          req.body.slug.trim(),
          req.body.name.trim(),
          parent.parentId,
          req.body.sortOrder ?? 0,
          req.body.active !== false,
          req.params.id,
        ],
      )
      if (rows.length === 0) return res.status(404).json({ error: 'Tag not found.' })
      res.json(toTag(rows[0]))
    } catch (cause) {
      if (cause.code === '23505') {
        return res.status(409).json({ error: 'A tag with this slug already exists.' })
      }
      throw cause
    }
  },
)

app.delete(
  '/api/admin/tags/:id',
  requireStaff,
  requirePermission('taxonomy:manage'),
  async (req, res) => {
    const { rowCount } = await pool.query(`DELETE FROM tags WHERE id = $1`, [req.params.id])
    if (rowCount === 0) return res.status(404).json({ error: 'Tag not found.' })
    res.status(204).end()
  },
)

app.get(
  '/api/admin/pages',
  requireStaff,
  requirePermission('pages:manage'),
  async (_req, res) => {
    const { rows } = await pool.query(`SELECT * FROM cms_pages ORDER BY title ASC`)
    res.json(rows.map(toCmsPage))
  },
)

app.post(
  '/api/admin/pages',
  requireStaff,
  requirePermission('pages:manage'),
  async (req, res) => {
    const error = validateCmsPage(req.body)
    if (error) return res.status(400).json({ error })
    try {
      const { rows } = await pool.query(
        `INSERT INTO cms_pages
           (slug, title, eyebrow, summary, content_html, sections, image, published,
            seo_title, seo_description, seo_keywords)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          req.body.slug.trim(),
          req.body.title.trim(),
          (req.body.eyebrow || '').trim(),
          (req.body.summary || '').trim(),
          (req.body.contentHtml || '').trim(),
          JSON.stringify(req.body.sections || []),
          (req.body.image || '').trim(),
          req.body.published !== false,
          (req.body.seoTitle || '').trim(),
          (req.body.seoDescription || '').trim(),
          (req.body.seoKeywords || '').trim(),
        ],
      )
      res.status(201).json(toCmsPage(rows[0]))
    } catch (cause) {
      if (cause.code === '23505') {
        return res.status(409).json({ error: 'A page with this slug already exists.' })
      }
      throw cause
    }
  },
)

app.put(
  '/api/admin/pages/:id',
  requireStaff,
  requirePermission('pages:manage'),
  async (req, res) => {
    const error = validateCmsPage(req.body)
    if (error) return res.status(400).json({ error })
    try {
      const { rows } = await pool.query(
        `UPDATE cms_pages
            SET slug = $1, title = $2, eyebrow = $3, summary = $4, content_html = $5,
                sections = $6::jsonb, image = $7, published = $8,
                seo_title = $9, seo_description = $10, seo_keywords = $11, updated_at = NOW()
          WHERE id = $12
          RETURNING *`,
        [
          req.body.slug.trim(),
          req.body.title.trim(),
          (req.body.eyebrow || '').trim(),
          (req.body.summary || '').trim(),
          (req.body.contentHtml || '').trim(),
          JSON.stringify(req.body.sections || []),
          (req.body.image || '').trim(),
          req.body.published !== false,
          (req.body.seoTitle || '').trim(),
          (req.body.seoDescription || '').trim(),
          (req.body.seoKeywords || '').trim(),
          req.params.id,
        ],
      )
      if (rows.length === 0) return res.status(404).json({ error: 'Page not found.' })
      res.json(toCmsPage(rows[0]))
    } catch (cause) {
      if (cause.code === '23505') {
        return res.status(409).json({ error: 'A page with this slug already exists.' })
      }
      throw cause
    }
  },
)

app.delete(
  '/api/admin/pages/:id',
  requireStaff,
  requirePermission('pages:manage'),
  async (req, res) => {
    const { rowCount } = await pool.query(`DELETE FROM cms_pages WHERE id = $1`, [req.params.id])
    if (rowCount === 0) return res.status(404).json({ error: 'Page not found.' })
    res.status(204).end()
  },
)

app.use((error, _req, res, _next) => {
  console.error('API request failed:', error)
  if (res.headersSent) return
  const status = error.status ?? (error instanceof multer.MulterError ? 400 : 500)
  res.status(status).json({
    error: status < 500 ? error.message : 'The request could not be completed.',
  })
})

async function start() {
  await initializeDatabase()
  app.listen(PORT, HOST, () => {
    console.log(`API running on http://${HOST}:${PORT}`)
  })
}

start().catch(async (error) => {
  console.error('API startup failed:', error)
  await pool.end()
  process.exitCode = 1
})
