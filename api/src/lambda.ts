import { Readable, type Writable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import awsLambdaFastify from '@fastify/aws-lambda'
import { buildApp } from './app'
import { awsServices } from './config'
import { asUrlEvent, newAddress, type GatewayEvent } from './gateway'
import { openSite, SECURITY_HEADERS, type UrlEvent } from './site'

type Head = { statusCode: number; headers: Record<string, string>; cookies?: string[] }

/** Lambda's own, there before this file is read. */
declare const awslambda: {
  streamifyResponse: (handler: (event: UrlEvent | GatewayEvent, out: Writable, context: Parameters<typeof api>[1]) => Promise<void>) => unknown
  HttpResponseStream: { from: (out: Writable, head: Head) => Writable }
}

const app = await buildApp(await awsServices(), true)
const api = awsLambdaFastify(app, {
  // By default it turns a search with a comma in it into a list, which the contracts refuse.
  parseCommaSeparatedQueryParams: false,
  payloadAsStream: true,
})
const site = openSite(new URL('./site/', import.meta.url), process.env.COGNITO_CLIENT_ID!)
/** Set once the site's own address works. Pages opened at the function's address then go there. */
const movedTo = process.env.MOVED_TO
await app.ready()

/** About Fastify's own connection, which ends here. Lambda sends the reply on in pieces, whatever its length. */
const NOT_OURS = ['connection', 'content-length', 'keep-alive', 'transfer-encoding']

async function answer(given: UrlEvent | GatewayEvent, context: Parameters<typeof api>[1]): Promise<Head & { body: Readable }> {
  const event = asUrlEvent(given)
  if (!/^\/api(\/|$)/.test(event.rawPath)) {
    const location = movedTo && given === event ? newAddress(event, movedTo) : undefined
    // Not a lasting redirect: browsers would keep that after we had gone back.
    if (location) return { statusCode: 302, headers: { location, 'cache-control': 'no-store' }, body: Readable.from('') }
    const { body, ...head } = site(event)
    return { ...head, body: Readable.from(body) }
  }
  const { meta, stream } = await api(event, context)
  const headers = Object.fromEntries(Object.entries(meta.headers).filter(([name]) => !NOT_OURS.includes(name)))
  return { statusCode: meta.statusCode, headers: headers as Record<string, string>, cookies: meta.cookies, body: stream }
}

export const handler = awslambda.streamifyResponse(async (event, out, context) => {
  const { body, headers, ...head } = await answer(event, context)
  // Lambda sends the status and headers with the first write, so an empty body has to be written too.
  await pipeline(body, awslambda.HttpResponseStream.from(out, { ...head, headers: { ...headers, ...SECURITY_HEADERS } }))
})
