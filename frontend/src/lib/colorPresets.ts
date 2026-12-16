export type ColorPreset = {
  name: string
  hex: string
}

/** Common storefront colours — pick one, or enter any custom hex. */
export const COLOR_PRESETS: ColorPreset[] = [
  { name: 'Black', hex: '#111111' },
  { name: 'White', hex: '#FFFFFF' },
  { name: 'Ivory', hex: '#FFFFF0' },
  { name: 'Grey', hex: '#6B7280' },
  { name: 'Silver', hex: '#C0C0C0' },
  { name: 'Charcoal', hex: '#36454F' },
  { name: 'Navy', hex: '#1E3A5F' },
  { name: 'Blue', hex: '#2563EB' },
  { name: 'Sky', hex: '#7DD3FC' },
  { name: 'Teal', hex: '#0D9488' },
  { name: 'Green', hex: '#16A34A' },
  { name: 'Olive', hex: '#6B8E23' },
  { name: 'Yellow', hex: '#EAB308' },
  { name: 'Orange', hex: '#F97316' },
  { name: 'Coral', hex: '#FF6F61' },
  { name: 'Red', hex: '#DC2626' },
  { name: 'Maroon', hex: '#7F1D1D' },
  { name: 'Pink', hex: '#EC4899' },
  { name: 'Rose', hex: '#F43F5E' },
  { name: 'Purple', hex: '#7C3AED' },
  { name: 'Lavender', hex: '#C4B5FD' },
  { name: 'Brown', hex: '#8B5E3C' },
  { name: 'Beige', hex: '#D4C4A8' },
  { name: 'Gold', hex: '#D4AF37' },
]

export function normalizeHex(value: string) {
  const raw = value.trim()
  if (!raw) return ''
  const withHash = raw.startsWith('#') ? raw : `#${raw}`
  if (/^#[0-9A-Fa-f]{3}$/.test(withHash)) {
    const [, a, b, c] = withHash
    return `#${a}${a}${b}${b}${c}${c}`.toUpperCase()
  }
  if (/^#[0-9A-Fa-f]{6}$/.test(withHash)) return withHash.toUpperCase()
  return withHash
}
