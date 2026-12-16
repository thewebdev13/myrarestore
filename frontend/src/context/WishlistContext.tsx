import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import type { Product } from '../data/home'
import { useCart } from './CartContext'
import { useProductCatalog } from './ProductCatalogContext'

export type WishlistItem = {
  name: string
  slug: string
  price: number
  mrp: number
  image: string
}

type WishlistContextValue = {
  wishlistItems: WishlistItem[]
  wishlistCount: number
  wishlistOpen: boolean
  isWishlisted: (name: string) => boolean
  openWishlist: () => void
  closeWishlist: () => void
  toggleWishlist: (name: string) => void
  removeFromWishlist: (name: string) => void
  moveToCart: (name: string) => void
}

const WishlistContext = createContext<WishlistContextValue | null>(null)
const WISHLIST_STORAGE_KEY = 'myrarestore_wishlist'

function toWishlistItem(product: Product): WishlistItem {
  return {
    name: product.name,
    slug: product.slug,
    price: product.price,
    mrp: product.mrp,
    image: product.image,
  }
}

function isWishlistItem(value: unknown): value is WishlistItem {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return (
    typeof item.name === 'string' &&
    item.name.length > 0 &&
    typeof item.slug === 'string' &&
    item.slug.length > 0 &&
    typeof item.price === 'number' &&
    Number.isFinite(item.price) &&
    typeof item.mrp === 'number' &&
    Number.isFinite(item.mrp) &&
    typeof item.image === 'string'
  )
}

function readStoredWishlist(): WishlistItem[] {
  try {
    const raw = window.localStorage.getItem(WISHLIST_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []

    const items: WishlistItem[] = []
    const seen = new Set<string>()
    for (const entry of parsed) {
      if (!isWishlistItem(entry)) continue
      const key = entry.slug || entry.name
      if (seen.has(key)) continue
      seen.add(key)
      items.push(entry)
    }
    return items
  } catch {
    return []
  }
}

function writeStoredWishlist(items: WishlistItem[]) {
  try {
    window.localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(items))
  } catch {
    // Ignore quota / private-mode failures; in-memory wishlist still works.
  }
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { addToCart, showToast, closeCart } = useCart()
  const { products } = useProductCatalog()
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>(() =>
    typeof window === 'undefined' ? [] : readStoredWishlist(),
  )
  const [wishlistOpen, setWishlistOpen] = useState(false)
  const [hasHydrated, setHasHydrated] = useState(false)

  useEffect(() => {
    setWishlistItems(readStoredWishlist())
    setHasHydrated(true)
  }, [])

  useEffect(() => {
    if (!hasHydrated) return
    writeStoredWishlist(wishlistItems)
  }, [hasHydrated, wishlistItems])

  // Refresh saved rows with latest catalog price/image when products load.
  useEffect(() => {
    if (!products.length) return
    setWishlistItems((items) => {
      let changed = false
      const next = items.map((item) => {
        const product = products.find(
          (entry) => entry.slug === item.slug || entry.name === item.name,
        )
        if (!product) return item
        const refreshed = toWishlistItem(product)
        if (
          refreshed.name === item.name &&
          refreshed.slug === item.slug &&
          refreshed.price === item.price &&
          refreshed.mrp === item.mrp &&
          refreshed.image === item.image
        ) {
          return item
        }
        changed = true
        return refreshed
      })
      return changed ? next : items
    })
  }, [products])

  const openWishlist = useCallback(() => {
    closeCart()
    setWishlistOpen(true)
  }, [closeCart])
  const closeWishlist = useCallback(() => setWishlistOpen(false), [])

  const isWishlisted = useCallback(
    (name: string) => wishlistItems.some((item) => item.name === name),
    [wishlistItems],
  )

  const toggleWishlist = useCallback(
    (name: string) => {
      const product = products.find((item) => item.name === name)
      if (!product) return

      setWishlistItems((items) => {
        const exists = items.some((item) => item.name === name)
        if (exists) {
          showToast(`Removed from wishlist: ${name}`)
          return items.filter((item) => item.name !== name)
        }
        showToast(`Saved to wishlist: ${name}`)
        return [...items, toWishlistItem(product)]
      })
    },
    [products, showToast],
  )

  const removeFromWishlist = useCallback((name: string) => {
    setWishlistItems((items) => items.filter((item) => item.name !== name))
  }, [])

  const moveToCart = useCallback(
    (name: string) => {
      const item = wishlistItems.find((wishlistItem) => wishlistItem.name === name)
      if (!item) return
      addToCart(name, 1, item.slug)
      setWishlistItems((items) => items.filter((entry) => entry.name !== name))
      setWishlistOpen(false)
    },
    [addToCart, wishlistItems],
  )

  const value = useMemo<WishlistContextValue>(
    () => ({
      wishlistItems,
      wishlistCount: wishlistItems.length,
      wishlistOpen,
      isWishlisted,
      openWishlist,
      closeWishlist,
      toggleWishlist,
      removeFromWishlist,
      moveToCart,
    }),
    [
      wishlistItems,
      wishlistOpen,
      isWishlisted,
      openWishlist,
      closeWishlist,
      toggleWishlist,
      removeFromWishlist,
      moveToCart,
    ],
  )

  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
}

export function useWishlist() {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error('useWishlist must be used within WishlistProvider')
  return ctx
}
