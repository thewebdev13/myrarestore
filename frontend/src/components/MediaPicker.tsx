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

let mediaCache: { items: MediaItem[]; fetchedAt: number } | null = null
let mediaInflight: Promise<MediaItem[]> | null = null
const MEDIA_CACHE_TTL_MS = 30_000

function invalidateMediaCache() {
  mediaCache = null
  mediaInflight = null
}

async function fetchMediaLibrary(): Promise<MediaItem[]> {
  if (mediaCache && Date.now() - mediaCache.fetchedAt < MEDIA_CACHE_TTL_MS) {
    return mediaCache.items
  }
  if (mediaInflight) return mediaInflight

  mediaInflight = apiFetch('/admin/media')
    .then(async (response) => {
      if (!response.ok) throw new Error(await readError(response))
      const items = (await response.json()) as MediaItem[]
      mediaCache = { items, fetchedAt: Date.now() }
      return items
    })
    .finally(() => {
      mediaInflight = null
    })

  return mediaInflight
}

type MediaPickerProps = {
  value?: string
  onChange?: (url: string) => void
  label?: string
  multiple?: boolean
  selected?: string[]
  onChangeMany?: (urls: string[]) => void
  max?: number
}

export default function MediaPicker({
  value = '',
  onChange,
  label = 'Product image',
  multiple = false,
  selected = [],
  onChangeMany,
  max = 20,
}: MediaPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const selectedRef = useRef(selected)
  const valueRef = useRef(value)
  const [items, setItems] = useState<MediaItem[]>(mediaCache?.items ?? [])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<string[]>([])

  selectedRef.current = selected
  valueRef.current = value

  useEffect(() => {
    if (!open) return

    setPending(multiple ? [...selectedRef.current] : valueRef.current ? [valueRef.current] : [])

    let cancelled = false
    setLoading(true)
    setError(null)

    void fetchMediaLibrary()
      .then((next) => {
        if (!cancelled) setItems(next)
      })
      .catch((cause) => {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : 'Could not load media.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [open, multiple])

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
      invalidateMediaCache()
      setItems((current) => [uploaded, ...current])
      if (multiple) {
        setPending((current) =>
          current.includes(uploaded.url) || current.length >= max
            ? current
            : [...current, uploaded.url],
        )
      } else {
        onChange?.(uploaded.url)
        setOpen(false)
      }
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
      invalidateMediaCache()
      setItems((current) => current.filter((media) => media.id !== item.id))
      setPending((current) => current.filter((url) => url !== item.url))
      if (!multiple && value === item.url) onChange?.('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete media.')
    }
  }

  const togglePending = (url: string) => {
    setPending((current) => {
      if (current.includes(url)) return current.filter((item) => item !== url)
      if (current.length >= max) return current
      return [...current, url]
    })
  }

  const confirmSelection = () => {
    if (multiple) {
      onChangeMany?.(pending)
    } else if (pending[0]) {
      onChange?.(pending[0])
    }
    setOpen(false)
  }

  return (
    <div className="media-picker">
      <span className="media-picker-label">{label}</span>
      {!multiple && (
        <div className="media-picker-preview">
          {value ? (
            <img src={apiResourceUrl(value)} alt="" />
          ) : (
            <span className="media-picker-placeholder">No image selected</span>
          )}
          <div>
            <button type="button" className="admin-secondary-button" onClick={() => setOpen(true)}>
              {value ? 'Replace image' : 'Choose image'}
            </button>
            {value && (
              <button type="button" className="admin-text-button" onClick={() => onChange?.('')}>
                Remove
              </button>
            )}
          </div>
        </div>
      )}
      {multiple && (
        <div className="media-picker-multi-actions">
          <button type="button" className="admin-secondary-button" onClick={() => setOpen(true)}>
            {selected.length > 0 ? 'Add more images' : 'Choose images'}
          </button>
          <small>
            {selected.length}/{max} selected
          </small>
        </div>
      )}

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
                <h2>{multiple ? 'Select images' : 'Choose or upload an image'}</h2>
                {multiple ? (
                  <p className="editor-help">
                    Select up to {max} images, then confirm. {pending.length} selected.
                  </p>
                ) : null}
              </div>
              <button type="button" aria-label="Close media library" onClick={() => setOpen(false)}>
                ×
              </button>
            </header>

            <div className="media-upload">
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(event) => void uploadImage(event.target.files?.[0])}
              />
              <button
                type="button"
                className="admin-primary-button"
                disabled={uploading}
                onClick={() => inputRef.current?.click()}
              >
                {uploading ? 'Uploading…' : 'Upload new image'}
              </button>
              <small>JPG, PNG or WebP · Maximum 10 MB · Optimized automatically</small>
            </div>

            {error && (
              <div className="admin-alert" role="alert">
                {error}
              </div>
            )}
            {loading ? (
              <p className="admin-empty">Loading media…</p>
            ) : items.length === 0 ? (
              <p className="admin-empty">No uploaded images yet.</p>
            ) : (
              <div className="media-grid">
                {items.map((item) => {
                  const isSelected = pending.includes(item.url)
                  return (
                    <article key={item.id} className={isSelected ? 'selected' : undefined}>
                      <button
                        type="button"
                        className="media-select"
                        onClick={() => {
                          if (multiple) togglePending(item.url)
                          else {
                            onChange?.(item.url)
                            setOpen(false)
                          }
                        }}
                      >
                        <img src={apiResourceUrl(item.url)} alt={item.originalName} />
                        <strong>{item.originalName}</strong>
                        <small>
                          {item.width}×{item.height} · {formatBytes(item.sizeBytes)}
                        </small>
                        {multiple && isSelected ? (
                          <span className="media-selected-badge">Selected</span>
                        ) : null}
                      </button>
                      <button
                        type="button"
                        className="media-delete"
                        onClick={() => void removeMedia(item)}
                      >
                        Delete
                      </button>
                    </article>
                  )
                })}
              </div>
            )}

            {multiple ? (
              <footer className="media-modal-footer">
                <button type="button" className="admin-secondary-button" onClick={() => setOpen(false)}>
                  Cancel
                </button>
                <button type="button" className="admin-primary-button" onClick={confirmSelection}>
                  Use {pending.length || 0} image{pending.length === 1 ? '' : 's'}
                </button>
              </footer>
            ) : null}
          </section>
        </div>
      )}
    </div>
  )
}
