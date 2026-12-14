import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { apiFetch } from '../api'
import '../styles/admin-manage.css'

type EmailTemplate = {
  id: number
  key: string
  name: string
  eventLabel: string
  subject: string
  bodyText: string
  bodyHtml: string
  placeholders: string[]
  enabled: boolean
  updatedAt?: string
}

type TemplateDraft = {
  key: string
  name: string
  eventLabel: string
  subject: string
  bodyText: string
  bodyHtml: string
  placeholders: string[]
  placeholdersInput: string
  enabled: boolean
}

const EMPTY_DRAFT: TemplateDraft = {
  key: '',
  name: '',
  eventLabel: '',
  subject: '',
  bodyText: '',
  bodyHtml: '',
  placeholders: [],
  placeholdersInput: '',
  enabled: true,
}

const SAMPLE_VARS: Record<string, string> = {
  firstName: 'Aarav',
  lastName: 'Sharma',
  name: 'Aarav Sharma',
  email: 'aarav@example.com',
  storeUrl: 'https://myrarestore.com',
  storeName: 'My Rare Store',
  orderId: 'MRS-10234',
  orderNumber: 'MRS-10234',
  orderTotal: '₹2,499',
  total: '₹2,499',
  trackingNumber: 'TRK123456789',
  trackingUrl: 'https://myrarestore.com/track-order',
  status: 'Shipped',
  resetUrl: 'https://myrarestore.com/reset-password',
  resetLink: 'https://myrarestore.com/reset-password',
}

async function readError(response: Response) {
  const result = (await response.json().catch(() => null)) as { error?: string } | null
  return result?.error ?? `Request failed (${response.status}).`
}

function applySampleVars(source: string) {
  return source.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_match, name: string) => {
    return SAMPLE_VARS[name] ?? `[${name}]`
  })
}

function parsePlaceholders(input: string) {
  return input
    .split(/[\s,]+/)
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => (item.startsWith('{{') ? item : `{{${item}}}`))
}

function toDraft(template: EmailTemplate): TemplateDraft {
  return {
    key: template.key,
    name: template.name,
    eventLabel: template.eventLabel,
    subject: template.subject,
    bodyText: template.bodyText,
    bodyHtml: template.bodyHtml,
    placeholders: template.placeholders ?? [],
    placeholdersInput: '',
    enabled: template.enabled,
  }
}

export default function AdminEmailTemplatesPage() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [creating, setCreating] = useState(false)
  const [draft, setDraft] = useState<TemplateDraft>(EMPTY_DRAFT)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const selected = templates.find((template) => template.id === selectedId) ?? null
  const editorOpen = creating || selected !== null

  useEffect(() => {
    let active = true
    apiFetch('/admin/email-templates')
      .then(async (response) => {
        if (!response.ok) throw new Error(await readError(response))
        const result = (await response.json()) as EmailTemplate[]
        if (active) setTemplates(result)
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load templates.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const selectTemplate = (template: EmailTemplate) => {
    setCreating(false)
    setSelectedId(template.id)
    setDraft(toDraft(template))
    setError(null)
    setNotice(null)
  }

  const startCreate = () => {
    setCreating(true)
    setSelectedId(null)
    setDraft(EMPTY_DRAFT)
    setError(null)
    setNotice(null)
  }

  const closeEditor = () => {
    setCreating(false)
    setSelectedId(null)
    setDraft(EMPTY_DRAFT)
  }

  const update = <K extends keyof TemplateDraft>(key: K, value: TemplateDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const placeholders = creating ? parsePlaceholders(draft.placeholdersInput) : draft.placeholders
      const payload = {
        ...(creating ? { key: draft.key.trim() } : {}),
        name: draft.name,
        eventLabel: draft.eventLabel,
        subject: draft.subject,
        bodyText: draft.bodyText,
        bodyHtml: draft.bodyHtml,
        placeholders,
        enabled: draft.enabled,
      }
      const response = await apiFetch(
        creating ? '/admin/email-templates' : `/admin/email-templates/${selectedId}`,
        {
          method: creating ? 'POST' : 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        },
      )
      if (!response.ok) throw new Error(await readError(response))
      const saved = (await response.json()) as EmailTemplate
      if (creating) {
        setTemplates((current) =>
          [...current, saved].sort((a, b) => a.name.localeCompare(b.name)),
        )
        setCreating(false)
        setNotice('Template created.')
      } else {
        setTemplates((current) => current.map((item) => (item.id === saved.id ? saved : item)))
        setNotice('Template saved.')
      }
      setSelectedId(saved.id)
      setDraft(toDraft(saved))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save template.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    if (!selected || selected.key === 'welcome') return
    if (!window.confirm(`Delete template "${selected.name}"?`)) return
    setError(null)
    setNotice(null)
    try {
      const response = await apiFetch(`/admin/email-templates/${selected.id}`, {
        method: 'DELETE',
      })
      if (!response.ok) throw new Error(await readError(response))
      setTemplates((current) => current.filter((item) => item.id !== selected.id))
      closeEditor()
      setNotice('Template deleted.')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete template.')
    }
  }

  const previewHtml = useMemo(() => applySampleVars(draft.bodyHtml), [draft.bodyHtml])
  const previewSubject = useMemo(() => applySampleVars(draft.subject), [draft.subject])
  const livePlaceholders = creating ? parsePlaceholders(draft.placeholdersInput) : draft.placeholders

  return (
    <section>
      <div className="admin-heading-row">
        <div className="dashboard-section-heading">
          <span className="dashboard-eyebrow">MARKETING</span>
          <h2>Email templates</h2>
          <p>Edit the transactional emails sent for store events.</p>
        </div>
        <div className="admin-heading-actions">
          <button type="button" className="admin-primary-button" onClick={startCreate}>
            Add New Template
          </button>
        </div>
      </div>

      {error && <div className="admin-alert" role="alert">{error}</div>}
      {notice && <div className="admin-success" role="status">{notice}</div>}

      {loading ? (
        <p className="admin-empty">Loading templates…</p>
      ) : (
        <div className="admin-split">
          <article className="dashboard-card">
            <div className="dashboard-card-heading">
              <div>
                <span className="dashboard-eyebrow">ALL TEMPLATES</span>
                <h2>Templates <span className="admin-count">{templates.length}</span></h2>
              </div>
            </div>
            {templates.length === 0 ? (
              <p className="admin-empty">No templates yet.</p>
            ) : (
              <div className="admin-list">
                {templates.map((template) => (
                  <button
                    key={template.id}
                    type="button"
                    className={`admin-list-item${template.id === selectedId ? ' active' : ''}`}
                    onClick={() => selectTemplate(template)}
                  >
                    <span className="admin-list-item-row">
                      <strong>{template.name}</strong>
                      <span className={`admin-status-pill${template.enabled ? '' : ' off'}`}>
                        {template.enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </span>
                    <small>{template.eventLabel}</small>
                    <small><code>{template.key}</code></small>
                  </button>
                ))}
              </div>
            )}
          </article>

          {!editorOpen ? (
            <article className="dashboard-card">
              <p className="admin-empty">
                Select a template to edit it, or add a new custom template.
              </p>
            </article>
          ) : (
            <div className="admin-split-main">
              <article className="dashboard-card">
                <div className="dashboard-card-heading">
                  <div>
                    <span className="dashboard-eyebrow">{creating ? 'NEW TEMPLATE' : 'EDIT TEMPLATE'}</span>
                    <h2>{creating ? 'Create custom template' : draft.name || 'Template'}</h2>
                  </div>
                </div>
                <form className="dashboard-home-form" onSubmit={save}>
                  <div className="dashboard-field-grid">
                    <label>
                      Name
                      <input
                        required
                        maxLength={120}
                        value={draft.name}
                        onChange={(event) => update('name', event.target.value)}
                      />
                    </label>
                    <label>
                      Event label
                      <input
                        required
                        maxLength={120}
                        value={draft.eventLabel}
                        placeholder="e.g. Order shipped"
                        onChange={(event) => update('eventLabel', event.target.value)}
                      />
                    </label>
                    <label>
                      Key
                      <input
                        required
                        readOnly={!creating}
                        maxLength={80}
                        pattern="[a-z0-9_]+"
                        title="Lowercase letters, numbers, and underscores"
                        value={draft.key}
                        placeholder="order_shipped"
                        onChange={(event) => update('key', event.target.value)}
                      />
                    </label>
                    <label className="settings-checkbox">
                      <input
                        type="checkbox"
                        checked={draft.enabled}
                        onChange={(event) => update('enabled', event.target.checked)}
                      />
                      Template enabled
                    </label>
                  </div>

                  <label>
                    Subject
                    <input
                      required
                      maxLength={200}
                      value={draft.subject}
                      onChange={(event) => update('subject', event.target.value)}
                    />
                  </label>
                  <label>
                    Plain text body
                    <textarea
                      required
                      rows={7}
                      value={draft.bodyText}
                      onChange={(event) => update('bodyText', event.target.value)}
                    />
                  </label>
                  <label>
                    HTML body
                    <textarea
                      required
                      rows={12}
                      className="admin-code-input"
                      value={draft.bodyHtml}
                      onChange={(event) => update('bodyHtml', event.target.value)}
                    />
                  </label>

                  {creating && (
                    <label>
                      Placeholders
                      <input
                        value={draft.placeholdersInput}
                        placeholder="firstName, orderId, storeUrl"
                        onChange={(event) => update('placeholdersInput', event.target.value)}
                      />
                    </label>
                  )}
                  <div>
                    <span className="admin-field-label">
                      {creating ? 'Placeholders (preview)' : 'Available placeholders'}
                    </span>
                    {livePlaceholders.length === 0 ? (
                      <p className="admin-hint">No placeholders defined.</p>
                    ) : (
                      <div className="admin-chip-row">
                        {livePlaceholders.map((placeholder) => (
                          <span key={placeholder} className="admin-chip">{placeholder}</span>
                        ))}
                      </div>
                    )}
                    <p className="admin-hint">
                      Use these in the subject or body, e.g. <code>{'{{firstName}}'}</code>.
                    </p>
                  </div>

                  <div className="dashboard-form-actions">
                    <button type="submit" className="admin-primary-button" disabled={saving}>
                      {saving ? 'Saving…' : creating ? 'Create template' : 'Save template'}
                    </button>
                    <button type="button" className="admin-secondary-button" onClick={closeEditor}>
                      {creating ? 'Cancel' : 'Close'}
                    </button>
                    {!creating && selected && selected.key !== 'welcome' && (
                      <button type="button" className="admin-delete-button" onClick={() => void remove()}>
                        Delete
                      </button>
                    )}
                  </div>
                </form>
              </article>

              <article className="dashboard-card">
                <div className="dashboard-card-heading">
                  <div>
                    <span className="dashboard-eyebrow">PREVIEW</span>
                    <h2>Rendered with sample data</h2>
                    <p>
                      Known placeholders use sample values; others show as
                      {' '}<code>[name]</code>.
                    </p>
                  </div>
                </div>
                <div className="admin-preview-subject">
                  <strong>Subject:</strong> {previewSubject || '—'}
                </div>
                <iframe
                  title="Email preview"
                  className="admin-preview-frame"
                  sandbox=""
                  srcDoc={previewHtml}
                />
              </article>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
