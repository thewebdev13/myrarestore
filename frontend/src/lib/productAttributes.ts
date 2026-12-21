import type { ProductAttribute, ProductAttributeTerm, ProductVariant } from '../data/home'

export function newAttributeId() {
  return `attr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

export function newTermId() {
  return `term_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`
}

export function emptyAttribute(name = ''): ProductAttribute {
  return {
    id: newAttributeId(),
    name,
    visible: true,
    variation: true,
    terms: [],
  }
}

export function emptyTerm(name = '', colorHex = ''): ProductAttributeTerm {
  return {
    id: newTermId(),
    name,
    ...(colorHex ? { colorHex } : {}),
  }
}

export function isColorAttribute(name: string) {
  return /^(colou?r|colour)$/i.test(name.trim())
}

export function isSizeAttribute(name: string) {
  return /^size$/i.test(name.trim())
}

export function variantAttributeKey(attributes: Record<string, string> = {}) {
  return Object.keys(attributes)
    .sort((a, b) => a.localeCompare(b))
    .map((key) => `${key.trim().toLowerCase()}:${String(attributes[key] || '').trim().toLowerCase()}`)
    .join('|')
}

export function variantDisplayLabel(variant: ProductVariant, index = 0) {
  const fromAttrs = Object.values(variant.attributes ?? {}).filter(Boolean)
  if (fromAttrs.length > 0) return fromAttrs.join(' / ')
  const legacy = [variant.size, variant.color].filter(Boolean)
  if (legacy.length > 0) return legacy.join(' / ')
  if (variant.sku) return `SKU ${variant.sku}`
  return `Variant ${index + 1}`
}

export function variationAttributes(attributes: ProductAttribute[] = []) {
  return attributes.filter(
    (attr) => attr.variation && attr.name.trim() && (attr.terms?.length ?? 0) > 0,
  )
}

/** Cartesian product of variation attribute terms. */
export function attributeCombinations(
  attributes: ProductAttribute[],
): Record<string, string>[] {
  const attrs = variationAttributes(attributes)
  if (attrs.length === 0) return []

  return attrs.reduce<Record<string, string>[]>((combos, attr) => {
    const name = attr.name.trim()
    const terms = attr.terms.map((term) => term.name.trim()).filter(Boolean)
    if (combos.length === 0) {
      return terms.map((term) => ({ [name]: term }))
    }
    return combos.flatMap((combo) => terms.map((term) => ({ ...combo, [name]: term })))
  }, [])
}

export function legacyFieldsFromAttributes(
  combo: Record<string, string>,
  attributes: ProductAttribute[],
): Pick<ProductVariant, 'size' | 'color' | 'colorHex'> {
  let size = ''
  let color = ''
  let colorHex = ''

  for (const [name, value] of Object.entries(combo)) {
    if (isSizeAttribute(name)) size = value
    if (isColorAttribute(name)) {
      color = value
      const attr = attributes.find((item) => item.name.trim() === name.trim())
      const term = attr?.terms.find((item) => item.name.trim() === value.trim())
      if (term?.colorHex) colorHex = term.colorHex
    }
  }

  // If no explicit Size/Color attrs, keep first two values in size/color for older UI.
  const values = Object.values(combo)
  if (!size && values[0]) size = values[0]
  if (!color && values[1]) color = values[1]

  return {
    ...(size ? { size } : {}),
    ...(color ? { color } : {}),
    ...(colorHex ? { colorHex } : {}),
  }
}

export function generateVariantsFromAttributes(
  attributes: ProductAttribute[],
  existing: ProductVariant[],
  defaults: { price: number; mrp: number },
  createId: () => string,
): ProductVariant[] {
  const combos = attributeCombinations(attributes)
  if (combos.length === 0) return existing

  const byKey = new Map<string, ProductVariant>()
  for (const variant of existing) {
    if (variant.attributes && Object.keys(variant.attributes).length > 0) {
      byKey.set(variantAttributeKey(variant.attributes), variant)
      continue
    }
    const legacyKey = variantAttributeKey({
      ...(variant.size ? { Size: variant.size } : {}),
      ...(variant.color ? { Color: variant.color } : {}),
    })
    if (legacyKey) byKey.set(legacyKey, variant)
  }

  return combos.map((combo) => {
    const key = variantAttributeKey(combo)
    const prev = byKey.get(key)
    const legacy = legacyFieldsFromAttributes(combo, attributes)
    return {
      id: prev?.id || createId(),
      sku: prev?.sku || '',
      attributes: combo,
      ...legacy,
      colorHex: legacy.colorHex || prev?.colorHex || '',
      price: prev?.price || defaults.price || 0,
      mrp: prev?.mrp || defaults.mrp || defaults.price || 0,
      stock: prev?.stock ?? 0,
      image: prev?.image || '',
      allowBackorder: Boolean(prev?.allowBackorder),
    }
  })
}

export function inferAttributesFromVariants(
  variants: ProductVariant[] = [],
): ProductAttribute[] {
  if (variants.some((variant) => variant.attributes && Object.keys(variant.attributes).length > 0)) {
    const names: string[] = []
    const termMap = new Map<string, Map<string, ProductAttributeTerm>>()
    for (const variant of variants) {
      for (const [name, value] of Object.entries(variant.attributes ?? {})) {
        if (!termMap.has(name)) {
          names.push(name)
          termMap.set(name, new Map())
        }
        const terms = termMap.get(name)!
        if (!terms.has(value)) {
          terms.set(
            value,
            emptyTerm(
              value,
              isColorAttribute(name) ? variant.colorHex || '' : '',
            ),
          )
        }
      }
    }
    return names.map((name) => ({
      ...emptyAttribute(name),
      terms: [...(termMap.get(name)?.values() ?? [])],
    }))
  }

  const sizes = new Map<string, ProductAttributeTerm>()
  const colors = new Map<string, ProductAttributeTerm>()
  for (const variant of variants) {
    if (variant.size?.trim() && !sizes.has(variant.size.trim())) {
      sizes.set(variant.size.trim(), emptyTerm(variant.size.trim()))
    }
    if (variant.color?.trim() && !colors.has(variant.color.trim())) {
      colors.set(
        variant.color.trim(),
        emptyTerm(variant.color.trim(), variant.colorHex || ''),
      )
    }
  }

  const inferred: ProductAttribute[] = []
  if (sizes.size > 0) {
    inferred.push({ ...emptyAttribute('Size'), terms: [...sizes.values()] })
  }
  if (colors.size > 0) {
    inferred.push({ ...emptyAttribute('Color'), terms: [...colors.values()] })
  }
  return inferred
}

export function parseTermsLines(
  value: string,
  asColor = false,
  previous: ProductAttributeTerm[] = [],
): ProductAttributeTerm[] {
  return value
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const previousTerm = previous[index]
      if (asColor && line.includes('|')) {
        const [name = '', hex = ''] = line.split('|')
        return {
          ...emptyTerm(name.trim(), hex.trim()),
          id: previousTerm?.id ?? newTermId(),
        }
      }
      return {
        ...emptyTerm(line),
        id: previousTerm?.id ?? newTermId(),
        ...(previousTerm?.colorHex && previousTerm.name === line
          ? { colorHex: previousTerm.colorHex }
          : {}),
      }
    })
}

export function termsToLines(terms: ProductAttributeTerm[], asColor = false) {
  return terms
    .map((term) =>
      asColor && term.colorHex ? `${term.name}|${term.colorHex}` : term.name,
    )
    .join('\n')
}

export function findVariantIndex(
  variants: ProductVariant[],
  selected: Record<string, string>,
) {
  const key = variantAttributeKey(selected)
  if (!key) return -1
  return variants.findIndex(
    (variant) => variantAttributeKey(variant.attributes ?? {}) === key,
  )
}
