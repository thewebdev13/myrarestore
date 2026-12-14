const nodemailer = require('nodemailer')
const { decryptSecret } = require('./secrets')
const { pool } = require('./db')
const {
  defaultEmailSettings,
  renderTemplate,
  toEmailSettingsRow,
} = require('./email-settings')

async function loadEmailSettings(jwtSecret) {
  const { rows } = await pool.query('SELECT * FROM email_settings WHERE id = 1')
  const settings = toEmailSettingsRow(rows[0])
  const password =
    rows[0]?.smtp_pass_encrypted && jwtSecret
      ? decryptSecret(rows[0].smtp_pass_encrypted, jwtSecret)
      : ''

  // Fall back to env when admin has not configured SMTP yet
  if (!settings.smtpHost && process.env.SMTP_HOST) {
    settings.enabled = process.env.SMTP_ENABLED !== 'false'
    settings.fromEmail = process.env.SMTP_FROM_EMAIL || extractEmail(process.env.SMTP_FROM) || ''
    settings.fromName =
      process.env.SMTP_FROM_NAME || extractName(process.env.SMTP_FROM) || settings.fromName
    settings.smtpHost = process.env.SMTP_HOST
    settings.smtpPort = Number(process.env.SMTP_PORT || 587)
    settings.smtpSecure = process.env.SMTP_SECURE === 'true' || settings.smtpPort === 465
    settings.smtpUser = process.env.SMTP_USER || ''
  }

  const resolvedPassword = password || process.env.SMTP_PASS || ''
  return { settings, password: resolvedPassword, passwordConfigured: Boolean(resolvedPassword) }
}

function extractEmail(from) {
  if (!from) return ''
  const match = String(from).match(/<([^>]+)>/)
  return (match ? match[1] : from).trim()
}

function extractName(from) {
  if (!from || !String(from).includes('<')) return ''
  return String(from).replace(/<[^>]+>/, '').replace(/"/g, '').trim()
}

function isMailReady(settings, password) {
  return Boolean(
    settings.enabled &&
      settings.fromEmail &&
      settings.smtpHost &&
      (!settings.smtpUser || password),
  )
}

function createTransport(settings, password) {
  return nodemailer.createTransport({
    host: settings.smtpHost,
    port: settings.smtpPort,
    secure: settings.smtpSecure || settings.smtpPort === 465,
    auth: settings.smtpUser
      ? {
          user: settings.smtpUser,
          pass: password,
        }
      : undefined,
  })
}

function formatFrom(settings) {
  const name = settings.fromName?.trim()
  if (name) return `"${name.replace(/"/g, '')}" <${settings.fromEmail}>`
  return settings.fromEmail
}

async function loadTemplate(key) {
  const { rows } = await pool.query(
    `SELECT * FROM email_templates WHERE key = $1 AND enabled = TRUE LIMIT 1`,
    [key],
  )
  return rows[0] || null
}

async function sendTemplatedEmail({ to, key, vars }, jwtSecret) {
  const { settings, password } = await loadEmailSettings(jwtSecret)
  if (!isMailReady(settings, password)) {
    console.info(`[mail] Email not configured/enabled; skipped ${key} email to ${to}`)
    return { skipped: true }
  }

  const template = await loadTemplate(key)
  const storeUrl = process.env.CLIENT_ORIGIN || 'http://localhost:5173'
  const merged = { storeUrl, email: to, ...vars }

  let subject
  let text
  let html
  if (template) {
    subject = renderTemplate(template.subject, merged)
    text = renderTemplate(template.body_text, merged)
    html = renderTemplate(template.body_html, merged)
  } else if (key === 'welcome') {
    subject = renderTemplate(settings.welcomeSubject, merged)
    text = renderTemplate(settings.welcomeText, merged)
    html = renderTemplate(settings.welcomeHtml, merged)
  } else {
    console.info(`[mail] No template found for ${key}; skipped email to ${to}`)
    return { skipped: true }
  }

  const transport = createTransport(settings, password)
  await transport.sendMail({
    from: formatFrom(settings),
    to,
    subject,
    text,
    html,
  })

  return { sent: true }
}

async function sendWelcomeEmail({ to, firstName }, jwtSecret) {
  return sendTemplatedEmail(
    {
      to,
      key: 'welcome',
      vars: { firstName: firstName?.trim() || 'there' },
    },
    jwtSecret,
  )
}

async function sendTestEmail({ to }, jwtSecret) {
  const { settings, password } = await loadEmailSettings(jwtSecret)
  if (!settings.fromEmail || !settings.smtpHost) {
    throw Object.assign(new Error('Configure from email and SMTP host first.'), { status: 400 })
  }
  if (settings.smtpUser && !password) {
    throw Object.assign(new Error('Add the SMTP password before sending a test email.'), {
      status: 400,
    })
  }

  const transport = createTransport(settings, password)
  await transport.sendMail({
    from: formatFrom(settings),
    to,
    subject: 'My Rare Store — test email',
    text: 'This is a test email from My Rare Store admin settings.',
    html: '<p>This is a test email from <strong>My Rare Store</strong> admin settings.</p>',
  })

  return { sent: true }
}

module.exports = {
  defaultEmailSettings,
  isMailReady,
  loadEmailSettings,
  loadTemplate,
  sendTemplatedEmail,
  sendTestEmail,
  sendWelcomeEmail,
}
