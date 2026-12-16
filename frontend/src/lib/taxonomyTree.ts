export type TaxonomyNode = {
  id: number
  parentId?: number | null
  sortOrder?: number
  name: string
}

export type FlatTaxonomyNode<T extends TaxonomyNode> = T & { depth: number }

/** Depth-first flatten for checkbox / list hierarchy (WordPress-style). */
export function flattenTaxonomyTree<T extends TaxonomyNode>(items: T[]): FlatTaxonomyNode<T>[] {
  const byParent = new Map<number | null, T[]>()
  const ids = new Set(items.map((item) => item.id))

  for (const item of items) {
    const rawParent = item.parentId ?? null
    const parentId = rawParent != null && ids.has(rawParent) ? rawParent : null
    const list = byParent.get(parentId) ?? []
    list.push(item)
    byParent.set(parentId, list)
  }

  for (const list of byParent.values()) {
    list.sort(
      (a, b) =>
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name),
    )
  }

  const out: FlatTaxonomyNode<T>[] = []
  const walk = (parentId: number | null, depth: number) => {
    for (const item of byParent.get(parentId) ?? []) {
      out.push({ ...item, depth })
      walk(item.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

/** IDs that would create a cycle if chosen as parent of `itemId`. */
export function descendantIds<T extends TaxonomyNode>(items: T[], itemId: number): Set<number> {
  const children = new Map<number, number[]>()
  for (const item of items) {
    const parent = item.parentId ?? null
    if (parent == null) continue
    const list = children.get(parent) ?? []
    list.push(item.id)
    children.set(parent, list)
  }
  const found = new Set<number>()
  const stack = [...(children.get(itemId) ?? [])]
  while (stack.length) {
    const id = stack.pop()!
    if (found.has(id)) continue
    found.add(id)
    for (const child of children.get(id) ?? []) stack.push(child)
  }
  return found
}
