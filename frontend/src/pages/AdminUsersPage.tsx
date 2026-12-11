import { useEffect, useState, type FormEvent } from 'react'
import { apiFetch } from '../api'

type Role = 'admin' | 'manager' | 'customer'

type User = {
  id: string
  email: string
  role: Role
  firstName: string
  lastName: string
  phone: string
  createdAt: string
}

type UserDraft = {
  email: string
  firstName: string
  lastName: string
  phone: string
  role: Role
  password: string
}

type RolePermissions = Record<Role, string[]>

const EMPTY_DRAFT: UserDraft = {
  email: '',
  firstName: '',
  lastName: '',
  phone: '',
  role: 'customer',
  password: '',
}

const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  manager: 'Manager',
  customer: 'Customer',
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function permissionLabel(permission: string) {
  return permission
    .replace(':', ' · ')
    .replaceAll('-', ' ')
    .replace(/\b\w/g, (character) => character.toUpperCase())
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<User[]>([])
  const [permissions, setPermissions] = useState<RolePermissions | null>(null)
  const [draft, setDraft] = useState<UserDraft>(EMPTY_DRAFT)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    try {
      const [usersResponse, rolesResponse] = await Promise.all([
        apiFetch('/admin/users'),
        apiFetch('/admin/users/roles'),
      ])
      if (!usersResponse.ok) throw new Error(await readError(usersResponse))
      if (!rolesResponse.ok) throw new Error(await readError(rolesResponse))
      setUsers((await usersResponse.json()) as User[])
      setPermissions((await rolesResponse.json()) as RolePermissions)
      setError(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load users.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const reset = () => {
    setDraft(EMPTY_DRAFT)
    setEditingId(null)
  }

  const saveUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch(
        editingId ? `/admin/users/${editingId}` : '/admin/users',
        {
          method: editingId ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...draft,
            password: draft.password || undefined,
          }),
        },
      )
      if (!response.ok) throw new Error(await readError(response))
      const saved = (await response.json()) as User
      setUsers((current) =>
        editingId
          ? current.map((user) => (user.id === editingId ? saved : user))
          : [saved, ...current],
      )
      setNotice(editingId ? 'User updated.' : 'User created.')
      reset()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save user.')
    } finally {
      setSaving(false)
    }
  }

  const editUser = (user: User) => {
    setDraft({
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      role: user.role,
      password: '',
    })
    setEditingId(user.id)
    setNotice(null)
    setError(null)
  }

  const deleteUser = async (user: User) => {
    if (!window.confirm(`Delete ${user.firstName} ${user.lastName}?`)) return
    try {
      const response = await apiFetch(`/admin/users/${user.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error(await readError(response))
      setUsers((current) => current.filter((item) => item.id !== user.id))
      if (editingId === user.id) reset()
      setNotice('User deleted.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete user.')
    }
  }

  return (
    <section>
      <div className="dashboard-section-heading">
        <span className="dashboard-eyebrow">TEAM ACCESS</span>
        <h2>Users & roles</h2>
        <p>Create users, assign roles, and control dashboard capabilities.</p>
      </div>

      {error && <div className="admin-alert" role="alert">{error}</div>}
      {notice && <div className="admin-success" role="status">{notice}</div>}

      {loading ? (
        <p className="admin-empty">Loading users…</p>
      ) : (
        <div className="users-layout">
          <article className="dashboard-card">
            <div className="dashboard-card-heading">
              <div>
                <span className="dashboard-eyebrow">{editingId ? 'EDIT USER' : 'NEW USER'}</span>
                <h2>{editingId ? 'Update account' : 'Create account'}</h2>
              </div>
            </div>
            <form className="dashboard-home-form" onSubmit={saveUser}>
              <div className="dashboard-field-grid">
                <label>
                  First name
                  <input
                    required
                    value={draft.firstName}
                    onChange={(event) => setDraft({ ...draft, firstName: event.target.value })}
                  />
                </label>
                <label>
                  Last name
                  <input
                    required
                    value={draft.lastName}
                    onChange={(event) => setDraft({ ...draft, lastName: event.target.value })}
                  />
                </label>
                <label>
                  Email
                  <input
                    required
                    type="email"
                    value={draft.email}
                    onChange={(event) => setDraft({ ...draft, email: event.target.value })}
                  />
                </label>
                <label>
                  Phone
                  <input
                    value={draft.phone}
                    onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
                  />
                </label>
                <label>
                  Role
                  <select
                    value={draft.role}
                    onChange={(event) => setDraft({ ...draft, role: event.target.value as Role })}
                  >
                    <option value="admin">Administrator</option>
                    <option value="manager">Manager</option>
                    <option value="customer">Customer</option>
                  </select>
                </label>
                <label>
                  {editingId ? 'New password (optional)' : 'Password'}
                  <input
                    required={!editingId}
                    type="password"
                    minLength={12}
                    maxLength={72}
                    value={draft.password}
                    placeholder={editingId ? 'Leave blank to keep current' : ''}
                    onChange={(event) => setDraft({ ...draft, password: event.target.value })}
                  />
                </label>
              </div>
              <div className="dashboard-form-actions">
                <button type="submit" className="admin-primary-button" disabled={saving}>
                  {saving ? 'Saving…' : editingId ? 'Update user' : 'Create user'}
                </button>
                {editingId && (
                  <button type="button" className="admin-secondary-button" onClick={reset}>
                    Cancel
                  </button>
                )}
              </div>
            </form>
          </article>

          <article className="dashboard-card users-list-card">
            <div className="dashboard-card-heading">
              <div>
                <span className="dashboard-eyebrow">ALL USERS</span>
                <h2>Accounts <span className="admin-count">{users.length}</span></h2>
              </div>
            </div>
            <div className="users-table-wrap">
              <table className="users-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Joined</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="user-avatar">{user.firstName.slice(0, 1).toUpperCase()}</div>
                        <div>
                          <strong>{user.firstName} {user.lastName}</strong>
                          <small>{user.email}</small>
                        </div>
                      </td>
                      <td><span className={`role-pill ${user.role}`}>{ROLE_LABELS[user.role]}</span></td>
                      <td>{new Date(user.createdAt).toLocaleDateString('en-IN')}</td>
                      <td>
                        <button type="button" onClick={() => editUser(user)}>Edit</button>
                        <button type="button" className="danger-link" onClick={() => void deleteUser(user)}>Delete</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>

          <article className="dashboard-card permissions-card">
            <div className="dashboard-card-heading">
              <div>
                <span className="dashboard-eyebrow">ROLE GUIDE</span>
                <h2>Roles & permissions</h2>
                <p>Permissions are enforced by the backend, not only by the dashboard interface.</p>
              </div>
            </div>
            <div className="permission-grid">
              {permissions && (Object.keys(permissions) as Role[]).map((role) => (
                <section key={role}>
                  <span className={`role-pill ${role}`}>{ROLE_LABELS[role]}</span>
                  <ul>
                    {permissions[role].map((permission) => (
                      <li key={permission}><b>✓</b>{permissionLabel(permission)}</li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          </article>
        </div>
      )}
    </section>
  )
}
