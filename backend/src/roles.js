const ROLE_PERMISSIONS = {
  admin: [
    'dashboard:view',
    'home:manage',
    'products:manage',
    'orders:manage',
    'coupons:manage',
    'payments:manage',
    'shipping:manage',
    'email:manage',
    'seo:manage',
    'site:manage',
    'pages:manage',
    'taxonomy:manage',
    'users:manage',
  ],
  manager: [
    'dashboard:view',
    'home:manage',
    'products:manage',
    'orders:manage',
    'coupons:manage',
    'pages:manage',
    'taxonomy:manage',
  ],
  customer: ['account:view', 'orders:view-own', 'profile:manage-own'],
}

function hasPermission(role, permission) {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false
}

function validateUser(user, { requirePassword = true } = {}) {
  if (!user || typeof user !== 'object' || Array.isArray(user)) {
    return 'User details are required.'
  }
  if (
    typeof user.email !== 'string' ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email.trim()) ||
    user.email.length > 254
  ) {
    return 'Enter a valid email address.'
  }
  if (
    typeof user.firstName !== 'string' ||
    !user.firstName.trim() ||
    user.firstName.length > 80 ||
    typeof user.lastName !== 'string' ||
    !user.lastName.trim() ||
    user.lastName.length > 80
  ) {
    return 'Enter the user’s first and last name.'
  }
  if (typeof user.phone !== 'string' || user.phone.length > 30) {
    return 'Phone number is too long.'
  }
  if (!['admin', 'manager', 'customer'].includes(user.role)) {
    return 'User role is invalid.'
  }
  if (requirePassword) {
    if (typeof user.password !== 'string' || user.password.length < 12) {
      return 'Password must be at least 12 characters.'
    }
    if (Buffer.byteLength(user.password, 'utf8') > 72) {
      return 'Password must be no more than 72 bytes.'
    }
  } else if (
    user.password !== undefined &&
    user.password !== '' &&
    (typeof user.password !== 'string' ||
      user.password.length < 12 ||
      Buffer.byteLength(user.password, 'utf8') > 72)
  ) {
    return 'Password must be 12–72 bytes when provided.'
  }
  return null
}

module.exports = { ROLE_PERMISSIONS, hasPermission, validateUser }
