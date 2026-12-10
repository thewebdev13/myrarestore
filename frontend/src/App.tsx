import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import CartDrawer from './components/CartDrawer'
import ScrollToTop from './components/ScrollToTop'
import WishlistDrawer from './components/WishlistDrawer'
import { CartProvider } from './context/CartContext'
import { ProductCatalogProvider, useProductCatalog } from './context/ProductCatalogContext'
import { WishlistProvider } from './context/WishlistContext'
import AdminAuthPage from './pages/AdminAuthPage'
import CartPage from './pages/CartPage'
import CheckoutPage from './pages/CheckoutPage'
import HomePage from './pages/HomePage'
import ProductPage from './pages/ProductPage'
import ShopPage from './pages/ShopPage'

function CatalogNotice() {
  const { error } = useProductCatalog()
  if (!error) return null
  return (
    <div className="catalog-notice" role="status">
      Showing the saved catalog because the product API is unavailable: {error}
    </div>
  )
}

function App() {
  return (
    <ProductCatalogProvider>
      <CartProvider>
        <WishlistProvider>
          <BrowserRouter>
            <ScrollToTop />
            <CatalogNotice />
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/shop" element={<ShopPage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/product/:slug" element={<ProductPage />} />
              <Route path="/admin" element={<AdminAuthPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
            <CartDrawer />
            <WishlistDrawer />
          </BrowserRouter>
        </WishlistProvider>
      </CartProvider>
    </ProductCatalogProvider>
  )
}

export default App
