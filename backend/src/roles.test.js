const test = require('node:test')
const assert = require('node:assert/strict')
const { hasPermission, validateUser } = require('./roles')

test('defines role permissions by capability', () => {
  assert.equal(hasPermission('admin', 'users:manage'), true)
  assert.equal(hasPermission('manager', 'users:manage'), false)
  assert.equal(hasPermission('manager', 'products:manage'), true)
  assert.equal(hasPermission('customer', 'account:view'), true)
  assert.equal(hasPermission('customer', 'orders:manage'), false)
})

test('validates user fields and roles', () => {
  const user = {
    email: 'staff@example.com',
    firstName: 'Store',
    lastName: 'Manager',
    phone: '9876543210',
    role: 'manager',
    password: 'secure-password',
  }
  assert.equal(validateUser(user), null)
  assert.match(validateUser({ ...user, role: 'owner' }), /role is invalid/)
  assert.match(validateUser({ ...user, password: 'short' }), /at least 12/)
})
