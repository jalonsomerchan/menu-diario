import test from 'node:test'
import assert from 'node:assert/strict'
import { createUsageAnalytics } from '../src/scripts/usage-analytics.mjs'

function fixture(origin = 'https://menudiario2.alon.one', navigator = {}) {
  const values = new Map()
  const records = []
  const browser = {
    location: { origin, pathname: '/compartir/private-token', search: '?groupInvite=private-code' },
    localStorage: {
      getItem: (key) => values.get(key),
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  }
  const fetcher = async (endpoint, options) => { records.push({ endpoint, options }) }
  return { values, records, browser, navigator, fetcher, analytics: createUsageAnalytics(browser, navigator, fetcher) }
}

test('one opening per document and exactly two fixed, anonymous payload fields', () => {
  const { analytics, records } = fixture()
  analytics.recordOpening()
  analytics.recordOpening()
  assert.equal(records.length, 1)
  const { endpoint, options } = records[0]
  assert.equal(endpoint, 'https://idbuslad-express-alonapi.apps-5.websson.cloud/analytics/v1/events')
  assert.deepEqual(JSON.parse(options.body), { game_slug: 'menudiario2', event: 'page_view' })
  assert.equal(options.credentials, 'omit')
  assert.equal(options.referrerPolicy, 'no-referrer')
  assert.equal(options.cache, 'no-store')
})

test('no events on HTTP, localhost, aliases, DNT or GPC', () => {
  for (const [origin, navigator] of [
    ['http://menudiario2.alon.one', {}],
    ['https://menudiario.alon.one', {}],
    ['http://localhost:5173', {}],
    ['https://menudiario2.alon.one', { doNotTrack: '1' }],
    ['https://menudiario2.alon.one', { globalPrivacyControl: true }],
  ]) {
    const { analytics, records } = fixture(origin, navigator)
    analytics.recordOpening()
    assert.equal(records.length, 0)
  }
})

test('anonymous privacy preference persists, re-enabling does not backfill', () => {
  const { analytics, records, values, browser, navigator, fetcher } = fixture()
  analytics.setEnabled(false)
  assert.deepEqual([...values], [['menu-diario:anonymous-analytics-disabled', '1']])
  createUsageAnalytics(browser, navigator, fetcher).recordOpening()
  analytics.recordOpening()
  assert.equal(records.length, 0)
  analytics.setEnabled(true)
  analytics.recordOpening()
  assert.equal(records.length, 0)
  assert.equal(values.size, 0)
  createUsageAnalytics(browser, navigator, fetcher).recordOpening()
  assert.equal(records.length, 1)
})

test('storage unavailable disables analytics; network and synchronous errors never escape or retry', async () => {
  const { browser, navigator, records, fetcher } = fixture()
  const brokenStorage = { ...browser, localStorage: { getItem() { throw new Error('storage') } } }
  createUsageAnalytics(brokenStorage, navigator, fetcher).recordOpening()
  assert.equal(records.length, 0)
  let attempts = 0
  for (const fetcher of [() => { attempts++; throw new Error('failure') }, async () => { attempts++; throw new Error('failure') }]) {
    const analytics = createUsageAnalytics(browser, navigator, fetcher)
    assert.doesNotThrow(() => analytics.recordOpening())
    analytics.recordOpening()
  }
  await Promise.resolve()
  assert.equal(attempts, 2)
})
