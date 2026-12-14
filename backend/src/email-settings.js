const DEFAULT_WELCOME_SUBJECT = 'Welcome to My Rare Store, {{firstName}}'
const DEFAULT_WELCOME_TEXT = [
  'Hi {{firstName}},',
  '',
  'Welcome to My Rare Store — ordinary ends here.',
  'Your account ({{email}}) is ready. Browse rare finds, save favourites, and checkout faster next time.',
  '',
  'Start shopping: {{storeUrl}}',
  '',
  'See you in the rare side,',
  'My Rare Store',
].join('\n')

const DEFAULT_WELCOME_HTML = `<div style="font-family:Georgia,serif;line-height:1.5;color:#171717">
  <p>Hi {{firstName}},</p>
  <p>Welcome to <strong>My Rare Store</strong> — ordinary ends here.</p>
  <p>Your account (<strong>{{email}}</strong>) is ready. Browse rare finds, save favourites, and checkout faster next time.</p>
  <p><a href="{{storeUrl}}" style="color:#e11d24">Start shopping</a></p>
  <p>See you in the rare side,<br/>My Rare Store</p>
</div>`

function defaultEmailSettings() {
  return {
    enabled: false,
    fromEmail: '',
    fromName: 'My Rare Store',
    smtpHost: '',
    smtpPort: 587,
    smtpSecure: false,
    smtpUser: '',
    welcomeSubject: DEFAULT_WELCOME_SUBJECT,
    welcomeText: DEFAULT_WELCOME_TEXT,
    welcomeHtml: DEFAULT_WELCOME_HTML,
  }
}

function renderTemplate(template, vars) {
  return String(template ?? '').replace(/\{\{\s*(\w+)\s*\}\}/g, (_match, key) => {
    const value = vars[key]
    return value == null ? '' : String(value)
  })
}

function validateEmailSettings(body, { requirePassword = false, hasStoredPassword = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return 'Email settings are required.'
  }
  if (typeof body.enabled !== 'boolean') return 'Email enabled must be a boolean.'
  if (typeof body.fromName !== 'string' || body.fromName.trim().length > 120) {
    return 'From name must be 120 characters or fewer.'
  }
  if (typeof body.fromEmail !== 'string' || body.fromEmail.trim().length > 254) {
    return 'From email is too long.'
  }
  if (body.enabled || body.fromEmail.trim()) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.fromEmail.trim())) {
      return 'Enter a valid from email address.'
    }
  }
  if (typeof body.smtpHost !== 'string' || body.smtpHost.trim().length > 255) {
    return 'SMTP host is invalid.'
  }
  if (
    !Number.isInteger(body.smtpPort) ||
    body.smtpPort < 1 ||
    body.smtpPort > 65535
  ) {
    return 'SMTP port must be between 1 and 65535.'
  }
  if (typeof body.smtpSecure !== 'boolean') return 'SMTP secure must be a boolean.'
  if (typeof body.smtpUser !== 'string' || body.smtpUser.trim().length > 254) {
    return 'SMTP username is too long.'
  }
  if (body.smtpPassword !== undefined && body.smtpPassword !== '') {
    if (typeof body.smtpPassword !== 'string' || body.smtpPassword.length > 256) {
      return 'SMTP password is too long.'
    }
  } else if (requirePassword && body.enabled && !hasStoredPassword && body.smtpUser.trim()) {
    return 'Add the SMTP password.'
  }
  if (body.enabled && !body.smtpHost.trim()) {
    return 'SMTP host is required when email is enabled.'
  }
  for (const [field, label, max] of [
    ['welcomeSubject', 'Welcome subject', 200],
    ['welcomeText', 'Welcome text template', 20000],
    ['welcomeHtml', 'Welcome HTML template', 50000],
  ]) {
    if (body[field] === undefined) continue
    if (typeof body[field] !== 'string' || body[field].length > max) {
      return `${label} must be under ${max} characters.`
    }
  }
  return null
}

function toEmailSettingsRow(row) {
  const defaults = defaultEmailSettings()
  if (!row) return defaults
  return {
    enabled: Boolean(row.enabled),
    fromEmail: row.from_email || '',
    fromName: row.from_name || defaults.fromName,
    smtpHost: row.smtp_host || '',
    smtpPort: Number(row.smtp_port) || 587,
    smtpSecure: Boolean(row.smtp_secure),
    smtpUser: row.smtp_user || '',
    welcomeSubject: row.welcome_subject || defaults.welcomeSubject,
    welcomeText: row.welcome_text || defaults.welcomeText,
    welcomeHtml: row.welcome_html || defaults.welcomeHtml,
  }
}

module.exports = {
  DEFAULT_WELCOME_HTML,
  DEFAULT_WELCOME_SUBJECT,
  DEFAULT_WELCOME_TEXT,
  defaultEmailSettings,
  renderTemplate,
  toEmailSettingsRow,
  validateEmailSettings,
}
