import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import CartDrawer from './components/CartDrawer'
import ScrollToTop from './components/ScrollToTop'
import WishlistDrawer from './components/WishlistDrawer'
import { CartProvider } from './context/CartContext'
import { AccountProvider } from './context/AccountContext'
import { HomeContentProvider } from './context/HomeContentContext'
import { ProductCatalogProvider, useProductCatalog } from './context/ProductCatalogContext'
import { SiteSettingsProvider } from './context/SiteSettingsContext'
import { WishlistProvider } from './context/WishlistContext'
import AdminAuthPage from './pages/AdminAuthPage'
import AccountAuthPage from './pages/AccountAuthPage'
import AccountPage from './pages/AccountPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import CartPage from './pages/CartPage'
import WishlistPage from './pages/WishlistPage'
import CheckoutPage from './pages/CheckoutPage'
import HomePage from './pages/HomePage'
import ProductPage from './pages/ProductPage'
import ShopPage from './pages/ShopPage'
import StaticContentPage from './pages/StaticContentPage'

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
      <SiteSettingsProvider>
        <HomeContentProvider>
          <AccountProvider>
            <CartProvider>
              <WishlistProvider>
                <BrowserRouter>
                  <ScrollToTop />
                  <CatalogNotice />
                  <Routes>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/shop" element={<ShopPage />} />
                    <Route path="/category/:categorySlug" element={<ShopPage />} />
                    <Route path="/cart" element={<CartPage />} />
                    <Route path="/wishlist" element={<WishlistPage />} />
                    <Route path="/checkout" element={<CheckoutPage />} />
                    <Route path="/product/:slug" element={<ProductPage />} />
                    <Route path="/login" element={<AccountAuthPage />} />
                    <Route path="/register" element={<AccountAuthPage />} />
                    <Route path="/reset-password" element={<ResetPasswordPage />} />
                    <Route path="/account" element={<AccountPage />} />
                    <Route path="/page/:slug" element={<StaticContentPage />} />
                    <Route path="/admin" element={<AdminAuthPage />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                  <CartDrawer />
                  <WishlistDrawer />
                </BrowserRouter>
              </WishlistProvider>
            </CartProvider>
          </AccountProvider>
        </HomeContentProvider>
      </SiteSettingsProvider>
    </ProductCatalogProvider>
  )
}

export default App
