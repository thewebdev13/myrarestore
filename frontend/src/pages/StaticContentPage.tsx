import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { apiFetch, apiResourceUrl } from '../api'
import SeoHead from '../components/SeoHead'
import SiteFooter from '../components/SiteFooter'
import SiteHeader from '../components/SiteHeader'
import { getStaticPage } from '../data/staticPages'
import '../styles/static-page.css'
import '../styles/rich-text-editor.css'

type CmsPage = {
  slug: string
  title: string
  eyebrow: string
  summary: string
  contentHtml: string
  sections: { heading: string; body: string[] }[]
  image?: string
  seoTitle?: string
  seoDescription?: string
  seoKeywords?: string
}

export default function StaticContentPage() {
  const { slug = '' } = useParams()
  const fallback = getStaticPage(slug)
  const [page, setPage] = useState<CmsPage | null>(
    fallback
      ? {
          slug: fallback.slug,
          title: fallback.title,
          eyebrow: fallback.eyebrow,
          summary: fallback.summary,
          contentHtml: '',
          sections: fallback.sections,
        }
      : null,
  )
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    setMissing(false)
    apiFetch(`/pages/${encodeURIComponent(slug)}`)
      .then(async (response) => {
        if (response.status === 404) {
          if (active && !fallback) setMissing(true)
          return
        }
        if (!response.ok) throw new Error('Failed to load page')
        const data = (await response.json()) as CmsPage
        if (active) setPage(data)
      })
      .catch(() => {
        if (active && !fallback) setMissing(true)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [slug, fallback])

  if (!loading && (missing || !page)) return <Navigate to="/" replace />
  if (!page) {
    return (
      <>
        <SiteHeader />
        <main className="static-page wrap">
          <p>Loading…</p>
        </main>
        <SiteFooter />
      </>
    )
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : ''

  return (
    <>
      <SeoHead
        title={page.seoTitle || `${page.title} | My Rare Store`}
        description={page.seoDescription || page.summary}
        keywords={page.seoKeywords}
        canonical={`${origin}/page/${page.slug}`}
      />
      <SiteHeader />
      <main className="static-page wrap">
        <nav className="static-crumbs" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <span>{page.title}</span>
        </nav>
        <header className="static-hero">
          <span className="static-eyebrow">{page.eyebrow}</span>
          <h1>{page.title}</h1>
          <p>{page.summary}</p>
        </header>
        {page.image ? (
          <img
            className="static-feature-image"
            src={apiResourceUrl(page.image)}
            alt=""
            style={{ width: '100%', maxHeight: 360, objectFit: 'cover', borderRadius: 16 }}
          />
        ) : null}
        {page.contentHtml ? (
          <div
            className="static-sections rich-text-content"
            dangerouslySetInnerHTML={{ __html: page.contentHtml }}
          />
        ) : null}
        {page.sections?.length > 0 ? (
          <div className="static-sections">
            {page.sections.map((section, index) => {
              const parts = section.body ?? []
              const joined = parts.join('\n')
              const isHtml = /<\/?[a-z][\s\S]*>/i.test(joined)
              return (
                <section key={`${section.heading}-${index}`}>
                  <h2>{section.heading}</h2>
                  {isHtml ? (
                    <div
                      className="rich-text-content"
                      dangerouslySetInnerHTML={{ __html: parts.join('') }}
                    />
                  ) : (
                    parts.map((paragraph) => <p key={paragraph}>{paragraph}</p>)
                  )}
                </section>
              )
            })}
          </div>
        ) : null}
        <Link to="/shop" className="static-cta">
          Continue shopping →
        </Link>
      </main>
      <SiteFooter />
    </>
  )
}
