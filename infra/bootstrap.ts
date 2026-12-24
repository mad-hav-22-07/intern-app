// Once per account: makes the storage and roles CDK deploys with, and limits them to what is ours. Another project's
// setup stays as it is. Safe to run again, and worth it when another project gets a new network in our region.
import { AS_YOU, checkCaller, INFRA, main, read, ROOT, run } from './aws'
import { DEPLOY_POLICIES, NEVER, PERMISSIONS } from './permissions-stack'
import { REGION } from './settings'

const TOOLKIT = 'internapp-toolkit'

type Vpc = { VpcId: string; Tags?: { Key: string; Value: string }[] }

await main(() => {
  const account = checkCaller()
  const policy = (name: string) => `arn:aws:iam::${account}:policy/${name}`
  const { Vpcs } = read<{ Vpcs: Vpc[] }>('ec2', 'describe-vpcs')
  const others = Vpcs.filter((vpc) => !vpc.Tags?.some((tag) => tag.Key === 'project' && tag.Value === 'internapp'))
  const context = `--context=othersNetworks=${others.map((vpc) => vpc.VpcId).join(',')}`

  // First, because CDK's roles are made with these limits on them.
  run('Limiting what a deploy may do', 'npx', ['cdk', 'deploy', PERMISSIONS, '--require-approval=never', context], INFRA)
  run('Making our own CDK setup', 'npx', [
    'cdk',
    'bootstrap',
    `aws://${account}/${REGION}`,
    '--qualifier=internapp',
    `--toolkit-stack-name=${TOOLKIT}`,
    '--tags=project=internapp',
    `--cloudformation-execution-policies=${DEPLOY_POLICIES.map(policy).join(',')}`,
    context,
  ], INFRA)
  run('Keeping deploys away from other stacks', 'aws', [
    'iam',
    'attach-role-policy',
    `--role-name=cdk-internapp-deploy-role-${account}-${REGION}`,
    `--policy-arn=${policy(NEVER)}`,
  ])
  // Last, because AWS can't clear away a failed first try that is protected.
  for (const stack of [PERMISSIONS, TOOLKIT]) {
    run(`Protecting ${stack} from being deleted`, 'aws', [
      'cloudformation',
      'update-termination-protection',
      '--enable-termination-protection',
      `--stack-name=${stack}`,
    ], ROOT, { AWS_PAGER: '' })
  }
  console.log(`\nThe setup is ready. Next: ${AS_YOU}npm run release -- --plan`)
})
