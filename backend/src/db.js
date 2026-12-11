const { Pool } = require('pg')
const { DEFAULT_HOME_CONTENT } = require('./content')

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required. Add it to backend/.env before starting the API.')
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer' CHECK (role IN ('admin', 'manager', 'customer')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    ALTER TABLE users
      ADD COLUMN IF NOT EXISTS first_name TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS last_name TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT ''
  `)

  await pool.query(`
    ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check
  `)
  await pool.query(`
    ALTER TABLE users
      ADD CONSTRAINT users_role_check
      CHECK (role IN ('admin', 'manager', 'customer'))
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS products (
      slug TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      price NUMERIC(10, 2) NOT NULL CHECK (price > 0),
      mrp NUMERIC(10, 2) NOT NULL CHECK (mrp >= price),
      bg TEXT NOT NULL,
      image TEXT NOT NULL,
      tags TEXT[] NOT NULL DEFAULT '{}',
      category TEXT NOT NULL,
      category_label TEXT NOT NULL,
      description TEXT NOT NULL,
      colors JSONB NOT NULL DEFAULT '[]',
      details TEXT[] NOT NULL DEFAULT '{}',
      shipping TEXT[] NOT NULL DEFAULT '{}',
      shipping_weight_grams INTEGER NOT NULL DEFAULT 500 CHECK (shipping_weight_grams > 0),
      shipping_length_cm NUMERIC(8, 2) NOT NULL DEFAULT 20 CHECK (shipping_length_cm > 0),
      shipping_width_cm NUMERIC(8, 2) NOT NULL DEFAULT 15 CHECK (shipping_width_cm > 0),
      shipping_height_cm NUMERIC(8, 2) NOT NULL DEFAULT 10 CHECK (shipping_height_cm > 0),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    ALTER TABLE products
      ADD COLUMN IF NOT EXISTS shipping_weight_grams INTEGER NOT NULL DEFAULT 500,
      ADD COLUMN IF NOT EXISTS shipping_length_cm NUMERIC(8, 2) NOT NULL DEFAULT 20,
      ADD COLUMN IF NOT EXISTS shipping_width_cm NUMERIC(8, 2) NOT NULL DEFAULT 15,
      ADD COLUMN IF NOT EXISTS shipping_height_cm NUMERIC(8, 2) NOT NULL DEFAULT 10
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS site_content (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      content JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(
    `INSERT INTO site_content (id, content)
     VALUES (1, $1::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [JSON.stringify(DEFAULT_HOME_CONTENT)],
  )

  await pool.query(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      razorpay_order_id TEXT UNIQUE,
      razorpay_payment_id TEXT UNIQUE,
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
      currency TEXT NOT NULL DEFAULT 'INR',
      payment_method TEXT NOT NULL CHECK (payment_method IN ('razorpay', 'cod')),
      subtotal_paise INTEGER NOT NULL DEFAULT 0,
      shipping_paise INTEGER NOT NULL DEFAULT 0,
      discount_paise INTEGER NOT NULL DEFAULT 0,
      coupon_code TEXT,
      customer_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
      fulfillment_status TEXT NOT NULL DEFAULT 'unfulfilled' CHECK (
        fulfillment_status IN ('unfulfilled', 'processing', 'shipped', 'delivered', 'cancelled')
      ),
      shipping_provider TEXT NOT NULL DEFAULT 'manual',
      shipping_provider_order_id TEXT,
      tracking_number TEXT,
      shipped_at TIMESTAMPTZ,
      delivered_at TIMESTAMPTZ,
      status TEXT NOT NULL CHECK (
        status IN ('pending', 'paid', 'cod_confirmed', 'failed', 'cancelled')
      ),
      customer JSONB NOT NULL,
      items JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    ALTER TABLE orders
      ADD COLUMN IF NOT EXISTS subtotal_paise INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS shipping_paise INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS discount_paise INTEGER NOT NULL DEFAULT 0,
      ADD COLUMN IF NOT EXISTS coupon_code TEXT,
      ADD COLUMN IF NOT EXISTS customer_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS fulfillment_status TEXT NOT NULL DEFAULT 'unfulfilled',
      ADD COLUMN IF NOT EXISTS shipping_provider TEXT NOT NULL DEFAULT 'manual',
      ADD COLUMN IF NOT EXISTS shipping_provider_order_id TEXT,
      ADD COLUMN IF NOT EXISTS tracking_number TEXT,
      ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS store_settings (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      razorpay_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      cod_enabled BOOLEAN NOT NULL DEFAULT TRUE,
      razorpay_key_id_encrypted TEXT,
      razorpay_key_secret_encrypted TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    ALTER TABLE store_settings
      ADD COLUMN IF NOT EXISTS razorpay_key_id_encrypted TEXT,
      ADD COLUMN IF NOT EXISTS razorpay_key_secret_encrypted TEXT
  `)

  await pool.query(`
    INSERT INTO store_settings (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS coupons (
      id BIGSERIAL PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      type TEXT NOT NULL CHECK (type IN ('percentage', 'fixed')),
      value INTEGER NOT NULL CHECK (value > 0),
      min_subtotal_paise INTEGER NOT NULL DEFAULT 0 CHECK (min_subtotal_paise >= 0),
      max_discount_paise INTEGER CHECK (max_discount_paise > 0),
      usage_limit INTEGER CHECK (usage_limit > 0),
      used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
      active BOOLEAN NOT NULL DEFAULT TRUE,
      expires_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS shipping_settings (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      enabled BOOLEAN NOT NULL DEFAULT TRUE,
      provider TEXT NOT NULL DEFAULT 'manual' CHECK (provider IN ('manual', 'shiprocket')),
      flat_fee_paise INTEGER NOT NULL DEFAULT 9900 CHECK (flat_fee_paise >= 0),
      free_threshold_paise INTEGER NOT NULL DEFAULT 99900 CHECK (free_threshold_paise >= 0),
      serviceable_pins TEXT[] NOT NULL DEFAULT '{}',
      pickup_postcode TEXT NOT NULL DEFAULT '',
      pickup_location TEXT NOT NULL DEFAULT 'Primary',
      default_weight_grams INTEGER NOT NULL DEFAULT 500 CHECK (default_weight_grams > 0),
      default_length_cm NUMERIC(8, 2) NOT NULL DEFAULT 20 CHECK (default_length_cm > 0),
      default_width_cm NUMERIC(8, 2) NOT NULL DEFAULT 15 CHECK (default_width_cm > 0),
      default_height_cm NUMERIC(8, 2) NOT NULL DEFAULT 10 CHECK (default_height_cm > 0),
      auto_create_shipment BOOLEAN NOT NULL DEFAULT FALSE,
      shiprocket_email_encrypted TEXT,
      shiprocket_password_encrypted TEXT,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS media (
      id UUID PRIMARY KEY,
      filename TEXT NOT NULL UNIQUE,
      original_name TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
      width INTEGER NOT NULL CHECK (width > 0),
      height INTEGER NOT NULL CHECK (height > 0),
      url TEXT NOT NULL UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    ALTER TABLE shipping_settings
      ADD COLUMN IF NOT EXISTS shiprocket_email_encrypted TEXT,
      ADD COLUMN IF NOT EXISTS shiprocket_password_encrypted TEXT
  `)

  await pool.query(`
    INSERT INTO shipping_settings (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING
  `)
}

function toProduct(row) {
  return {
    slug: row.slug,
    name: row.name,
    price: Number(row.price),
    mrp: Number(row.mrp),
    bg: row.bg,
    image: row.image,
    tags: row.tags,
    category: row.category,
    categoryLabel: row.category_label,
    description: row.description,
    colors: row.colors,
    details: row.details,
    shipping: row.shipping,
    shippingWeightGrams: row.shipping_weight_grams,
    shippingLengthCm: Number(row.shipping_length_cm),
    shippingWidthCm: Number(row.shipping_width_cm),
    shippingHeightCm: Number(row.shipping_height_cm),
  }
}

module.exports = { initializeDatabase, pool, toProduct }
