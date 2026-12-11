const test = require('node:test')
const assert = require('node:assert/strict')
const { DEFAULT_HOME_CONTENT, validateHomeContent } = require('./content')

test('accepts complete homepage content', () => {
  assert.equal(validateHomeContent(DEFAULT_HOME_CONTENT), null)
})

test('rejects missing sections and unsafe hero images', () => {
  assert.match(validateHomeContent({}), /content is required/)
  assert.match(
    validateHomeContent({
      ...DEFAULT_HOME_CONTENT,
      hero: { ...DEFAULT_HOME_CONTENT.hero, image: 'javascript:alert(1)' },
    }),
    /root-relative/,
  )
})
