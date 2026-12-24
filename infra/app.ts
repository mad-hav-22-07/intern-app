import { App, Tags } from 'aws-cdk-lib'
import { AppStack } from './app-stack'
import { DataStack } from './data-stack'
import { BEDROCK, COPIES, REGION } from './settings'

const app = new App()
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: REGION }
const data = new DataStack(app, 'internapp-data', { env, terminationProtection: true, copies: COPIES })
new AppStack(app, 'internapp-app', { env, data, copies: COPIES, bedrock: BEDROCK })
Tags.of(app).add('project', 'internapp')
