import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useProductCatalog } from './ProductCatalogContext'

export type CartItem = {
  slug?: string
  name: string
  qty: number
  price: number
  image: string
}

type CartContextValue = {
  cartCount: number
  cartItems: CartItem[]
  cartTotal: number
  cartOpen: boolean
  toast: string | null
  openCart: () => void
  closeCart: () => void
  showToast: (message: string) => void
  addToCart: (name: string, qty?: number, slug?: string) => void
  updateQty: (name: string, qty: number) => void
  removeFromCart: (name: string) => void
  clearCart: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

const FALLBACKS: Record<string, { price: number; image: string }> = {
  'Mystery Box': { price: 999, image: '/images/Mystery_banner.png' },
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { products } = useProductCatalog()
  const [cartItems, setCartItems] = useState<CartItem[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  const showToast = useCallback((message: string) => {
    setToast(message)
    window.setTimeout(() => setToast(null), 2200)
  }, [])

  const openCart = useCallback(() => setCartOpen(true), [])
  const closeCart = useCallback(() => setCartOpen(false), [])

  const addToCart = useCallback(
    (name: string, qty = 1, slug?: string) => {
      const product = products.find((item) => item.name === name)
      const meta = product
        ? { price: product.price, image: product.image }
        : FALLBACKS[name] ?? { price: 0, image: '/images/download.webp' }
      setCartItems((items) => {
        const existing = items.find((item) => item.name === name)
        if (existing) {
          return items.map((item) =>
            item.name === name ? { ...item, qty: item.qty + qty } : item,
          )
        }
        return [...items, { slug, name, qty, price: meta.price, image: meta.image }]
      })
      showToast(qty > 1 ? `Added ${qty} × ${name}` : `Added to cart: ${name}`)
      setCartOpen(true)
    },
    [products, showToast],
  )

  const updateQty = useCallback((name: string, qty: number) => {
    setCartItems((items) => {
      if (qty <= 0) return items.filter((item) => item.name !== name)
      return items.map((item) => (item.name === name ? { ...item, qty } : item))
    })
  }, [])

  const removeFromCart = useCallback((name: string) => {
    setCartItems((items) => items.filter((item) => item.name !== name))
  }, [])

  const clearCart = useCallback(() => {
    setCartItems([])
    setCartOpen(false)
  }, [])

  const value = useMemo<CartContextValue>(() => {
    const cartCount = cartItems.reduce((sum, item) => sum + item.qty, 0)
    const cartTotal = cartItems.reduce((sum, item) => sum + item.price * item.qty, 0)
    return {
      cartCount,
      cartItems,
      cartTotal,
      cartOpen,
      toast,
      openCart,
      closeCart,
      showToast,
      addToCart,
      updateQty,
      removeFromCart,
      clearCart,
    }
  }, [
    cartItems,
    cartOpen,
    toast,
    openCart,
    closeCart,
    showToast,
    addToCart,
    updateQty,
    removeFromCart,
    clearCart,
  ])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
