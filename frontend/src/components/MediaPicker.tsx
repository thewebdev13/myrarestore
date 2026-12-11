import { useEffect, useRef, useState } from 'react'
import { apiFetch, apiResourceUrl } from '../api'

type MediaItem = {
  id: string
  originalName: string
  width: number
  height: number
  sizeBytes: number
  url: string
  createdAt: string
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1)} MB`
    : `${Math.round(bytes / 1024)} KB`
}

export default function MediaPicker({
  value,
  onChange,
  label = 'Product image',
}: {
  value: string
  onChange: (url: string) => void
  label?: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [items, setItems] = useState<MediaItem[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadMedia = async () => {
    setLoading(true)
    try {
      const response = await apiFetch('/admin/media')
      if (!response.ok) throw new Error(await readError(response))
      setItems((await response.json()) as MediaItem[])
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load media.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) void loadMedia()
  }, [open])

  const uploadImage = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    setError(null)
    const formData = new FormData()
    formData.set('image', file)
    try {
      const response = await apiFetch('/admin/media', {
        method: 'POST',
        body: formData,
      })
      if (!response.ok) throw new Error(await readError(response))
      const uploaded = (await response.json()) as MediaItem
      setItems((current) => [uploaded, ...current])
      onChange(uploaded.url)
      setOpen(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not upload image.')
    } finally {
      setUploading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const removeMedia = async (item: MediaItem) => {
    if (!window.confirm(`Delete "${item.originalName}" from the media library?`)) return
    try {
      const response = await apiFetch(`/admin/media/${item.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response))
      setItems((current) => current.filter((media) => media.id !== item.id))
      if (value === item.url) onChange('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete media.')
    }
  }

  return (
    <div className="media-picker">
      <span className="media-picker-label">{label}</span>
      <div className="media-picker-preview">
        {value ? <img src={apiResourceUrl(value)} alt="" /> : <span className="media-picker-placeholder">No image selected</span>}
        <div>
          <button type="button" className="admin-secondary-button" onClick={() => setOpen(true)}>
            {value ? 'Replace image' : 'Choose image'}
          </button>
          {value && (
            <button type="button" className="admin-text-button" onClick={() => onChange('')}>
              Remove
            </button>
          )}
        </div>
      </div>

      {open && (
        <div className="media-modal-backdrop" role="presentation" onMouseDown={() => setOpen(false)}>
          <section
            className="media-modal"
            role="dialog"
            aria-modal="true"
            aria-label="Media library"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <header>
              <div>
                <span className="dashboard-eyebrow">MEDIA LIBRARY</span>
                <h2>Choose or upload an image</h2>
              </div>
              <button type="button" aria-label="Close media library" onClick={() => setOpen(false)}>×</button>
            </header>

            <div className="media-upload">
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => void uploadImage(event.target.files?.[0])}
              />
              <button type="button" className="admin-primary-button" disabled={uploading} onClick={() => inputRef.current?.click()}>
                {uploading ? 'Uploading…' : 'Upload new image'}
              </button>
              <small>JPG, PNG or WebP · Maximum 10 MB · Optimized automatically</small>
            </div>

            {error && <div className="admin-alert" role="alert">{error}</div>}
            {loading ? (
              <p className="admin-empty">Loading media…</p>
            ) : items.length === 0 ? (
              <p className="admin-empty">No uploaded images yet.</p>
            ) : (
              <div className="media-grid">
                {items.map((item) => (
                  <article key={item.id} className={value === item.url ? 'selected' : undefined}>
                    <button type="button" className="media-select" onClick={() => {
                      onChange(item.url)
                      setOpen(false)
                    }}>
                      <img src={apiResourceUrl(item.url)} alt={item.originalName} />
                      <strong>{item.originalName}</strong>
                      <small>{item.width}×{item.height} · {formatBytes(item.sizeBytes)}</small>
                    </button>
                    <button type="button" className="media-delete" onClick={() => void removeMedia(item)}>Delete</button>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  )
}
