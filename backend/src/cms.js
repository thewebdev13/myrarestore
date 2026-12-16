const { DEFAULT_WELCOME_HTML, DEFAULT_WELCOME_SUBJECT, DEFAULT_WELCOME_TEXT } = require('./email-settings')

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const IMAGE_PATTERN = /^(\/[^\s]*|https:\/\/[^\s]+)$/i

function isText(value, maxLength) {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= maxLength
}

function isOptionalText(value, maxLength) {
  return typeof value === 'string' && value.length <= maxLength
}

const DEFAULT_EMAIL_TEMPLATES = [
  {
    key: 'welcome',
    name: 'Welcome email',
    eventLabel: 'Customer registration',
    subject: DEFAULT_WELCOME_SUBJECT,
    bodyText: DEFAULT_WELCOME_TEXT,
    bodyHtml: DEFAULT_WELCOME_HTML,
    placeholders: ['{{firstName}}', '{{email}}', '{{storeUrl}}'],
  },
  {
    key: 'order_confirmation',
    name: 'Order confirmation',
    eventLabel: 'Order placed',
    subject: 'Order confirmed — {{orderId}}',
    bodyText: [
      'Hi {{firstName}},',
      '',
      'Thanks for your order {{orderId}}.',
      'Total: {{orderTotal}}',
      '',
      'We will email you when it ships.',
      '',
      'My Rare Store',
      '{{storeUrl}}',
    ].join('\n'),
    bodyHtml: `<div style="font-family:Georgia,serif;line-height:1.5;color:#171717">
  <p>Hi {{firstName}},</p>
  <p>Thanks for your order <strong>{{orderId}}</strong>.</p>
  <p>Total: <strong>{{orderTotal}}</strong></p>
  <p>We will email you when it ships.</p>
  <p><a href="{{storeUrl}}" style="color:#e11d24">Visit the store</a></p>
</div>`,
    placeholders: ['{{firstName}}', '{{email}}', '{{orderId}}', '{{orderTotal}}', '{{storeUrl}}'],
  },
  {
    key: 'order_processing',
    name: 'Order processing',
    eventLabel: 'Order processing',
    subject: 'We are preparing your order {{orderId}}',
    bodyText: [
      'Hi {{firstName}},',
      '',
      'Your order {{orderId}} is being prepared.',
      '',
      'My Rare Store',
    ].join('\n'),
    bodyHtml: `<div style="font-family:Georgia,serif;line-height:1.5;color:#171717">
  <p>Hi {{firstName}},</p>
  <p>Your order <strong>{{orderId}}</strong> is being prepared.</p>
</div>`,
    placeholders: ['{{firstName}}', '{{email}}', '{{orderId}}', '{{storeUrl}}'],
  },
  {
    key: 'order_shipped',
    name: 'Order shipped',
    eventLabel: 'Order shipped',
    subject: 'Your order {{orderId}} is on the way',
    bodyText: [
      'Hi {{firstName}},',
      '',
      'Great news — order {{orderId}} has shipped.',
      'Tracking: {{trackingNumber}}',
      '',
      'My Rare Store',
    ].join('\n'),
    bodyHtml: `<div style="font-family:Georgia,serif;line-height:1.5;color:#171717">
  <p>Hi {{firstName}},</p>
  <p>Order <strong>{{orderId}}</strong> has shipped.</p>
  <p>Tracking: <strong>{{trackingNumber}}</strong></p>
</div>`,
    placeholders: [
      '{{firstName}}',
      '{{email}}',
      '{{orderId}}',
      '{{trackingNumber}}',
      '{{storeUrl}}',
    ],
  },
  {
    key: 'order_cancelled',
    name: 'Order cancelled',
    eventLabel: 'Order cancelled',
    subject: 'Order {{orderId}} was cancelled',
    bodyText: [
      'Hi {{firstName}},',
      '',
      'Your order {{orderId}} has been cancelled.',
      'If you did not request this, reply to this email.',
      '',
      'My Rare Store',
    ].join('\n'),
    bodyHtml: `<div style="font-family:Georgia,serif;line-height:1.5;color:#171717">
  <p>Hi {{firstName}},</p>
  <p>Your order <strong>{{orderId}}</strong> has been cancelled.</p>
</div>`,
    placeholders: ['{{firstName}}', '{{email}}', '{{orderId}}', '{{storeUrl}}'],
  },
  {
    key: 'password_reset',
    name: 'Password reset',
    eventLabel: 'Password reset request',
    subject: 'Reset your My Rare Store password',
    bodyText: [
      'Hi {{firstName}},',
      '',
      'Use this link to reset your password:',
      '{{resetUrl}}',
      '',
      'If you did not request this, you can ignore this email.',
    ].join('\n'),
    bodyHtml: `<div style="font-family:Georgia,serif;line-height:1.5;color:#171717">
  <p>Hi {{firstName}},</p>
  <p><a href="{{resetUrl}}" style="color:#e11d24">Reset your password</a></p>
  <p>If you did not request this, you can ignore this email.</p>
</div>`,
    placeholders: ['{{firstName}}', '{{email}}', '{{resetUrl}}', '{{storeUrl}}'],
  },
  {
    key: 'general_notification',
    name: 'General notification',
    eventLabel: 'Custom notification',
    subject: '{{subjectLine}}',
    bodyText: 'Hi {{firstName}},\n\n{{message}}\n\nMy Rare Store\n{{storeUrl}}',
    bodyHtml: `<div style="font-family:Georgia,serif;line-height:1.5;color:#171717">
  <p>Hi {{firstName}},</p>
  <p>{{message}}</p>
  <p><a href="{{storeUrl}}" style="color:#e11d24">My Rare Store</a></p>
</div>`,
    placeholders: ['{{firstName}}', '{{email}}', '{{subjectLine}}', '{{message}}', '{{storeUrl}}'],
  },
]

const DEFAULT_CMS_PAGES = [
  {
    slug: 'shipping-delivery',
    title: 'Shipping & Delivery',
    eyebrow: 'Support',
    summary: 'How orders leave our shelf and reach your door.',
    contentHtml:
      '<h2>Dispatch window</h2><p>Most orders are packed within 1–2 business days after payment confirmation.</p><h2>Delivery timelines</h2><p>Metro cities usually receive parcels in 3–5 business days.</p>',
    sections: [
      {
        heading: 'Dispatch window',
        body: [
          'Most orders are packed within 1–2 business days after payment confirmation.',
          'You will receive a tracking update once the shipment is handed to the courier.',
        ],
      },
      {
        heading: 'Delivery timelines',
        body: [
          'Metro cities usually receive parcels in 3–5 business days.',
          'Other pin codes may take 5–8 business days depending on courier coverage.',
        ],
      },
    ],
  },
  {
    slug: 'returns-refunds',
    title: 'Returns & Refunds',
    eyebrow: 'Support',
    summary: 'Return and refund guidelines for My Rare Store orders.',
    contentHtml:
      '<h2>Easy returns</h2><p>Unused items in original packaging can be returned within 7 days of delivery.</p>',
    sections: [
      {
        heading: 'Easy returns',
        body: [
          'Unused items in original packaging can be returned within 7 days of delivery.',
          'Write to support with your order ID and a short reason to start a return.',
        ],
      },
    ],
  },
  {
    slug: 'contact-faqs',
    title: 'Contact & FAQs',
    eyebrow: 'Support',
    summary: 'Answers to common questions and how to reach us.',
    contentHtml: '<h2>Contact</h2><p>Email support@myrarestore.com for help with orders.</p>',
    sections: [
      {
        heading: 'Contact',
        body: ['Email support@myrarestore.com for help with orders and product questions.'],
      },
    ],
  },
  {
    slug: 'our-story',
    title: 'Our Story',
    eyebrow: 'About',
    summary: 'More than just a store — our brand story.',
    contentHtml:
      '<p>My Rare Store brings together unique products, creative finds and everyday curiosities.</p>',
    sections: [
      {
        heading: 'Stay weird. Stay rare.',
        body: [
          'My Rare Store brings together unique products, creative finds and everyday curiosities for people who love the uncommon.',
        ],
      },
    ],
  },
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    eyebrow: 'Legal',
    summary: 'How we collect and use customer information.',
    contentHtml: '<h2>What we collect</h2><p>Account details such as name, email, phone, and order history.</p>',
    sections: [
      {
        heading: 'What we collect',
        body: ['Account details such as name, email, phone, and order history.'],
      },
    ],
  },
  {
    slug: 'terms-conditions',
    title: 'Terms & Conditions',
    eyebrow: 'Legal',
    summary: 'Terms for using My Rare Store.',
    contentHtml:
      '<h2>Using the store</h2><p>By placing an order you agree that product availability and pricing may change.</p>',
    sections: [
      {
        heading: 'Using the store',
        body: ['By placing an order you agree that product availability and pricing may change.'],
      },
    ],
  },
  {
    slug: 'track-order',
    title: 'Track Order',
    eyebrow: 'Support',
    summary: 'Track your My Rare Store shipment.',
    contentHtml: '<p>Enter your order ID from your confirmation email to track delivery status.</p>',
    sections: [
      {
        heading: 'Track your parcel',
        body: ['Enter your order ID from your confirmation email to track delivery status.'],
      },
    ],
  },
  {
    slug: 'the-rare-universe',
    title: 'The Rare Universe',
    eyebrow: 'Explore',
    summary: 'Curated collections and brand discoveries.',
    contentHtml: '<p>Browse Shop All for the live catalog of rare finds.</p>',
    sections: [
      {
        heading: 'Explore the unexpected',
        body: ['Drinkware, gadgets, décor and collectibles — gathered for curious minds.'],
      },
    ],
  },
]

function toEmailTemplate(row) {
  return {
    id: Number(row.id),
    key: row.key,
    name: row.name,
    eventLabel: row.event_label,
    subject: row.subject,
    bodyText: row.body_text,
    bodyHtml: row.body_html,
    placeholders: row.placeholders || [],
    enabled: Boolean(row.enabled),
    updatedAt: row.updated_at,
  }
}

function validateEmailTemplate(body, { partial = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Template details are required.'
  }
  if (!partial || body.name !== undefined) {
    if (!isText(body.name, 120)) return 'Template name is required.'
  }
  if (!partial || body.eventLabel !== undefined) {
    if (!isText(body.eventLabel, 120)) return 'Event label is required.'
  }
  if (!partial || body.subject !== undefined) {
    if (!isText(body.subject, 200)) return 'Subject is required.'
  }
  if (!partial || body.bodyText !== undefined) {
    if (!isOptionalText(body.bodyText, 20000) || !String(body.bodyText).trim()) {
      return 'Plain text body is required.'
    }
  }
  if (!partial || body.bodyHtml !== undefined) {
    if (!isOptionalText(body.bodyHtml, 50000) || !String(body.bodyHtml).trim()) {
      return 'HTML body is required.'
    }
  }
  if (body.enabled !== undefined && typeof body.enabled !== 'boolean') {
    return 'Enabled must be a boolean.'
  }
  if (body.placeholders !== undefined) {
    if (
      !Array.isArray(body.placeholders) ||
      body.placeholders.length > 30 ||
      !body.placeholders.every((item) => typeof item === 'string' && item.length <= 80)
    ) {
      return 'Placeholders must be a short list of strings.'
    }
  }
  if (!partial && body.key !== undefined) {
    if (!isText(body.key, 80) || !/^[a-z0-9_]+$/.test(body.key)) {
      return 'Template key must use lowercase letters, numbers, and underscores.'
    }
  }
  return null
}

function normalizeParentId(value) {
  if (value === null || value === undefined || value === '' || value === 0) return null
  const id = Number(value)
  if (!Number.isInteger(id) || id < 1) return undefined
  return id
}

function toCategory(row) {
  const item = {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    label: row.label || row.name,
    description: row.description || '',
    image: row.image || '',
    parentId: row.parent_id == null ? null : Number(row.parent_id),
    sortOrder: Number(row.sort_order) || 0,
    active: Boolean(row.active),
  }
  if (row.product_count !== undefined && row.product_count !== null) {
    item.productCount = Number(row.product_count) || 0
  }
  return item
}

function validateCategory(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Category is required.'
  if (!isText(body.slug, 100) || !SLUG_PATTERN.test(body.slug)) {
    return 'Category slug must be lowercase letters, numbers, and hyphens.'
  }
  if (!isText(body.name, 120)) return 'Category name is required.'
  if (!isOptionalText(body.label || '', 150)) return 'Category label is too long.'
  if (!isOptionalText(body.description || '', 5000)) return 'Description is too long.'
  if (body.image && (!isText(body.image, 500) || !IMAGE_PATTERN.test(body.image))) {
    return 'Category image must be a path or HTTPS URL.'
  }
  if (body.parentId !== undefined && body.parentId !== null && normalizeParentId(body.parentId) === undefined) {
    return 'Parent category is invalid.'
  }
  if (
    body.sortOrder !== undefined &&
    (!Number.isInteger(body.sortOrder) || body.sortOrder < 0 || body.sortOrder > 10000)
  ) {
    return 'Sort order must be a non-negative integer.'
  }
  if (body.active !== undefined && typeof body.active !== 'boolean') {
    return 'Active must be a boolean.'
  }
  return null
}

function toTag(row) {
  const item = {
    id: Number(row.id),
    slug: row.slug,
    name: row.name,
    parentId: row.parent_id == null ? null : Number(row.parent_id),
    sortOrder: Number(row.sort_order) || 0,
    active: Boolean(row.active),
  }
  if (row.product_count !== undefined && row.product_count !== null) {
    item.productCount = Number(row.product_count) || 0
  }
  return item
}

function validateTag(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Tag is required.'
  if (!isText(body.slug, 100) || !SLUG_PATTERN.test(body.slug)) {
    return 'Tag slug must be lowercase letters, numbers, and hyphens.'
  }
  if (!isText(body.name, 120)) return 'Tag name is required.'
  if (body.parentId !== undefined && body.parentId !== null && normalizeParentId(body.parentId) === undefined) {
    return 'Parent tag is invalid.'
  }
  if (
    body.sortOrder !== undefined &&
    (!Number.isInteger(body.sortOrder) || body.sortOrder < 0 || body.sortOrder > 10000)
  ) {
    return 'Sort order must be a non-negative integer.'
  }
  if (body.active !== undefined && typeof body.active !== 'boolean') {
    return 'Active must be a boolean.'
  }
  return null
}

function toCmsPage(row) {
  return {
    id: Number(row.id),
    slug: row.slug,
    title: row.title,
    eyebrow: row.eyebrow || '',
    summary: row.summary || '',
    contentHtml: row.content_html || '',
    sections: Array.isArray(row.sections) ? row.sections : [],
    image: row.image || '',
    published: Boolean(row.published),
    seoTitle: row.seo_title || '',
    seoDescription: row.seo_description || '',
    seoKeywords: row.seo_keywords || '',
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  }
}

function validateCmsPage(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Page details are required.'
  if (!isText(body.slug, 120) || !SLUG_PATTERN.test(body.slug)) {
    return 'Page slug must be lowercase letters, numbers, and hyphens.'
  }
  if (!isText(body.title, 200)) return 'Page title is required.'
  if (!isOptionalText(body.eyebrow || '', 80)) return 'Eyebrow is too long.'
  if (!isOptionalText(body.summary || '', 500)) return 'Summary is too long.'
  if (!isOptionalText(body.contentHtml || '', 100000)) return 'Content HTML is too long.'
  if (body.image && (!isText(body.image, 500) || !IMAGE_PATTERN.test(body.image))) {
    return 'Page image must be a path or HTTPS URL.'
  }
  if (body.published !== undefined && typeof body.published !== 'boolean') {
    return 'Published must be a boolean.'
  }
  if (!Array.isArray(body.sections) || body.sections.length > 40) {
    return 'Sections must be a list of up to 40 items.'
  }
  for (const section of body.sections) {
    if (!section || !isText(section.heading, 200)) return 'Each section needs a heading.'
    if (
      !Array.isArray(section.body) ||
      section.body.length > 30 ||
      !section.body.every((line) => isText(line, 20000))
    ) {
      return 'Each section body must be a list of text paragraphs or HTML blocks.'
    }
  }
  for (const [field, max] of [
    ['seoTitle', 120],
    ['seoDescription', 320],
    ['seoKeywords', 300],
  ]) {
    if (body[field] !== undefined && !isOptionalText(body[field], max)) {
      return `${field} is too long.`
    }
  }
  return null
}

function validateHeroSlides(slides) {
  if (!Array.isArray(slides) || slides.length > 20) {
    return 'Hero slides must be a list of up to 20 items.'
  }
  for (const slide of slides) {
    if (!slide || typeof slide !== 'object') return 'Each slide must be an object.'
    if (!isText(slide.id, 80)) return 'Each slide needs an id.'
    if (!isText(slide.image, 500) || !IMAGE_PATTERN.test(slide.image)) {
      return 'Each slide needs a valid image.'
    }
    if (!isText(slide.pill, 80)) return 'Each slide needs a pill/badge.'
    if (!isText(slide.title, 200)) return 'Each slide needs a title.'
    if (!isOptionalText(slide.emphasis || '', 80)) return 'Slide emphasis is too long.'
    if (!isText(slide.text, 500)) return 'Each slide needs description text.'
    if (!isText(slide.cta, 80)) return 'Each slide needs a CTA label.'
    if (!isText(slide.href, 300)) return 'Each slide needs a link.'
    if (!isOptionalText(slide.position || '', 80)) return 'Slide position is too long.'
    if (!isOptionalText(slide.note || '', 120)) return 'Slide note is too long.'
    if (slide.active !== undefined && typeof slide.active !== 'boolean') {
      return 'Slide active must be a boolean.'
    }
    if (
      slide.sortOrder !== undefined &&
      (!Number.isInteger(slide.sortOrder) || slide.sortOrder < 0)
    ) {
      return 'Slide sortOrder must be a non-negative integer.'
    }
  }
  return null
}

module.exports = {
  DEFAULT_CMS_PAGES,
  DEFAULT_EMAIL_TEMPLATES,
  normalizeParentId,
  toCategory,
  toCmsPage,
  toEmailTemplate,
  toTag,
  validateCategory,
  validateCmsPage,
  validateEmailTemplate,
  validateHeroSlides,
  validateTag,
}
