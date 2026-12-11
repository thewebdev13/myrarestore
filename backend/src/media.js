const path = require('node:path')
const fs = require('node:fs/promises')
const crypto = require('node:crypto')
const multer = require('multer')
const sharp = require('sharp')

const MEDIA_DIR = process.env.MEDIA_DIR
  ? path.resolve(process.env.MEDIA_DIR)
  : path.resolve(__dirname, '..', 'uploads')
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter(_req, file, callback) {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype)) {
      return callback(
        Object.assign(new Error('Only JPG, PNG, and WebP images are allowed.'), { status: 400 }),
      )
    }
    callback(null, true)
  },
})

async function ensureMediaDirectory() {
  await fs.mkdir(MEDIA_DIR, { recursive: true, mode: 0o750 })
}

async function storeImage(buffer, originalName) {
  await ensureMediaDirectory()
  const id = crypto.randomUUID()
  const filename = `${id}.webp`
  const destination = path.join(MEDIA_DIR, filename)
  const metadata = await sharp(buffer)
    .rotate()
    .resize({ width: 2400, height: 2400, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 84 })
    .toFile(destination)

  return {
    id,
    filename,
    originalName: path.basename(originalName).slice(0, 255),
    mimeType: 'image/webp',
    sizeBytes: metadata.size,
    width: metadata.width,
    height: metadata.height,
    url: `/api/media/${filename}`,
  }
}

async function deleteImage(filename) {
  if (!/^[0-9a-f-]{36}\.webp$/i.test(filename)) {
    throw Object.assign(new Error('Media filename is invalid.'), { status: 400 })
  }
  await fs.unlink(path.join(MEDIA_DIR, filename)).catch((error) => {
    if (error.code !== 'ENOENT') throw error
  })
}

module.exports = {
  MEDIA_DIR,
  deleteImage,
  storeImage,
  upload,
}
