import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { expect, test } from 'vitest'

const code = readFileSync('infra/page-address.js', 'utf8')

test.each([
  ['/', '/index.html'],
  ['/forum', '/index.html'],
  ['/forum/7a1c/', '/index.html'],
  ['/blue-book/d.e.-shaw', '/index.html'],
  ['/assetsx', '/index.html'],
  ['/assets/index-B6i7m_74.js', '/assets/index-B6i7m_74.js'],
])('%s is answered with %s', (uri, file) => {
  const event = { request: { method: 'GET', uri, querystring: { q: { value: 'dp' } }, headers: {} } }
  const sent = runInNewContext(`${code}; handler(event)`, { event })
  expect(sent).toMatchObject({ uri: file, querystring: { q: { value: 'dp' } } })
})
