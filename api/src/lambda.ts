import awsLambdaFastify from '@fastify/aws-lambda'
import { buildApp } from './app'
import { awsServices } from './config'

const app = await buildApp(await awsServices(), true)
export const handler = awsLambdaFastify(app)
await app.ready()
