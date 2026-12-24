import awsLambdaFastify from '@fastify/aws-lambda'
import { buildApp } from './app'
import { awsServices } from './config'

const app = await buildApp(await awsServices(), true)
// By default it turns a search with a comma in it into a list, which the contracts refuse.
export const handler = awsLambdaFastify(app, { parseCommaSeparatedQueryParams: false })
await app.ready()
