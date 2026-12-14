export type StaticPage = {
  slug: string
  title: string
  eyebrow: string
  summary: string
  sections: { heading: string; body: string[] }[]
}

export const staticPages: StaticPage[] = [
  {
    slug: 'shipping-delivery',
    title: 'Shipping & Delivery',
    eyebrow: 'Support',
    summary: 'Dummy content for now — how orders leave our shelf and reach your door.',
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
      {
        heading: 'Free shipping',
        body: ['Orders above ₹999 currently qualify for free standard shipping across India.'],
      },
    ],
  },
  {
    slug: 'returns-refunds',
    title: 'Returns & Refunds',
    eyebrow: 'Support',
    summary: 'Dummy policy text so every footer link opens a real page while we finalise legal copy.',
    sections: [
      {
        heading: 'Easy returns',
        body: [
          'Unused items in original packaging can be returned within 7 days of delivery.',
          'Write to support with your order ID and a short reason to start a return.',
        ],
      },
      {
        heading: 'Refunds',
        body: [
          'Approved refunds are processed to the original payment method within 5–7 business days.',
          'Mystery boxes and personalised items are final sale unless damaged in transit.',
        ],
      },
    ],
  },
  {
    slug: 'track-order',
    title: 'Track an Order',
    eyebrow: 'Support',
    summary: 'Placeholder tracking page — connect live courier APIs later.',
    sections: [
      {
        heading: 'How tracking works',
        body: [
          'After dispatch, your order email will include a courier tracking link.',
          'You can also find recent orders under My Account once you are signed in.',
        ],
      },
      {
        heading: 'Need help?',
        body: [
          'If tracking has not updated for 48 hours, contact support with your order ID.',
          'We will check the shipment status with the courier and reply with next steps.',
        ],
      },
    ],
  },
  {
    slug: 'contact-faqs',
    title: 'Contact & FAQs',
    eyebrow: 'Support',
    summary: 'Dummy FAQ answers and contact details for the storefront.',
    sections: [
      {
        heading: 'Contact',
        body: [
          'Email: hello@myrarestore.example',
          'Hours: Monday–Saturday, 10:00–18:00 IST',
        ],
      },
      {
        heading: 'Popular questions',
        body: [
          'Do you ship internationally? Not yet — India-only for this demo.',
          'Can I change my address after ordering? Yes, if the order is still processing.',
          'Are product photos exact? Colours may vary slightly by screen and lighting.',
        ],
      },
    ],
  },
  {
    slug: 'our-story',
    title: 'Our Story',
    eyebrow: 'The Important Bits',
    summary: 'More than just a store — a short brand story placeholder.',
    sections: [
      {
        heading: 'Stay weird. Stay rare.',
        body: [
          'My Rare Store brings together unique products, creative finds and everyday curiosities for people who love the uncommon.',
          'This page is temporary dummy copy until the full brand story is approved.',
        ],
      },
    ],
  },
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    eyebrow: 'The Important Bits',
    summary: 'Dummy privacy outline for development and client review.',
    sections: [
      {
        heading: 'What we collect',
        body: [
          'Account details such as name, email, phone, and order history.',
          'Checkout and shipping information required to fulfil your purchase.',
        ],
      },
      {
        heading: 'How we use it',
        body: [
          'To process orders, send account emails, and improve the shopping experience.',
          'We do not sell personal data. Payment card details are handled by Razorpay.',
        ],
      },
    ],
  },
  {
    slug: 'terms-conditions',
    title: 'Terms & Conditions',
    eyebrow: 'The Important Bits',
    summary: 'Placeholder terms so the footer link is clickable during build-out.',
    sections: [
      {
        heading: 'Using the store',
        body: [
          'By placing an order you agree that product availability and pricing may change.',
          'Demo products and prices on this environment are for evaluation only.',
        ],
      },
      {
        heading: 'Accounts',
        body: [
          'You are responsible for keeping your login details secure.',
          'We may suspend accounts that show abusive or fraudulent activity.',
        ],
      },
    ],
  },
  {
    slug: 'the-rare-universe',
    title: 'The Rare Universe',
    eyebrow: 'Explore',
    summary: 'A landing placeholder for curated collections and brand discoveries.',
    sections: [
      {
        heading: 'Explore the unexpected',
        body: [
          'Drinkware, gadgets, décor and collectibles — gathered for curious minds.',
          'Browse Shop All for the live catalog while this page stays as dummy content.',
        ],
      },
    ],
  },
]

export function getStaticPage(slug: string) {
  return staticPages.find((page) => page.slug === slug)
}
