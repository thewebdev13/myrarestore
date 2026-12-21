import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { apiFetch } from '../api'

export type Customer = {
  id: string
  email: string
  role: 'customer' | 'admin' | 'manager'
  firstName: string
  lastName: string
  phone: string
  address?: string
  city?: string
  state?: string
  pin?: string
  country?: string
}

type AccountContextValue = {
  customer: Customer | null
  loading: boolean
  refreshAccount: () => Promise<void>
  logout: () => Promise<void>
  setCustomer: (customer: Customer | null) => void
}

const AccountContext = createContext<AccountContextValue | null>(null)

export function AccountProvider({ children }: { children: ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshAccount = useCallback(async () => {
    try {
      const response = await apiFetch('/auth/status')
      if (!response.ok) throw new Error('Could not load your account.')
      const result = (await response.json()) as { customer: Customer | null }
      setCustomer(result.customer)
    } catch {
      setCustomer(null)
    } finally {
      setLoading(false)
    }
  }, [])

  const logout = useCallback(async () => {
    const response = await apiFetch('/account/logout', { method: 'POST' })
    if (!response.ok) throw new Error('Could not sign out.')
    setCustomer(null)
  }, [])

  useEffect(() => {
    void refreshAccount()
  }, [refreshAccount])

  const value = useMemo(
    () => ({ customer, loading, refreshAccount, logout, setCustomer }),
    [customer, loading, refreshAccount, logout],
  )

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>
}

export function useAccount() {
  const context = useContext(AccountContext)
  if (!context) throw new Error('useAccount must be used within AccountProvider')
  return context
}
