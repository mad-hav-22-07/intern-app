import { readdirSync, readFileSync } from 'node:fs'
import { extname } from 'node:path'
import { CONTENT_SECURITY_POLICY } from '../../infra/content-security-policy'

/** What we read of a request to the function's address. */
export type UrlEvent = {
  version: string
  rawPath: string
  rawQueryString: string
  queryStringParameters?: Record<string, string>
  headers: Record<string, string>
  body?: string
  isBase64Encoded: boolean
  requestContext: { requestId: string; http: { method: string; sourceIp: string } }
}

type SiteReply = { statusCode: number; headers: Record<string, string>; body: string | Buffer }

/** On every answer of the live site, from the API too. */
export const SECURITY_HEADERS = {
  'content-security-policy': CONTENT_SECURITY_POLICY,
  'strict-transport-security': 'max-age=31536000',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
}

/** Every kind of file the site has. The build stops at one that isn't here. */
export const TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  // The browser compiles it while it downloads, but only under this type.
  '.wasm': 'application/wasm',
  '.zip': 'application/zip',
}

/** One folder each, filled by `scripts/build-site.mts`. `identity` holds what is compressed already. */
const CODINGS = ['br', 'gzip', 'identity']
const ASSETS = '/assets/'

const takesBrotli = (accept = '') => accept.split(',').some((one) => /^\s*br\s*(;(?!\s*q=0(\.0*)?\s*$)|$)/i.test(one))

/** Answers every address outside /api, without Fastify, the database or a line in the log. */
export function openSite(folder: URL, clientId: string) {
  const page = readFileSync(new URL('index.html', folder), 'utf8').replace(
    'name="cognito-client-id" content=""',
    `name="cognito-client-id" content="${clientId}"`,
  )
  // Only names in these lists are ever opened, so no address can lead out of the folder.
  const names = new Map(CODINGS.map((coding) => [coding, new Set(readdirSync(new URL(coding, folder)))]))

  function answer(path: string, accept?: string): SiteReply {
    if (!path.startsWith(ASSETS)) {
      return { statusCode: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' }, body: page }
    }
    const name = path.slice(ASSETS.length)
    // Every browser reads gzip, so there is no larger, uncompressed copy to send.
    const coding = CODINGS.find((c) => names.get(c)!.has(name) && (c !== 'br' || takesBrotli(accept)))
    if (!coding) {
      return { statusCode: 404, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-cache' }, body: 'No such file.' }
    }
    return {
      statusCode: 200,
      headers: {
        'content-type': TYPES[extname(name)],
        'cache-control': 'public, max-age=31536000, immutable',
        ...(coding !== 'identity' && { 'content-encoding': coding, vary: 'accept-encoding' }),
      },
      body: readFileSync(new URL(`${coding}/${name}`, folder)),
    }
  }

  return ({ rawPath, headers, requestContext }: UrlEvent): SiteReply => {
    const { method } = requestContext.http
    if (method !== 'GET' && method !== 'HEAD') return { statusCode: 405, headers: { allow: 'GET, HEAD' }, body: '' }
    const reply = answer(rawPath, headers['accept-encoding'])
    return method === 'HEAD' ? { ...reply, body: '' } : reply
  }
}
