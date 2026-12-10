const { Pool } = require('pg')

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
      role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'customer')),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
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
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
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
  }
}

module.exports = { initializeDatabase, pool, toProduct }
