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
      ADD COLUMN IF NOT EXISTS phone TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS address TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS city TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS state TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS pin TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS country TEXT NOT NULL DEFAULT 'India'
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
      ADD COLUMN IF NOT EXISTS shipping_height_cm NUMERIC(8, 2) NOT NULL DEFAULT 10,
      ADD COLUMN IF NOT EXISTS gallery TEXT[] NOT NULL DEFAULT '{}',
      ADD COLUMN IF NOT EXISTS variants JSONB NOT NULL DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS attributes JSONB NOT NULL DEFAULT '[]',
      ADD COLUMN IF NOT EXISTS seo_title TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS seo_description TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS seo_keywords TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS canonical_url TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS og_title TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS og_description TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS og_image TEXT NOT NULL DEFAULT ''
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS seo_settings (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      site_title TEXT NOT NULL DEFAULT 'My Rare Store | Ordinary Ends Here',
      meta_description TEXT NOT NULL DEFAULT 'A curated collection of rare, fun and unique finds you will not get everywhere.',
      meta_keywords TEXT NOT NULL DEFAULT 'rare finds, unique gifts, my rare store',
      og_image TEXT NOT NULL DEFAULT '/logo.jpg',
      twitter_handle TEXT NOT NULL DEFAULT '',
      organization_name TEXT NOT NULL DEFAULT 'My Rare Store',
      organization_url TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    INSERT INTO seo_settings (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING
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
      ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS customer_ip TEXT NOT NULL DEFAULT '',
      ADD COLUMN IF NOT EXISTS trashed BOOLEAN NOT NULL DEFAULT FALSE,
      ADD COLUMN IF NOT EXISTS billing JSONB,
      ADD COLUMN IF NOT EXISTS custom_fields JSONB NOT NULL DEFAULT '[]'
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS order_notes (
      id BIGSERIAL PRIMARY KEY,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'customer')),
      author TEXT NOT NULL DEFAULT 'System',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check
  `)
  await pool.query(`
    ALTER TABLE orders
      ADD CONSTRAINT orders_status_check
      CHECK (status IN ('pending', 'paid', 'cod_confirmed', 'completed', 'failed', 'cancelled', 'refunded'))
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

  await pool.query(`
    CREATE TABLE IF NOT EXISTS email_settings (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      enabled BOOLEAN NOT NULL DEFAULT FALSE,
      from_email TEXT NOT NULL DEFAULT '',
      from_name TEXT NOT NULL DEFAULT 'My Rare Store',
      smtp_host TEXT NOT NULL DEFAULT '',
      smtp_port INTEGER NOT NULL DEFAULT 587 CHECK (smtp_port BETWEEN 1 AND 65535),
      smtp_secure BOOLEAN NOT NULL DEFAULT FALSE,
      smtp_user TEXT NOT NULL DEFAULT '',
      smtp_pass_encrypted TEXT,
      welcome_subject TEXT NOT NULL DEFAULT 'Welcome to My Rare Store, {{firstName}}',
      welcome_text TEXT NOT NULL DEFAULT '',
      welcome_html TEXT NOT NULL DEFAULT '',
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    INSERT INTO email_settings (id)
    VALUES (1)
    ON CONFLICT (id) DO NOTHING
  `)

  const { DEFAULT_WELCOME_HTML, DEFAULT_WELCOME_TEXT } = require('./email-settings')
  await pool.query(
    `UPDATE email_settings
        SET welcome_text = CASE WHEN welcome_text = '' THEN $1 ELSE welcome_text END,
            welcome_html = CASE WHEN welcome_html = '' THEN $2 ELSE welcome_html END
      WHERE id = 1`,
    [DEFAULT_WELCOME_TEXT, DEFAULT_WELCOME_HTML],
  )

  await pool.query(`
    CREATE TABLE IF NOT EXISTS email_templates (
      id BIGSERIAL PRIMARY KEY,
      key TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      event_label TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL,
      body_text TEXT NOT NULL,
      body_html TEXT NOT NULL,
      placeholders TEXT[] NOT NULL DEFAULT '{}',
      enabled BOOLEAN NOT NULL DEFAULT TRUE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  const {
    DEFAULT_CMS_PAGES,
    DEFAULT_EMAIL_TEMPLATES,
  } = require('./cms')
  for (const template of DEFAULT_EMAIL_TEMPLATES) {
    await pool.query(
      `INSERT INTO email_templates
         (key, name, event_label, subject, body_text, body_html, placeholders, enabled)
       VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
       ON CONFLICT (key) DO NOTHING`,
      [
        template.key,
        template.name,
        template.eventLabel,
        template.subject,
        template.bodyText,
        template.bodyHtml,
        template.placeholders,
      ],
    )
  }

  // Prefer DB welcome template when seeding from legacy columns
  const { rows: welcomeRows } = await pool.query(
    `SELECT welcome_subject, welcome_text, welcome_html FROM email_settings WHERE id = 1`,
  )
  if (welcomeRows[0]?.welcome_text) {
    await pool.query(
      `UPDATE email_templates
          SET subject = COALESCE(NULLIF($1, ''), subject),
              body_text = COALESCE(NULLIF($2, ''), body_text),
              body_html = COALESCE(NULLIF($3, ''), body_html),
              updated_at = NOW()
        WHERE key = 'welcome'
          AND body_text = $4`,
      [
        welcomeRows[0].welcome_subject,
        welcomeRows[0].welcome_text,
        welcomeRows[0].welcome_html,
        DEFAULT_WELCOME_TEXT,
      ],
    )
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS categories (
      id BIGSERIAL PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      image TEXT NOT NULL DEFAULT '',
      parent_id BIGINT REFERENCES categories(id) ON DELETE SET NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    ALTER TABLE categories
      ADD COLUMN IF NOT EXISTS parent_id BIGINT REFERENCES categories(id) ON DELETE SET NULL
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS tags (
      id BIGSERIAL PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      parent_id BIGINT REFERENCES tags(id) ON DELETE SET NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      active BOOLEAN NOT NULL DEFAULT TRUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    ALTER TABLE tags
      ADD COLUMN IF NOT EXISTS parent_id BIGINT REFERENCES tags(id) ON DELETE SET NULL
  `)

  await pool.query(`
    ALTER TABLE products
      ADD COLUMN IF NOT EXISTS categories TEXT[] NOT NULL DEFAULT '{}'
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS cms_pages (
      id BIGSERIAL PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      eyebrow TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      content_html TEXT NOT NULL DEFAULT '',
      sections JSONB NOT NULL DEFAULT '[]',
      image TEXT NOT NULL DEFAULT '',
      published BOOLEAN NOT NULL DEFAULT TRUE,
      seo_title TEXT NOT NULL DEFAULT '',
      seo_description TEXT NOT NULL DEFAULT '',
      seo_keywords TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  for (const page of DEFAULT_CMS_PAGES) {
    await pool.query(
      `INSERT INTO cms_pages
         (slug, title, eyebrow, summary, content_html, sections, published)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, TRUE)
       ON CONFLICT (slug) DO NOTHING`,
      [
        page.slug,
        page.title,
        page.eyebrow,
        page.summary,
        page.contentHtml,
        JSON.stringify(page.sections),
      ],
    )
  }

  // Seed categories/tags from existing products when empty
  const { rows: categoryCount } = await pool.query('SELECT COUNT(*)::int AS count FROM categories')
  if (categoryCount[0].count === 0) {
    const { rows: productCategories } = await pool.query(
      `SELECT DISTINCT category, category_label FROM products WHERE category <> ''`,
    )
    let order = 0
    for (const row of productCategories) {
      const slug = String(row.category)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      if (!slug) continue
      await pool.query(
        `INSERT INTO categories (slug, name, label, sort_order, active)
         VALUES ($1, $2, $3, $4, TRUE)
         ON CONFLICT (slug) DO NOTHING`,
        [slug, row.category, row.category_label || row.category, order++],
      )
    }
  }

  const { rows: tagCount } = await pool.query('SELECT COUNT(*)::int AS count FROM tags')
  if (tagCount[0].count === 0) {
    const { rows: productTags } = await pool.query(
      `SELECT DISTINCT UNNEST(tags) AS tag FROM products`,
    )
    let order = 0
    for (const row of productTags) {
      const name = String(row.tag || '').trim()
      if (!name) continue
      const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      if (!slug) continue
      await pool.query(
        `INSERT INTO tags (slug, name, sort_order, active)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (slug) DO NOTHING`,
        [slug, name, order++],
      )
    }
  }

  // Ensure homepage content includes heroSlides
  const { rows: homeRows } = await pool.query('SELECT content FROM site_content WHERE id = 1')
  if (homeRows[0]?.content && !Array.isArray(homeRows[0].content.heroSlides)) {
    await pool.query(
      `UPDATE site_content
          SET content = content || jsonb_build_object('heroSlides', $1::jsonb),
              updated_at = NOW()
        WHERE id = 1`,
      [JSON.stringify(DEFAULT_HOME_CONTENT.heroSlides)],
    )
  }

  const { defaultSiteSettings } = require('./site-settings')
  await pool.query(`
    CREATE TABLE IF NOT EXISTS site_settings (
      id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
      settings JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
  await pool.query(
    `INSERT INTO site_settings (id, settings)
     VALUES (1, $1::jsonb)
     ON CONFLICT (id) DO NOTHING`,
    [JSON.stringify(defaultSiteSettings())],
  )

  await pool.query(`
    CREATE TABLE IF NOT EXISTS password_reset_tokens (
      id BIGSERIAL PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
  await pool.query(`
    CREATE INDEX IF NOT EXISTS password_reset_tokens_user_id_idx
      ON password_reset_tokens (user_id)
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
    gallery: Array.isArray(row.gallery) ? row.gallery : [],
    tags: row.tags,
    category: row.category,
    categoryLabel: row.category_label,
    categories: Array.isArray(row.categories) ? row.categories : [],
    description: row.description,
    colors: row.colors,
    attributes: Array.isArray(row.attributes) ? row.attributes : [],
    variants: Array.isArray(row.variants) ? row.variants : [],
    details: row.details,
    shipping: row.shipping,
    shippingWeightGrams: row.shipping_weight_grams,
    shippingLengthCm: Number(row.shipping_length_cm),
    shippingWidthCm: Number(row.shipping_width_cm),
    shippingHeightCm: Number(row.shipping_height_cm),
    seoTitle: row.seo_title || '',
    seoDescription: row.seo_description || '',
    seoKeywords: row.seo_keywords || '',
    canonicalUrl: row.canonical_url || '',
    ogTitle: row.og_title || '',
    ogDescription: row.og_description || '',
    ogImage: row.og_image || '',
  }
}

module.exports = { initializeDatabase, pool, toProduct }
