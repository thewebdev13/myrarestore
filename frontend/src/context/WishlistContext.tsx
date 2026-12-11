import {
  createContext,
  useCallback,
  useContext,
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

function toWishlistItem(product: Product): WishlistItem {
  return {
    name: product.name,
    slug: product.slug,
    price: product.price,
    mrp: product.mrp,
    image: product.image,
  }
}

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { addToCart, showToast, closeCart } = useCart()
  const { products } = useProductCatalog()
  const [wishlistItems, setWishlistItems] = useState<WishlistItem[]>([])
  const [wishlistOpen, setWishlistOpen] = useState(false)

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
      setWishlistItems((items) => items.filter((item) => item.name !== name))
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
