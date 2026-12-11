import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiFetch } from '../api'

export type HomeContent = {
  hero: {
    pill: string
    title: string
    emphasis: string
    text: string
    cta: string
    image: string
  }
  welcome: { title: string; text: string }
  promotion: { tag: string; title: string; text: string; cta: string }
  lucky: { title: string; text: string; cta: string }
  story: { title: string; text: string; cta: string }
}

export const DEFAULT_HOME_CONTENT: HomeContent = {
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

type HomeContentContextValue = {
  content: HomeContent
  loading: boolean
  error: string | null
  refreshContent: () => Promise<void>
}

const HomeContentContext = createContext<HomeContentContextValue | null>(null)

export function HomeContentProvider({ children }: { children: ReactNode }) {
  const [content, setContent] = useState(DEFAULT_HOME_CONTENT)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const refreshContent = async () => {
    try {
      const response = await apiFetch('/content/home')
      if (!response.ok) throw new Error(`Homepage content request failed (${response.status}).`)
      setContent((await response.json()) as HomeContent)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load homepage content.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void refreshContent()
  }, [])

  const value = useMemo(
    () => ({ content, loading, error, refreshContent }),
    [content, loading, error],
  )

  return <HomeContentContext.Provider value={value}>{children}</HomeContentContext.Provider>
}

export function useHomeContent() {
  const context = useContext(HomeContentContext)
  if (!context) throw new Error('useHomeContent must be used within HomeContentProvider')
  return context
}
