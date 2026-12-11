require('dotenv').config()

const path = require('node:path')
const fs = require('node:fs/promises')
const { initializeDatabase, pool } = require('./db')
const { MEDIA_DIR, storeImage } = require('./media')

const FRONTEND_PUBLIC_DIR = path.resolve(__dirname, '..', '..', 'frontend', 'public')

async function migrateFile(sourcePath) {
  const absolutePath = path.resolve(FRONTEND_PUBLIC_DIR, sourcePath.replace(/^\/+/, ''))
  if (!absolutePath.startsWith(FRONTEND_PUBLIC_DIR)) return null
  const buffer = await fs.readFile(absolutePath)
  const image = await storeImage(buffer, path.basename(absolutePath))
  await pool.query(
    `INSERT INTO media (
       id, filename, original_name, mime_type, size_bytes, width, height, url
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (filename) DO NOTHING`,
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
  return image.url
}

async function migrate() {
  await initializeDatabase()
  await fs.mkdir(MEDIA_DIR, { recursive: true })

  const { rows: products } = await pool.query(
    `SELECT slug, image FROM products
       WHERE image NOT LIKE '/api/media/%'
       AND image NOT LIKE 'https://%'`,
  )
  for (const product of products) {
    try {
      const url = await migrateFile(product.image)
      if (url) await pool.query('UPDATE products SET image = $1 WHERE slug = $2', [url, product.slug])
    } catch (error) {
      console.warn(`Could not migrate ${product.image}:`, error.message)
    }
  }

  const { rows: contentRows } = await pool.query(
    `SELECT content FROM site_content WHERE id = 1`,
  )
  if (contentRows[0]?.content?.hero?.image) {
    const currentImage = contentRows[0].content.hero.image
    if (!currentImage.startsWith('/api/media/') && !currentImage.startsWith('https://')) {
      try {
        const url = await migrateFile(currentImage)
        if (url) {
          await pool.query(
            `UPDATE site_content
                SET content = jsonb_set(content, '{hero,image}', to_jsonb($1::text), true)
              WHERE id = 1`,
            [url],
          )
        }
      } catch (error) {
        console.warn(`Could not migrate ${currentImage}:`, error.message)
      }
    }
  }

  console.log(`Migrated ${products.length} product images and homepage media where available.`)
  await pool.end()
}

migrate().catch(async (error) => {
  console.error('Media migration failed:', error)
  await pool.end()
  process.exitCode = 1
})
