const DEFAULT_HERO_SLIDES = [
  {
    id: 'ordinary',
    image: '/images/Produc_banner.webp',
    position: '78% center',
    pill: 'Trending Now',
    title: 'Ordinary ends here.',
    emphasis: 'here.',
    text: "A curated collection of rare, fun and unique finds you won't get everywhere.",
    cta: 'Shop Now →',
    href: '/shop',
    note: 'Exclusive Designs',
    sortOrder: 0,
    active: true,
  },
  {
    id: 'universe',
    image: '/images/Banner.png',
    position: 'right center',
    pill: 'Limited Edition',
    title: 'Fresh from another universe',
    emphasis: 'universe',
    text: 'Astronaut lamps, galaxy projectors and cosmic desk toys that feel out of this world.',
    cta: 'Explore Collection →',
    href: '/shop',
    note: 'Cosmic Finds',
    sortOrder: 1,
    active: true,
  },
  {
    id: 'lucky',
    image: '/images/4.png',
    position: '85% center',
    pill: 'Mystery Drop',
    title: 'Feeling lucky?',
    emphasis: 'lucky?',
    text: "Can't decide? Let the universe pick something unexpected for you.",
    cta: 'Try a Mystery Box →',
    href: '/shop',
    note: 'Surprise Inside',
    sortOrder: 2,
    active: true,
  },
]

const DEFAULT_HOME_CONTENT = {
  hero: {
    pill: 'Trending Now',
    title: 'Ordinary ends here.',
    emphasis: 'here.',
    text: "A curated collection of rare, fun and unique finds you won't get everywhere.",
    cta: 'Shop Now',
    image: '/images/Produc_banner.webp',
  },
  heroSlides: DEFAULT_HERO_SLIDES,
  welcome: {
    title: 'Welcome to My Rare Store!',
    text: 'Discover a world of unique, fun and hard-to-find products, curated just for you.',
  },
  promotion: {
    tag: 'Limited Edition',
    title: 'Fresh from another universe',
    text: 'Quirky. Useful. Impossible to ignore.',
    cta: 'Explore Collection',
  },
  lucky: {
    title: 'Feeling lucky?',
    text: "Can't decide? Let the universe pick something unexpected for you.",
    cta: 'Try a Mystery Box',
  },
  story: {
    title: 'More than just a store.',
    text:
      'My Rare Store brings together unique products, creative finds and everyday curiosities for people who love the uncommon.',
    cta: 'Learn More',
  },
}

function isText(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength
}

function validateHomeContent(content) {
  if (!content || typeof content !== 'object' || Array.isArray(content)) {
    return 'Homepage content must be an object.'
  }

  const sections = [
    ['hero', ['pill', 'title', 'emphasis', 'text', 'cta', 'image'], 500],
    ['welcome', ['title', 'text'], 500],
    ['promotion', ['tag', 'title', 'text', 'cta'], 500],
    ['lucky', ['title', 'text', 'cta'], 500],
    ['story', ['title', 'text', 'cta'], 500],
  ]

  for (const [sectionName, fields, maxLength] of sections) {
    const section = content[sectionName]
    if (!section || typeof section !== 'object' || Array.isArray(section)) {
      return `${sectionName} content is required.`
    }
    for (const field of fields) {
      if (!isText(section[field], maxLength)) {
        return `${sectionName}.${field} is required.`
      }
    }
  }

  if (
    !/^\/[^\s]*$/.test(content.hero.image) &&
    !/^https:\/\/[^\s]+$/i.test(content.hero.image)
  ) {
    return 'hero.image must be a root-relative path or HTTPS URL.'
  }

  if (content.heroSlides !== undefined) {
    const { validateHeroSlides } = require('./cms')
    const slidesError = validateHeroSlides(content.heroSlides)
    if (slidesError) return slidesError
  }

  return null
}

function toHomeContent(row) {
  const content = row?.content ?? DEFAULT_HOME_CONTENT
  const slides =
    Array.isArray(content.heroSlides) && content.heroSlides.length > 0
      ? content.heroSlides
      : DEFAULT_HERO_SLIDES
  return {
    ...DEFAULT_HOME_CONTENT,
    ...content,
    hero: { ...DEFAULT_HOME_CONTENT.hero, ...(content.hero || {}) },
    welcome: { ...DEFAULT_HOME_CONTENT.welcome, ...(content.welcome || {}) },
    promotion: { ...DEFAULT_HOME_CONTENT.promotion, ...(content.promotion || {}) },
    lucky: { ...DEFAULT_HOME_CONTENT.lucky, ...(content.lucky || {}) },
    story: { ...DEFAULT_HOME_CONTENT.story, ...(content.story || {}) },
    heroSlides: slides,
  }
}

module.exports = {
  DEFAULT_HERO_SLIDES,
  DEFAULT_HOME_CONTENT,
  toHomeContent,
  validateHomeContent,
}
