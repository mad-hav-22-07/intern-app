import awsLambdaFastify from '@fastify/aws-lambda'
import { buildApp } from './app'
import { awsServices } from './config'
import { openSite, SECURITY_HEADERS, type UrlEvent } from './site'

const app = await buildApp(await awsServices(), true)
// By default it turns a search with a comma in it into a list, which the contracts refuse.
const api = awsLambdaFastify(app, { parseCommaSeparatedQueryParams: false })
const site = openSite(new URL('./site/', import.meta.url), process.env.COGNITO_CLIENT_ID!)
await app.ready()

export async function handler(event: UrlEvent, context: Parameters<typeof api>[1]) {
  const reply = /^\/api(\/|$)/.test(event.rawPath) ? await api(event, context) : site(event)
  return { ...reply, headers: { ...reply.headers, ...SECURITY_HEADERS } }
}
