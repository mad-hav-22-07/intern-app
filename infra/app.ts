import { App, Tags } from 'aws-cdk-lib'
import { AppStack } from './app-stack'
import { DataStack } from './data-stack'
import { DomainStack } from './domain-stack'
import { APP, DATA, DOMAIN, PERMISSIONS, PermissionsStack } from './permissions-stack'
import { COPIES, MOVED, REGION } from './settings'

const app = new App()
const env = { account: process.env.CDK_DEFAULT_ACCOUNT, region: REGION }
// Only `npm run bootstrap` gives this. It works before the API is built, and a release never touches the limits.
const othersNetworks: string | undefined = app.node.tryGetContext('othersNetworks')
if (othersNetworks === undefined) {
  const data = new DataStack(app, DATA, { env, terminationProtection: true, copies: COPIES })
  // A release gives it once AWS has made the certificate. Until then the site has only the function's address.
  const certificate: string | undefined = app.node.tryGetContext('certificate')
  new AppStack(app, APP, { env, data, copies: COPIES, certificate, moved: MOVED })
  new DomainStack(app, DOMAIN, { env })
} else {
  new PermissionsStack(app, PERMISSIONS, { env, othersNetworks: othersNetworks.split(',').filter(Boolean) })
}
Tags.of(app).add('project', 'internapp')
