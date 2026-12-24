import { App, Tags } from 'aws-cdk-lib'
import { AppStack } from './app-stack'
import { DataStack } from './data-stack'
import { APP, DATA, PERMISSIONS, PermissionsStack } from './permissions-stack'
import { COPIES, REGION } from './settings'

const app = new App()
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: REGION }
// Only `npm run bootstrap` gives this. It works before the API is built, and a release never touches the limits.
const othersNetworks: string | undefined = app.node.tryGetContext('othersNetworks')
if (othersNetworks === undefined) {
  const data = new DataStack(app, DATA, { env, terminationProtection: true, copies: COPIES })
  new AppStack(app, APP, { env, data, copies: COPIES })
} else {
  new PermissionsStack(app, PERMISSIONS, { env, othersNetworks: othersNetworks.split(',').filter(Boolean) })
}
Tags.of(app).add('project', 'internapp')
