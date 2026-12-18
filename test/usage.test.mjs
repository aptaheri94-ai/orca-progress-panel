import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanUsage, parseUsage, usageItem } from '../src/usage.mjs'

const body = used => ({ limits: { weeklyInputTokens: 60e6 }, weeklyInputTokens: { used, resetAt: 1797811200000 } })
const item = used => usageItem(parseUsage(body(used), 1000), 1000)

test('shows the percent and warns near the limit', () => {
  assert.equal(item(952244).text, 'Pi 1.6%')
  assert.equal(item(952244).tone, 'neutral')
  assert.equal(item(48e6).tone, 'warning')
  assert.equal(item(57e6).tone, 'danger')
  assert.match(item(952244).tooltip, /1\.0M of 60\.0M/)
})

test('hides without a quota and marks old numbers', () => {
  assert.equal(usageItem(parseUsage({ limits: {}, weeklyInputTokens: null })).visible, false)
  assert.equal(usageItem(parseUsage(body(1), 0), 31 * 60 * 1000).text, 'Pi ?')
})

test('drops malformed or extra fields from another device', () => {
  assert.equal(cleanUsage({ used: 'x', limit: 1, resetAt: 1, at: 1 }), null)
  assert.deepEqual(cleanUsage({ used: 1, limit: 2, resetAt: 3, at: 4, key: 'secret' }), { used: 1, limit: 2, resetAt: 3, at: 4 })
})
