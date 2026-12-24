// Once per account: makes the storage and roles CDK deploys with. Our own, so another project's stay as they are.
import { checkCaller, INFRA, main, run } from './aws'
import { REGION } from './settings'

await main(() => {
  const account = checkCaller()
  run('Making our own CDK setup', 'npx', [
    'cdk',
    'bootstrap',
    `aws://${account}/${REGION}`,
    '--qualifier=internapp',
    '--toolkit-stack-name=internapp-toolkit',
    '--tags=project=internapp',
    '--termination-protection',
  ], INFRA)
})
