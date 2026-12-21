const DEFAULT_HEADER_NAV = [
  { label: 'Shop All', href: '/shop', active: true },
  { label: 'New Drops', href: '/shop?filter=New+Arrivals', active: true },
  { label: 'Gifts', href: '/shop?filter=Gifts', active: true },
]

function rewriteLegacyHref(href) {
  if (typeof href !== 'string') return href
  const trimmed = href.trim()
  if (trimmed === '/#categories' || trimmed === '#categories') return '/shop'
  if (trimmed === '/#trending' || trimmed === '#trending') return '/shop'
  if (trimmed === '/#occasions' || trimmed === '#occasions') return '/shop'
  return trimmed
}

const DEFAULT_FOOTER_COLUMNS = [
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
]

function defaultSiteSettings() {
  return {
    siteName: 'My Rare Store',
    tagline: 'Ordinary Ends Here. A little weird, a lot wonderful. Discover the unexpected.',
    logoUrl: '/logo.jpg',
    faviconUrl: '/favicon.svg',
    announceLeft: 'Not your average store',
    announceRight: 'Curious things live here',
    searchPlaceholder: 'Find something rare',
    showSurpriseCta: true,
    surpriseCtaLabel: '+ Surprise Me',
    headerNav: DEFAULT_HEADER_NAV.map((item) => ({ ...item })),
    footerTagline: 'Ordinary Ends Here. A little weird, a lot wonderful. Discover the unexpected.',
    footerUseLogo: false,
    footerColumns: DEFAULT_FOOTER_COLUMNS.map((column) => ({
      title: column.title,
      links: column.links.map((link) => ({ ...link })),
    })),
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
}

function asString(value, max, fallback = '') {
  if (typeof value !== 'string') return fallback
  return value.slice(0, max)
}

function asBoolean(value, fallback = false) {
  return typeof value === 'boolean' ? value : fallback
}

function normalizeNavItems(items) {
  if (!Array.isArray(items)) return null
  const next = []
  for (const item of items.slice(0, 20)) {
    if (!item || typeof item !== 'object') return null
    const label = asString(item.label, 80).trim()
    const href = asString(item.href, 500).trim()
    if (!label || !href) continue
    next.push({
      label,
      href: rewriteLegacyHref(href),
      active: item.active !== false,
    })
  }
  return next
}

function normalizeFooterColumns(columns) {
  if (!Array.isArray(columns)) return null
  const next = []
  for (const column of columns.slice(0, 6)) {
    if (!column || typeof column !== 'object') return null
    const title = asString(column.title, 80).trim()
    if (!title || !Array.isArray(column.links)) return null
    const links = []
    for (const link of column.links.slice(0, 12)) {
      if (!link || typeof link !== 'object') return null
      const label = asString(link.label, 80).trim()
      const href = asString(link.href, 500).trim()
      if (!label || !href) continue
      links.push({ label, href: rewriteLegacyHref(href) })
    }
    next.push({ title, links })
  }
  return next
}

function normalizeShopFilters(filters) {
  const source = filters && typeof filters === 'object' && !Array.isArray(filters) ? filters : {}
  return {
    categories: source.categories !== false,
    collections: source.collections !== false,
    price: source.price !== false,
    attributes: source.attributes !== false,
    sale: source.sale !== false,
  }
}

function normalizeCheckout(checkout) {
  const defaults = defaultSiteSettings().checkout
  const source = checkout && typeof checkout === 'object' && !Array.isArray(checkout) ? checkout : {}
  return {
    allowGuestCheckout: source.allowGuestCheckout !== false,
    guestLoginText: asString(source.guestLoginText, 200, defaults.guestLoginText),
    loginLinkText: asString(source.loginLinkText, 60, defaults.loginLinkText).trim() || defaults.loginLinkText,
    loggedInText: asString(source.loggedInText, 240, defaults.loggedInText),
    contactTitle: asString(source.contactTitle, 80, defaults.contactTitle).trim() || defaults.contactTitle,
    shippingAddressTitle:
      asString(source.shippingAddressTitle, 80, defaults.shippingAddressTitle).trim() ||
      defaults.shippingAddressTitle,
  }
}

function normalizeSocial(social) {
  if (!social || typeof social !== 'object' || Array.isArray(social)) return null
  return {
    instagram: asString(social.instagram, 500).trim(),
    facebook: asString(social.facebook, 500).trim(),
    pinterest: asString(social.pinterest, 500).trim(),
    youtube: asString(social.youtube, 500).trim(),
    twitter: asString(social.twitter, 500).trim(),
    linkedin: asString(social.linkedin, 500).trim(),
  }
}

function validateSiteSettings(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Site settings are required.'
  }

  const siteName = asString(body.siteName, 120).trim()
  if (!siteName) return 'Site name is required.'

  if (typeof body.tagline !== 'string' || body.tagline.length > 400) {
    return 'Tagline must be 400 characters or fewer.'
  }
  if (typeof body.logoUrl !== 'string' || body.logoUrl.length > 500) {
    return 'Logo URL is invalid.'
  }
  if (typeof body.faviconUrl !== 'string' || body.faviconUrl.length > 500) {
    return 'Favicon URL is invalid.'
  }
  if (typeof body.announceLeft !== 'string' || body.announceLeft.length > 120) {
    return 'Left announcement text is too long.'
  }
  if (typeof body.announceRight !== 'string' || body.announceRight.length > 120) {
    return 'Right announcement text is too long.'
  }
  if (typeof body.searchPlaceholder !== 'string' || body.searchPlaceholder.length > 80) {
    return 'Search placeholder is too long.'
  }
  if (typeof body.showSurpriseCta !== 'boolean') return 'Show surprise CTA must be a boolean.'
  if (typeof body.surpriseCtaLabel !== 'string' || body.surpriseCtaLabel.length > 40) {
    return 'Surprise CTA label is too long.'
  }

  if (!normalizeNavItems(body.headerNav)) {
    return 'Header navigation must be a list of label/href items.'
  }
  if (typeof body.footerTagline !== 'string' || body.footerTagline.length > 400) {
    return 'Footer tagline is too long.'
  }
  if (typeof body.footerUseLogo !== 'boolean') return 'Footer logo toggle must be a boolean.'
  if (!normalizeFooterColumns(body.footerColumns)) {
    return 'Footer columns must include titles and links with hrefs.'
  }
  if (typeof body.copyrightText !== 'string' || body.copyrightText.length > 200) {
    return 'Copyright text is too long.'
  }
  if (typeof body.contactEmail !== 'string' || body.contactEmail.length > 254) {
    return 'Contact email is too long.'
  }
  if (body.contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.contactEmail.trim())) {
    return 'Enter a valid contact email address.'
  }
  if (typeof body.contactPhone !== 'string' || body.contactPhone.length > 40) {
    return 'Contact phone is too long.'
  }
  if (typeof body.contactAddress !== 'string' || body.contactAddress.length > 400) {
    return 'Contact address is too long.'
  }
  for (const key of ['showContactInFooter', 'showSocialInHeader', 'showSocialInFooter']) {
    if (typeof body[key] !== 'boolean') return `${key} must be a boolean.`
  }
  if (!normalizeSocial(body.social)) return 'Social links are invalid.'
  if (
    body.checkout !== undefined &&
    (!body.checkout || typeof body.checkout !== 'object' || Array.isArray(body.checkout))
  ) {
    return 'Checkout settings are invalid.'
  }
  if (
    body.shopFilters !== undefined &&
    (!body.shopFilters || typeof body.shopFilters !== 'object' || Array.isArray(body.shopFilters))
  ) {
    return 'Shop filter settings are invalid.'
  }

  return null
}

function sanitizeSiteSettings(body) {
  const defaults = defaultSiteSettings()
  return {
    siteName: asString(body.siteName, 120, defaults.siteName).trim() || defaults.siteName,
    tagline: asString(body.tagline, 400, defaults.tagline),
    logoUrl: asString(body.logoUrl, 500, defaults.logoUrl).trim() || defaults.logoUrl,
    faviconUrl: asString(body.faviconUrl, 500, defaults.faviconUrl).trim() || defaults.faviconUrl,
    announceLeft: asString(body.announceLeft, 120, defaults.announceLeft),
    announceRight: asString(body.announceRight, 120, defaults.announceRight),
    searchPlaceholder: asString(body.searchPlaceholder, 80, defaults.searchPlaceholder),
    showSurpriseCta: asBoolean(body.showSurpriseCta, defaults.showSurpriseCta),
    surpriseCtaLabel:
      asString(body.surpriseCtaLabel, 40, defaults.surpriseCtaLabel).trim() ||
      defaults.surpriseCtaLabel,
    headerNav: normalizeNavItems(body.headerNav) || defaults.headerNav,
    footerTagline: asString(body.footerTagline, 400, defaults.footerTagline),
    footerUseLogo: asBoolean(body.footerUseLogo, defaults.footerUseLogo),
    footerColumns: normalizeFooterColumns(body.footerColumns) || defaults.footerColumns,
    copyrightText:
      asString(body.copyrightText, 200, defaults.copyrightText).trim() || defaults.copyrightText,
    contactEmail: asString(body.contactEmail, 254).trim(),
    contactPhone: asString(body.contactPhone, 40).trim(),
    contactAddress: asString(body.contactAddress, 400).trim(),
    showContactInFooter: asBoolean(body.showContactInFooter, defaults.showContactInFooter),
    showSocialInHeader: asBoolean(body.showSocialInHeader, defaults.showSocialInHeader),
    showSocialInFooter: asBoolean(body.showSocialInFooter, defaults.showSocialInFooter),
    checkout: normalizeCheckout(body.checkout),
    shopFilters: normalizeShopFilters(body.shopFilters),
    social: normalizeSocial(body.social) || defaults.social,
  }
}

function toSiteSettings(row) {
  const defaults = defaultSiteSettings()
  if (!row?.settings || typeof row.settings !== 'object') return defaults
  return sanitizeSiteSettings({ ...defaults, ...row.settings })
}

module.exports = {
  defaultSiteSettings,
  sanitizeSiteSettings,
  toSiteSettings,
  validateSiteSettings,
}
