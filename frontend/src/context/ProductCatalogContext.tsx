import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { apiFetch } from '../api'
import { products as fallbackProducts, type Product } from '../data/home'

type CatalogContextValue = {
  products: Product[]
  error: string | null
  refreshProducts: () => Promise<void>
  setProducts: Dispatch<SetStateAction<Product[]>>
}

const ProductCatalogContext = createContext<CatalogContextValue | null>(null)

export function ProductCatalogProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState(fallbackProducts)
  const [error, setError] = useState<string | null>(null)

  const refreshProducts = useCallback(async () => {
    try {
      const response = await apiFetch('/products')
      if (!response.ok) throw new Error(`Catalog request failed (${response.status}).`)
      const catalog = (await response.json()) as Product[]
      setProducts(catalog)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load the product catalog.')
    }
  }, [])

  useEffect(() => {
    void refreshProducts()
  }, [refreshProducts])

  const value = useMemo(
    () => ({ products, error, refreshProducts, setProducts }),
    [products, error, refreshProducts],
  )

  return <ProductCatalogContext.Provider value={value}>{children}</ProductCatalogContext.Provider>
}

export function useProductCatalog() {
  const context = useContext(ProductCatalogContext)
  if (!context) throw new Error('useProductCatalog must be used within ProductCatalogProvider')
  return context
}
