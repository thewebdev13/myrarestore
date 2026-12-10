require('dotenv').config()

const cors = require('cors')
const express = require('express')
const cookieParser = require('cookie-parser')
const rateLimit = require('express-rate-limit')
const jwt = require('jsonwebtoken')
const {
  hashPassword,
  matchesSetupKey,
  signAdminToken,
  validateCredentials,
  verifyAdminToken,
  verifyPassword,
} = require('./auth')
const { initializeDatabase, pool, toProduct } = require('./db')
const { validateProduct } = require('./products')

const app = express()
const PORT = process.env.PORT || 4000
const HOST = process.env.NODE_ENV === 'development' ? '127.0.0.1' : '0.0.0.0'
const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || 'http://localhost:5173'
const JWT_SECRET = process.env.JWT_SECRET
const ADMIN_SETUP_KEY = process.env.ADMIN_SETUP_KEY
const ADMIN_COOKIE = 'myrarestore_admin'
const COOKIE_OPTIONS = {
  httpOnly: true,
  maxAge: 60 * 60 * 1000,
  path: '/api',
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
}

if (!JWT_SECRET || Buffer.byteLength(JWT_SECRET) < 32) {
  throw new Error('JWT_SECRET must be set to a random value of at least 32 bytes.')
}
if (!ADMIN_SETUP_KEY || Buffer.byteLength(ADMIN_SETUP_KEY) < 32) {
  throw new Error('ADMIN_SETUP_KEY must be set to a random value of at least 32 bytes.')
}

app.use(
  cors({
    origin: CLIENT_ORIGIN,
    credentials: true,
  }),
)
app.use(express.json({ limit: '1mb' }))
app.use(cookieParser())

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

function clearAdminCookie(res) {
  res.clearCookie(ADMIN_COOKIE, {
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

  if (claims.role !== 'admin' || !/^\d+$/.test(claims.sub)) return null
  const { rows } = await pool.query(
    "SELECT id, email, role FROM users WHERE id = $1 AND role = 'admin'",
    [claims.sub],
  )
  return rows[0] ?? null
}

async function requireAdmin(req, res, next) {
  try {
    const user = await getAdminFromRequest(req)
    if (!user) {
      clearAdminCookie(res)
      return res.status(401).json({ error: 'Admin authentication is required.' })
    }
    req.adminUser = user
    next()
  } catch (error) {
    next(error)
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
  const [adminResult, user] = await Promise.all([
    pool.query("SELECT EXISTS (SELECT 1 FROM users WHERE role = 'admin') AS exists"),
    getAdminFromRequest(req),
  ])
  if (req.cookies[ADMIN_COOKIE] && !user) clearAdminCookie(res)
  res.json({
    needsAdminSetup: !adminResult.rows[0].exists,
    user: user ? { id: user.id, email: user.email, role: user.role } : null,
  })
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
    "SELECT id, email, role, password_hash FROM users WHERE email = $1 AND role = 'admin'",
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
    `SELECT slug, name, price, mrp, bg, image, tags, category, category_label,
            description, colors, details, shipping
       FROM products
      ORDER BY created_at DESC, name ASC`,
  )
  res.json(rows.map(toProduct))
})

function productValues(product) {
  return [
    product.slug,
    product.name.trim(),
    product.price,
    product.mrp,
    product.bg.trim(),
    product.image.trim(),
    product.tags.map((tag) => tag.trim()).filter(Boolean),
    product.category.trim(),
    product.categoryLabel.trim(),
    product.description.trim(),
    JSON.stringify(product.colors),
    product.details.map((item) => item.trim()).filter(Boolean),
    product.shipping.map((item) => item.trim()).filter(Boolean),
  ]
}

async function insertProduct(client, product) {
  const values = productValues(product)
  const { rows } = await client.query(
    `INSERT INTO products
       (slug, name, price, mrp, bg, image, tags, category, category_label,
        description, colors, details, shipping)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11::jsonb, $12, $13)
     RETURNING slug, name, price, mrp, bg, image, tags, category, category_label,
               description, colors, details, shipping`,
    values,
  )
  return toProduct(rows[0])
}

app.post('/api/admin/products/seed', requireAdmin, async (req, res) => {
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

app.post('/api/admin/products', requireAdmin, async (req, res) => {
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

app.put('/api/admin/products/:slug', requireAdmin, async (req, res) => {
  const error = validateProduct(req.body)
  if (error) return res.status(400).json({ error })

  const values = productValues(req.body)
  try {
    const { rows } = await pool.query(
      `UPDATE products
          SET slug = $1, name = $2, price = $3, mrp = $4, bg = $5, image = $6,
              tags = $7, category = $8, category_label = $9, description = $10,
              colors = $11::jsonb, details = $12, shipping = $13, updated_at = NOW()
        WHERE slug = $14
        RETURNING slug, name, price, mrp, bg, image, tags, category, category_label,
                  description, colors, details, shipping`,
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

app.delete('/api/admin/products/:slug', requireAdmin, async (req, res) => {
  const { rowCount } = await pool.query('DELETE FROM products WHERE slug = $1', [
    req.params.slug,
  ])
  if (rowCount === 0) return res.status(404).json({ error: 'Product not found.' })
  res.status(204).end()
})

app.use((error, _req, res, _next) => {
  console.error('API request failed:', error)
  if (res.headersSent) return
  res.status(500).json({ error: 'The request could not be completed.' })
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
