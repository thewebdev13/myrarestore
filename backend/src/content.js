const DEFAULT_HOME_CONTENT = {
  hero: {
    pill: 'Trending Now',
    title: 'Ordinary ends here.',
    emphasis: 'here.',
    text: "A curated collection of rare, fun and unique finds you won't get everywhere.",
    cta: 'Shop Now',
    image: '/images/Produc_banner.webp',
  },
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

  return null
}

function toHomeContent(row) {
  return row?.content ?? DEFAULT_HOME_CONTENT
}

module.exports = { DEFAULT_HOME_CONTENT, toHomeContent, validateHomeContent }
