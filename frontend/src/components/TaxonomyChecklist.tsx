import { flattenTaxonomyTree, type TaxonomyNode } from '../lib/taxonomyTree'

type Item = TaxonomyNode & {
  slug: string
  label?: string
}

type Props = {
  items: Item[]
  /** Values currently selected (slugs and/or names). */
  selected: string[]
  getLabel?: (item: Item) => string
  onToggle: (item: Item, checked: boolean) => void
  emptyLabel?: string
}

export default function TaxonomyChecklist({
  items,
  selected,
  getLabel = (item) => item.label || item.name,
  onToggle,
  emptyLabel = 'Nothing available yet.',
}: Props) {
  if (items.length === 0) {
    return <p className="editor-help">{emptyLabel}</p>
  }

  const selectedSet = new Set(selected.map((value) => value.trim()).filter(Boolean))
  const flat = flattenTaxonomyTree(items)

  return (
    <div className="wp-checklist" role="group">
      {flat.map((item) => {
        const checked =
          selectedSet.has(item.slug) ||
          selectedSet.has(item.name) ||
          (item.label ? selectedSet.has(item.label) : false)
        return (
          <label
            key={item.id}
            className={`wp-checklist-item${checked ? ' is-checked' : ''}`}
            style={{ paddingLeft: 8 + item.depth * 16 }}
          >
            <input
              type="checkbox"
              checked={checked}
              onChange={(event) => onToggle(item, event.target.checked)}
            />
            <span>{getLabel(item)}</span>
          </label>
        )
      })}
    </div>
  )
}
