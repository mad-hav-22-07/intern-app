import { expect, test } from 'vitest'
import { COMPANIES } from '../../../api/data/bluebook'
import { metaFor } from '../companyMeta'
import { FINDINGS, WRITE_UPS } from '.'

const names = new Set(COMPANIES.map((c) => c.name))

test('every company is named as the Blue Book prints it', () => {
  const used = [...WRITE_UPS, ...FINDINGS].flatMap((x) => x.companies)
  expect(used.filter((name) => !names.has(name))).toEqual([])
})

test('a company has one name, with or without its "Pvt Ltd"', () => {
  const short = (name: string) => name.replace(/( (Pvt\.?|Private|Limited|Ltd\.?|LLP|LP))+$/, '')
  expect([...names].filter((name) => short(name) !== name && names.has(short(name)))).toEqual([])
})

test('every page is secure, listed once, and says what it is', () => {
  const urls = WRITE_UPS.map((w) => w.url)
  expect(urls.filter((url) => !url.startsWith('https://'))).toEqual([])
  expect(urls.filter((url, i) => urls.indexOf(url) !== i)).toEqual([])
  expect(WRITE_UPS.filter((w) => !w.title || !w.source || !w.learn || !w.roles.length)).toEqual([])
  expect(WRITE_UPS.filter((w) => w.date !== undefined && !/^20\d\d(-(0[1-9]|1[0-2]))?$/.test(w.date))).toEqual([])
})

test('only a page about a company can be by that company', () => {
  expect(WRITE_UPS.filter((w) => w.official && !w.companies.length)).toEqual([])
})

test('every finding names a company and links only to listed pages', () => {
  const byUrl = new Map(WRITE_UPS.map((w) => [w.url, w]))
  expect(FINDINGS.filter((f) => !f.companies.length || !f.sources.length)).toEqual([])
  expect(FINDINGS.flatMap((f) => f.sources).filter((url) => !byUrl.has(url))).toEqual([])
  // "The company says" needs a page the company published.
  const official = FINDINGS.filter((f) => f.from === 'company')
  expect(official.filter((f) => !f.sources.every((url) => byUrl.get(url)!.official))).toEqual([])
})

test('"Several students say" rests on two pages about that firm, or about firms in general', () => {
  const firm = (name: string) => name.split(' ')[0]
  const byUrl = new Map(WRITE_UPS.map((w) => [w.url, w]))
  const claims = FINDINGS.filter((f) => f.from === 'students').flatMap((f) => f.companies.map((company) => ({ f, company })))
  const thin = claims.filter(({ f, company }) => {
    const about = f.sources.map((url) => byUrl.get(url)!.companies)
    return about.filter((names) => !names.length || names.some((n) => firm(n) === firm(company))).length < 2
  })
  expect(thin.map(({ f, company }) => `${company}: ${f.text}`)).toEqual([])
})

test('no company page has two links with the same title', () => {
  const shown = WRITE_UPS.flatMap((w) => w.companies.map((company) => `${company}: ${w.title}`))
  expect(shown.filter((x, i) => shown.indexOf(x) !== i)).toEqual([])
})

test('a company page never shows one address under both Links and the write-ups', () => {
  const own = [...names].flatMap((name) => (metaFor(name)?.links ?? []).map((l) => ({ name, url: l.url })))
  const twice = own.filter(({ name, url }) => WRITE_UPS.some((w) => w.companies.includes(name) && w.url === url))
  expect(twice).toEqual([])
})
