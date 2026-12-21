import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiFetch } from '../api'

export type SiteNavLink = {
  label: string
  href: string
  active?: boolean
}

export type SiteFooterColumn = {
  title: string
  links: { label: string; href: string }[]
}

export type SiteSocialLinks = {
  instagram: string
  facebook: string
  pinterest: string
  youtube: string
  twitter: string
  linkedin: string
}

export type CheckoutSettings = {
  allowGuestCheckout: boolean
  guestLoginText: string
  loginLinkText: string
  loggedInText: string
  contactTitle: string
  shippingAddressTitle: string
}

export type ShopFilterSettings = {
  categories: boolean
  collections: boolean
  price: boolean
  attributes: boolean
  sale: boolean
}

export type SiteSettings = {
  siteName: string
  tagline: string
  logoUrl: string
  faviconUrl: string
  announceLeft: string
  announceRight: string
  searchPlaceholder: string
  showSurpriseCta: boolean
  surpriseCtaLabel: string
  headerNav: SiteNavLink[]
  footerTagline: string
  footerUseLogo: boolean
  footerColumns: SiteFooterColumn[]
  copyrightText: string
  contactEmail: string
  contactPhone: string
  contactAddress: string
  showContactInFooter: boolean
  showSocialInHeader: boolean
  showSocialInFooter: boolean
  checkout: CheckoutSettings
  shopFilters: ShopFilterSettings
  social: SiteSocialLinks
}

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  siteName: 'My Rare Store',
  tagline: 'Ordinary Ends Here. A little weird, a lot wonderful. Discover the unexpected.',
  logoUrl: '/logo.jpg',
  faviconUrl: '/favicon.svg',
  announceLeft: 'Not your average store',
  announceRight: 'Curious things live here',
  searchPlaceholder: 'Find something rare',
  showSurpriseCta: true,
  surpriseCtaLabel: '+ Surprise Me',
  headerNav: [
    { label: 'Shop All', href: '/shop', active: true },
    { label: 'New Drops', href: '/shop?filter=New+Arrivals', active: true },
    { label: 'Gifts', href: '/shop?filter=Gifts', active: true },
  ],
  footerTagline: 'Ordinary Ends Here. A little weird, a lot wonderful. Discover the unexpected.',
  footerUseLogo: false,
  footerColumns: [
    {
      title: 'Explore',
      links: [
        { label: 'The Rare Universe', href: '/page/the-rare-universe' },
        { label: 'Shop All', href: '/shop' },
        { label: 'Fresh Discoveries', href: '/shop?filter=New+Arrivals' },
        { label: 'The Gift Galaxy', href: '/shop?filter=Gifts' },
      ],
    },
    {
      title: 'Support',
      links: [
        { label: 'Shipping & Delivery', href: '/page/shipping-delivery' },
        { label: 'Returns & Refunds', href: '/page/returns-refunds' },
        { label: 'Track an Order', href: '/page/track-order' },
        { label: 'Contact & FAQs', href: '/page/contact-faqs' },
      ],
    },
    {
      title: 'The Important Bits',
      links: [
        { label: 'Our Story', href: '/page/our-story' },
        { label: 'Privacy Policy', href: '/page/privacy-policy' },
        { label: 'Terms & Conditions', href: '/page/terms-conditions' },
        { label: 'My Account', href: '/account' },
      ],
    },
  ],
  copyrightText: '© 2026 My Rare Store. Made for curious minds.',
  contactEmail: '',
  contactPhone: '',
  contactAddress: '',
  showContactInFooter: true,
  showSocialInHeader: false,
  showSocialInFooter: true,
  checkout: {
    allowGuestCheckout: true,
    guestLoginText: 'Returning customer?',
    loginLinkText: 'Log in',
    loggedInText: 'You are signed in. Your saved details are filled in below.',
    contactTitle: 'Contact',
    shippingAddressTitle: 'Shipping address',
  },
  shopFilters: {
    categories: true,
    collections: true,
    price: true,
    attributes: true,
    sale: true,
  },
  social: {
    instagram: 'https://instagram.com',
    facebook: 'https://facebook.com',
    pinterest: 'https://pinterest.com',
    youtube: 'https://youtube.com',
    twitter: '',
    linkedin: '',
  },
}

type SiteSettingsContextValue = {
  settings: SiteSettings
  loading: boolean
  error: string | null
  refreshSettings: () => Promise<void>
}

const SiteSettingsContext = createContext<SiteSettingsContextValue | null>(null)

function upsertFavicon(href: string) {
  if (!href) return
  const selectors = ['link[rel="icon"]', 'link[rel="shortcut icon"]']
  for (const selector of selectors) {
    let el = document.head.querySelector(selector) as HTMLLinkElement | null
    if (!el) {
      el = document.createElement('link')
      el.rel = selector.includes('shortcut') ? 'shortcut icon' : 'icon'
      document.head.appendChild(el)
    }
    el.href = href
  }
}

export function SiteSettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(DEFAULT_SITE_SETTINGS)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refreshSettings = async () => {
    try {
      const response = await apiFetch('/site-settings')
      if (!response.ok) throw new Error(`Site settings request failed (${response.status}).`)
      const next = (await response.json()) as SiteSettings
      setSettings({
        ...DEFAULT_SITE_SETTINGS,
        ...next,
        checkout: { ...DEFAULT_SITE_SETTINGS.checkout, ...next.checkout },
        shopFilters: { ...DEFAULT_SITE_SETTINGS.shopFilters, ...next.shopFilters },
        social: { ...DEFAULT_SITE_SETTINGS.social, ...next.social },
      })
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load site settings.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshSettings()
  }, [])

  useEffect(() => {
    upsertFavicon(settings.faviconUrl || DEFAULT_SITE_SETTINGS.faviconUrl)
  }, [settings.faviconUrl])

  const value = useMemo(
    () => ({ settings, loading, error, refreshSettings }),
    [settings, loading, error],
  )

  return <SiteSettingsContext.Provider value={value}>{children}</SiteSettingsContext.Provider>
}

export function useSiteSettings() {
  const context = useContext(SiteSettingsContext)
  if (!context) throw new Error('useSiteSettings must be used within SiteSettingsProvider')
  return context
}
