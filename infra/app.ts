import { App, Tags } from 'aws-cdk-lib'
import { AppStack } from './app-stack'
import { DataStack } from './data-stack'
import { APP, DATA, PermissionsStack } from './permissions-stack'
import { COPIES, REGION } from './settings'

const app = new App()
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: REGION }
new PermissionsStack(app, 'internapp-permissions', { env })
const data = new DataStack(app, DATA, { env, terminationProtection: true, copies: COPIES })
new AppStack(app, APP, { env, data, copies: COPIES })
Tags.of(app).add('project', 'internapp')
