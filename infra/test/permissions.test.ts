import { App, Tags } from 'aws-cdk-lib'
import { Template } from 'aws-cdk-lib/assertions'
import { describe, expect, test } from 'vitest'
import { AppStack } from '../app-stack'
import { DataStack } from '../data-stack'
import { DomainStack } from '../domain-stack'
import { APP, DATA, DEPLOY_POLICIES, DOMAIN, FUNCTION_LIMIT, GATEWAY, NEVER, PERMISSIONS, PermissionsStack } from '../permissions-stack'
import { COPIES, REGION, SITE_HOST } from '../settings'

/* Works out AWS's yes or no from the policies themselves, for everything a deploy does. */

const ACCOUNT = '000000000000'
const app = new App()
const env = { account: ACCOUNT, region: REGION }
const permissionsStack = new PermissionsStack(app, PERMISSIONS, { env, othersNetworks: ['vpc-shop', 'vpc-blog'] })
const data = new DataStack(app, DATA, { env, copies: COPIES })
const certificate = `arn:aws:acm:${REGION}:${ACCOUNT}:certificate/1`
const ours = [data, new AppStack(app, APP, { env, data, copies: COPIES, certificate }), new DomainStack(app, DOMAIN, { env })]
Tags.of(app).add('project', 'internapp')
const permissions = Template.fromStack(permissionsStack)
const templates = ours.map((stack) => Template.fromStack(stack))

type Statement = {
  Effect: 'Allow' | 'Deny'
  Action: string | string[]
  Resource?: string | string[]
  NotResource?: string | string[]
  Condition?: Record<string, Record<string, unknown>>
}
const policy = (name: string): Statement[] => {
  const [found] = Object.values(permissions.findResources('AWS::IAM::ManagedPolicy', { Properties: { ManagedPolicyName: name } }))
  return found.Properties.PolicyDocument.Statement
}
const LIMIT = `arn:aws:iam::${ACCOUNT}:policy/${FUNCTION_LIMIT}`
const deploy = DEPLOY_POLICIES.flatMap(policy)
const limit = policy(FUNCTION_LIMIT)

const fits = (pattern: string, value: string) =>
  new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`).test(value)

type Facts = Record<string, string | undefined>
function holds(condition: Statement['Condition'], facts: Facts) {
  return Object.entries(condition ?? {}).every(([operator, wanted]) =>
    Object.entries(wanted).every(([key, value]) => {
      expect(['StringEquals', 'StringEqualsIfExists', 'ArnEquals', 'ForAllValues:StringEquals']).toContain(operator)
      if (facts[key] === undefined) return operator === 'StringEqualsIfExists' || operator === 'ForAllValues:StringEquals'
      // The only reference in a condition is the limit's own address.
      const allowed = [value].flat().map((v) => (typeof v === 'string' ? v : LIMIT))
      return allowed.includes(facts[key])
    }),
  )
}
const matches = (s: Statement, action: string, resource: string, facts: Facts) =>
  [s.Action].flat().some((a) => fits(a, action)) &&
  (s.NotResource
    ? ![s.NotResource].flat().some((r) => fits(r, resource))
    : [s.Resource!].flat().some((r) => fits(r, resource))) &&
  holds(s.Condition, facts)
const refuses = (statements: Statement[], action: string, resource: string, facts: Facts = {}) =>
  statements.some((s) => s.Effect === 'Deny' && matches(s, action, resource, facts))
const allows = (statements: Statement[], action: string, resource: string, facts: Facts = {}) =>
  statements.some((s) => s.Effect === 'Allow' && matches(s, action, resource, facts)) &&
  !refuses(statements, action, resource, facts)

const at = (service: string, resource: string) => `arn:aws:${service}:${REGION}:${ACCOUNT}:${resource}`
const global = (service: string, resource: string) => `arn:aws:${service}::${ACCOUNT}:${resource}`
const gateway = (path: string) => `arn:aws:apigateway:${REGION}::/${path}`
/** A thing inside our API, and the same in another project's. AWS counts the API's tags as its own. */
const inApi = (path = ''): [string, string] => [gateway(`restapis/a1${path}`), gateway(`restapis/b2${path}`)]

/** Nothing on it yet, and our tag in the request. */
const NEW: Facts = { 'aws:RequestTag/project': 'internapp', 'iam:PermissionsBoundary': LIMIT }
const OURS: Facts = { 'aws:ResourceTag/project': 'internapp', 'iam:PermissionsBoundary': LIMIT }
const ANOTHERS: Facts = { 'aws:ResourceTag/project': 'shop' }

type Need = {
  /** What CloudFormation names it, and the same thing in another project. */
  on: [ours: string, anothers: string]
  /** To make it, before or while it gets its tag. */
  create: string
  /** To change it, undo it and delete it. */
  later: string
  /** To look, where AWS has no limit or needs none. */
  read?: string
}

/**
 * The permissions in the `handlers` of each type's CloudFormation schema that our settings lead to.
 * https://docs.aws.amazon.com/cloudformation-cli/latest/userguide/resource-type-schemas.html
 */
const NEEDS: Record<string, Need> = {
  'AWS::EC2::VPC': {
    on: [at('ec2', 'vpc/vpc-1'), at('ec2', 'vpc/vpc-2')],
    create: 'ec2:CreateVpc ec2:CreateTags ec2:ModifyVpcAttribute',
    later: 'ec2:ModifyVpcAttribute ec2:CreateTags ec2:DeleteTags ec2:DeleteVpc',
    read: 'ec2:DescribeVpcs ec2:DescribeVpcAttribute ec2:DescribeNetworkAcls ec2:DescribeSecurityGroups',
  },
  'AWS::EC2::Subnet': {
    on: [at('ec2', 'subnet/subnet-1'), at('ec2', 'subnet/subnet-2')],
    create: 'ec2:CreateSubnet ec2:CreateTags ec2:ModifySubnetAttribute',
    later: 'ec2:ModifySubnetAttribute ec2:CreateTags ec2:DeleteTags ec2:DeleteSubnet',
    read: 'ec2:DescribeSubnets ec2:DescribeNetworkAcls',
  },
  'AWS::EC2::RouteTable': {
    on: [at('ec2', 'route-table/rtb-1'), at('ec2', 'route-table/rtb-2')],
    create: 'ec2:CreateRouteTable ec2:CreateTags',
    later: 'ec2:CreateTags ec2:DeleteTags ec2:DeleteRouteTable',
    read: 'ec2:DescribeRouteTables',
  },
  'AWS::EC2::SubnetRouteTableAssociation': {
    on: [at('ec2', 'route-table/rtb-1'), at('ec2', 'route-table/rtb-2')],
    create: '',
    later: 'ec2:AssociateRouteTable ec2:ReplaceRouteTableAssociation ec2:DisassociateRouteTable',
    read: 'ec2:DescribeSubnets ec2:DescribeRouteTables',
  },
  'AWS::EC2::SecurityGroup': {
    on: [at('ec2', 'security-group/sg-1'), at('ec2', 'security-group/sg-2')],
    create: 'ec2:CreateSecurityGroup ec2:CreateTags ec2:RevokeSecurityGroupEgress ec2:AuthorizeSecurityGroupEgress',
    later:
      'ec2:AuthorizeSecurityGroupIngress ec2:RevokeSecurityGroupIngress ec2:UpdateSecurityGroupRuleDescriptionsEgress ' +
      'ec2:CreateTags ec2:DeleteTags ec2:DeleteSecurityGroup',
    read: 'ec2:DescribeSecurityGroups ec2:DescribeInstances',
  },
  'AWS::RDS::DBSubnetGroup': {
    on: [at('rds', `subgrp:${DATA}-databasesubnets-x`), at('rds', 'subgrp:shop')],
    create: 'rds:CreateDBSubnetGroup rds:AddTagsToResource',
    later: 'rds:ModifyDBSubnetGroup rds:AddTagsToResource rds:RemoveTagsFromResource rds:DeleteDBSubnetGroup',
    read: 'rds:DescribeDBSubnetGroups rds:ListTagsForResource',
  },
  'AWS::RDS::DBCluster': {
    on: [at('rds', `cluster:${DATA}-database-x`), at('rds', 'cluster:shop')],
    create: 'rds:CreateDBCluster rds:AddTagsToResource rds:EnableHttpEndpoint rds:ModifyDBCluster',
    later:
      'rds:ModifyDBCluster rds:EnableHttpEndpoint rds:DisableHttpEndpoint rds:AddTagsToResource ' +
      'rds:RemoveTagsFromResource rds:CreateDBClusterSnapshot rds:DeleteDBCluster',
    read: 'rds:DescribeDBClusters rds:DescribeEvents rds:DescribeGlobalClusters rds:DescribeDBClusterSnapshots',
  },
  'AWS::RDS::DBInstance': {
    on: [at('rds', `db:${DATA}-databasewriter-x`), at('rds', 'db:shop')],
    create: 'rds:CreateDBInstance rds:AddTagsToResource',
    later:
      'rds:ModifyDBInstance rds:RebootDBInstance rds:AddTagsToResource rds:RemoveTagsFromResource rds:DeleteDBInstance',
    read:
      'rds:DescribeDBInstances rds:DescribeDBEngineVersions rds:DescribeDBParameterGroups ec2:DescribeAccountAttributes ' +
      'ec2:DescribeAvailabilityZones ec2:DescribeInternetGateways ec2:DescribeVpcAttribute kms:DescribeKey',
  },
  'AWS::SecretsManager::Secret': {
    on: [at('secretsmanager', 'secret:internappClaudeKey-x-y'), at('secretsmanager', 'secret:shop-x')],
    create: 'secretsmanager:CreateSecret secretsmanager:TagResource secretsmanager:DescribeSecret',
    later:
      'secretsmanager:UpdateSecret secretsmanager:GetSecretValue secretsmanager:TagResource ' +
      'secretsmanager:UntagResource secretsmanager:DeleteSecret',
    read: 'secretsmanager:GetRandomPassword',
  },
  'AWS::SecretsManager::SecretTargetAttachment': {
    on: [at('secretsmanager', 'secret:internappdataDatabaseSecret-x-y'), at('secretsmanager', 'secret:shop-x')],
    create: '',
    later: 'secretsmanager:GetSecretValue secretsmanager:PutSecretValue',
    read: 'rds:DescribeDBInstances rds:DescribeDBClusters',
  },
  'AWS::DynamoDB::GlobalTable': {
    on: [at('dynamodb', `table/${DATA}-SignUps-x`), at('dynamodb', 'table/shop')],
    create: 'dynamodb:CreateTable dynamodb:TagResource dynamodb:DescribeTable dynamodb:UpdateTimeToLive',
    later:
      'dynamodb:UpdateTable dynamodb:UpdateContinuousBackups dynamodb:DescribeTimeToLive dynamodb:ListTagsOfResource ' +
      'dynamodb:UntagResource dynamodb:GetResourcePolicy dynamodb:DeleteTable',
    read: 'application-autoscaling:DescribeScalableTargets cloudwatch:PutMetricData kms:DescribeKey dynamodb:ListTables',
  },
  'AWS::Logs::LogGroup': {
    on: [at('logs', `log-group:${APP}-ApiLogs-x`), at('logs', 'log-group:shop')],
    create: 'logs:CreateLogGroup logs:TagResource logs:PutRetentionPolicy',
    later:
      'logs:PutRetentionPolicy logs:DeleteRetentionPolicy logs:GetDataProtectionPolicy logs:TagResource ' +
      'logs:UntagResource logs:ListTagsForResource logs:DeleteLogGroup',
    read: 'logs:DescribeLogGroups logs:DescribeIndexPolicies logs:DescribeResourcePolicies',
  },
  'AWS::IAM::Role': {
    on: [global('iam', `role/${APP}-ApiRole-x`), global('iam', 'role/shop')],
    create: 'iam:CreateRole iam:TagRole iam:GetRole',
    later:
      'iam:UpdateRole iam:UpdateRoleDescription iam:UpdateAssumeRolePolicy iam:PutRolePermissionsBoundary iam:TagRole ' +
      'iam:UntagRole iam:ListRolePolicies iam:ListAttachedRolePolicies iam:DetachRolePolicy iam:DeleteRole',
  },
  'AWS::IAM::Policy': {
    on: [global('iam', `role/${APP}-ApiRole-x`), global('iam', 'role/shop')],
    create: '',
    later: 'iam:PutRolePolicy iam:GetRolePolicy iam:DeleteRolePolicy',
  },
  'AWS::Lambda::Function': {
    on: [at('lambda', `function:${APP}-Api-x`), at('lambda', 'function:shop')],
    create: 'lambda:CreateFunction lambda:TagResource lambda:GetFunction lambda:PutFunctionConcurrency',
    later:
      'lambda:UpdateFunctionCode lambda:UpdateFunctionConfiguration lambda:PutFunctionConcurrency lambda:DeleteFunctionConcurrency ' +
      'lambda:GetRuntimeManagementConfig lambda:PutRuntimeManagementConfig lambda:GetFunctionCodeSigningConfig ' +
      'lambda:GetFunctionRecursionConfig lambda:PutFunctionRecursionConfig lambda:ListTags lambda:UntagResource lambda:DeleteFunction',
    read: 'ec2:DescribeNetworkInterfaces',
  },
  'AWS::Lambda::Permission': {
    on: [at('lambda', `function:${APP}-Api-x`), at('lambda', 'function:shop')],
    create: '',
    later: 'lambda:AddPermission lambda:GetPolicy lambda:RemovePermission',
  },
  'AWS::Lambda::Url': {
    on: [at('lambda', `function:${APP}-Api-x`), at('lambda', 'function:shop')],
    create: '',
    later:
      'lambda:CreateFunctionUrlConfig lambda:GetFunctionUrlConfig lambda:UpdateFunctionUrlConfig lambda:DeleteFunctionUrlConfig',
  },
  'AWS::Cognito::UserPool': {
    on: [at('cognito-idp', 'userpool/one'), at('cognito-idp', 'userpool/two')],
    create: 'cognito-idp:TagResource',
    later:
      'cognito-idp:DescribeUserPool cognito-idp:GetUserPoolMfaConfig cognito-idp:SetUserPoolMfaConfig cognito-idp:UpdateUserPool ' +
      'cognito-idp:AddCustomAttributes cognito-idp:ListTagsForResource cognito-idp:UntagResource cognito-idp:DeleteUserPool',
    read: 'cognito-idp:CreateUserPool',
  },
  'AWS::Cognito::UserPoolClient': {
    on: [at('cognito-idp', 'userpool/one'), at('cognito-idp', 'userpool/two')],
    create: '',
    later:
      'cognito-idp:CreateUserPoolClient cognito-idp:DescribeUserPoolClient cognito-idp:ListUserPoolClientSecrets ' +
      'cognito-idp:UpdateUserPoolClient cognito-idp:DeleteUserPoolClient',
  },
  'AWS::CertificateManager::Certificate': {
    on: [at('acm', 'certificate/1'), at('acm', 'certificate/2')],
    create: 'acm:AddTagsToCertificate acm:DescribeCertificate',
    later:
      'acm:DescribeCertificate acm:ListTagsForCertificate acm:AddTagsToCertificate acm:RemoveTagsFromCertificate ' +
      'acm:UpdateCertificateOptions acm:DeleteCertificate',
    read: 'acm:RequestCertificate',
  },
  // The schemas name every kind of request for each. These are the ones that API Gateway's own list has for them.
  'AWS::ApiGateway::RestApi': {
    on: inApi(),
    create: '',
    later: 'apigateway:PATCH apigateway:PUT apigateway:DELETE',
  },
  'AWS::ApiGateway::Resource': {
    on: inApi('/resources/r1'),
    create: '',
    later: 'apigateway:POST apigateway:PATCH apigateway:DELETE',
  },
  'AWS::ApiGateway::Method': {
    on: inApi('/resources/r1/methods/ANY/integration'),
    create: '',
    later: 'apigateway:PUT apigateway:PATCH apigateway:DELETE',
  },
  'AWS::ApiGateway::GatewayResponse': {
    on: inApi('/gatewayresponses/DEFAULT_5XX'),
    create: '',
    later: 'apigateway:PUT apigateway:PATCH apigateway:DELETE',
  },
  'AWS::ApiGateway::Deployment': {
    on: inApi('/deployments'),
    create: '',
    later: 'apigateway:POST apigateway:PATCH apigateway:DELETE',
  },
  'AWS::ApiGateway::Stage': {
    on: inApi('/stages/live'),
    create: '',
    later: 'apigateway:POST apigateway:PATCH apigateway:DELETE',
  },
  'AWS::ApiGateway::DomainName': {
    on: [gateway(`domainnames/${SITE_HOST}`), gateway('domainnames/shop.example')],
    create: 'apigateway:GET',
    later: 'apigateway:GET apigateway:PATCH apigateway:DELETE',
  },
  'AWS::ApiGateway::BasePathMapping': {
    on: [gateway(`domainnames/${SITE_HOST}/basepathmappings/(none)`), gateway('domainnames/shop.example/basepathmappings/(none)')],
    create: 'apigateway:POST',
    later: 'apigateway:GET apigateway:PATCH apigateway:DELETE',
  },
  // From here on: not in our stacks now, but the public launch will put CloudFront in front.
  'AWS::S3::Bucket': {
    on: [`arn:aws:s3:::${APP}-files-x`, 'arn:aws:s3:::shop'],
    create: 's3:CreateBucket s3:PutBucketTagging s3:TagResource s3:PutEncryptionConfiguration s3:PutBucketPublicAccessBlock',
    later:
      's3:ListBucket s3:GetBucketPublicAccessBlock s3:GetEncryptionConfiguration s3:GetLifecycleConfiguration ' +
      's3:GetBucketTagging s3:GetReplicationConfiguration s3:ListTagsForResource s3:UntagResource s3:DeleteBucket',
  },
  'AWS::S3::BucketPolicy': {
    on: [`arn:aws:s3:::${APP}-files-x`, 'arn:aws:s3:::shop'],
    create: '',
    later: 's3:GetBucketPolicy s3:PutBucketPolicy s3:DeleteBucketPolicy',
  },
  'AWS::CloudFront::Function': {
    on: [global('cloudfront', 'function/internapp-page-address'), global('cloudfront', 'function/shop')],
    create: 'cloudfront:TagResource',
    later: 'cloudfront:PublishFunction cloudfront:UpdateFunction cloudfront:UntagResource cloudfront:DeleteFunction',
    read: 'cloudfront:CreateFunction cloudfront:DescribeFunction cloudfront:GetFunction',
  },
  'AWS::CloudFront::Distribution': {
    on: [global('cloudfront', 'distribution/E1'), global('cloudfront', 'distribution/E2')],
    create: 'cloudfront:TagResource',
    later: 'cloudfront:UpdateDistribution cloudfront:TagResource cloudfront:UntagResource cloudfront:DeleteDistribution',
    read: 'cloudfront:CreateDistribution cloudfront:GetDistribution cloudfront:GetDistributionConfig cloudfront:ListTagsForResource',
  },
  // AWS can't limit these two. The README says so.
  'AWS::CloudFront::OriginAccessControl': {
    on: [global('cloudfront', 'origin-access-control/E1'), ''],
    create: '',
    later: 'cloudfront:UpdateOriginAccessControl cloudfront:GetOriginAccessControl cloudfront:DeleteOriginAccessControl',
    read: 'cloudfront:CreateOriginAccessControl',
  },
  'AWS::CloudFront::ResponseHeadersPolicy': {
    on: [global('cloudfront', 'response-headers-policy/1'), ''],
    create: '',
    later: 'cloudfront:UpdateResponseHeadersPolicy cloudfront:GetResponseHeadersPolicy cloudfront:DeleteResponseHeadersPolicy',
    read: 'cloudfront:CreateResponseHeadersPolicy',
  },
}
const words = (list = '') => list.split(' ').filter(Boolean)

test('every kind of thing in our stacks is in the list below, so a new kind can’t be forgotten', () => {
  const used = templates.flatMap((t) => Object.values(t.toJSON().Resources as Record<string, { Type: string }>).map((r) => r.Type))
  expect(Object.keys(NEEDS)).toEqual(expect.arrayContaining([...new Set(used)]))
})

describe.each(Object.entries(NEEDS))('CloudFormation and %s', (_type, { on: [mine, anothers], create, later, read }) => {
  test('it can make, change, undo and delete ours', () => {
    const refused = [
      ...words(create).filter((action) => !allows(deploy, action, mine, NEW)),
      ...words(later).filter((action) => !allows(deploy, action, mine, OURS)),
      ...words(read).filter((action) => !allows(deploy, action, '*')),
    ]
    expect(refused).toEqual([])
  })

  test.runIf(anothers)("it can't change or delete another project's", () => {
    const tagged = [...words(create), ...words(later)].filter((action) => allows(deploy, action, anothers, { ...NEW, ...ANOTHERS }))
    expect(tagged).toEqual([])
    const removes = words(later).filter((action) => /Delete|Disassociate/.test(action))
    expect(removes.filter((action) => allows(deploy, action, anothers))).toEqual([])
  })
})

test('it finds its files, its own version number and its first role from AWS', () => {
  const facts = { 'iam:AWSServiceName': 'rds.amazonaws.com' }
  expect(allows(deploy, 's3:GetObject', `arn:aws:s3:::cdk-internapp-assets-${ACCOUNT}-${REGION}/a.zip`)).toBe(true)
  expect(allows(deploy, 'ssm:GetParameters', at('ssm', 'parameter/cdk-bootstrap/internapp/version'))).toBe(true)
  const linked = global('iam', 'role/aws-service-role/rds.amazonaws.com/AWSServiceRoleForRDS')
  expect(allows(deploy, 'iam:CreateServiceLinkedRole', linked, facts)).toBe(true)
  const forGateway = global('iam', 'role/aws-service-role/ops.apigateway.amazonaws.com/AWSServiceRoleForAPIGateway')
  expect(allows(deploy, 'iam:CreateServiceLinkedRole', forGateway, { 'iam:AWSServiceName': 'ops.apigateway.amazonaws.com' })).toBe(true)
  expect(allows(deploy, 'iam:PassRole', NEEDS['AWS::IAM::Role'].on[0], { 'iam:PassedToService': 'lambda.amazonaws.com' })).toBe(true)
  for (const group of ['cluster-pg:default.aurora-postgresql17', 'pg:default.aurora-postgresql17', 'og:default:aurora-postgresql-17']) {
    expect(allows(deploy, 'rds:CreateDBInstance', at('rds', group))).toBe(true)
  }
})

test('another project’s network can’t be changed, even with no tag on it', () => {
  const inTheirs = { 'ec2:Vpc': at('ec2', 'vpc/vpc-shop') }
  const parts: [string, string][] = [
    ['CreateTags', 'subnet/s'], ['ModifySubnetAttribute', 'subnet/s'], ['CreateSubnet', 'subnet/*'],
    ['AssociateRouteTable', 'route-table/r'], ['CreateTags', 'security-group/g'],
    ['AuthorizeSecurityGroupIngress', 'security-group/g'], ['RevokeSecurityGroupEgress', 'security-group/g'],
  ]
  for (const [action, part] of parts) {
    expect(allows(deploy, `ec2:${action}`, at('ec2', part), { ...NEW, ...inTheirs })).toBe(false)
    expect(allows(deploy, `ec2:${action}`, at('ec2', part), { ...NEW, 'ec2:Vpc': at('ec2', 'vpc/vpc-ours') })).toBe(true)
  }
  for (const action of ['CreateTags', 'ModifyVpcAttribute', 'DeleteVpc', 'CreateSecurityGroup']) {
    expect(allows(deploy, `ec2:${action}`, at('ec2', 'vpc/vpc-blog'), OURS)).toBe(false)
  }
})

test('it can ask for a certificate for our address and for no other', () => {
  const ask = (host: string) => allows(deploy, 'acm:RequestCertificate', '*', { 'acm:DomainNames': host })
  expect([SITE_HOST, 'tensors.in', '*.tensors.in', 'shop.example'].map(ask)).toEqual([true, false, false, false])
})

test('it can make an API with our name, read it, tag it and see that it is gone, and nothing that is shared', () => {
  const name = (value: string) => ({ 'apigateway:Request/ApiName': value })
  expect(allows(deploy, 'apigateway:POST', gateway('restapis'), name(GATEWAY))).toBe(true)
  expect(allows(deploy, 'apigateway:POST', gateway('restapis'), name('shop'))).toBe(false)
  for (const action of ['POST', 'AddCertificateToDomain']) expect(allows(deploy, `apigateway:${action}`, gateway('domainnames'))).toBe(true)
  expect(allows(deploy, 'apigateway:AddCertificateToDomain', gateway('domainnames/shop.example'))).toBe(false)
  expect(allows(deploy, 'apigateway:GET', gateway('restapis/a1'))).toBe(true)
  const tags = gateway('tags/arn%3Aaws%3Aapigateway%3Aap-south-1%3A%3A%2Frestapis%2Fa1')
  expect(allows(deploy, 'apigateway:PUT', tags, NEW)).toBe(true)
  expect(allows(deploy, 'apigateway:PUT', tags, { 'aws:RequestTag/project': 'shop' })).toBe(false)
  const everything: Statement[] = [{ Effect: 'Allow', Action: '*', Resource: '*' }, ...policy(NEVER)]
  for (const path of ['account', 'usageplans', 'apikeys', 'vpclinks', 'apis', 'apis/h1', 'domainnames/shop.example', `domainnames/${SITE_HOST}fo`]) {
    for (const action of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(allows(deploy, `apigateway:${action}`, gateway(path), OURS), path).toBe(false)
      expect(allows(everything, `apigateway:${action}`, gateway(path), OURS), path).toBe(false)
    }
  }
})

test('CloudFormation’s own tags can go on first', () => {
  expect(allows(deploy, 'ec2:CreateTags', at('ec2', 'vpc/vpc-1'))).toBe(true)
  expect(allows(deploy, 'ec2:CreateTags', at('ec2', 'vpc/vpc-1'), ANOTHERS)).toBe(false)
})

test('some things stay refused, whatever else a role is given later', () => {
  const everything: Statement[] = [{ Effect: 'Allow', Action: '*', Resource: '*' }, ...policy(NEVER)]
  const never: [string, string][] = [
    ['ec2:RunInstances', at('ec2', 'instance/*')],
    ['ec2:TerminateInstances', at('ec2', 'instance/i-1')],
    ['ec2:DeleteVpc', at('ec2', 'vpc/vpc-shop')],
    ['rds:DeleteDBInstance', at('rds', 'db:shop')],
    ['rds:ModifyDBCluster', at('rds', 'cluster:shop')],
    ['rds:StopDBInstance', at('rds', 'db:shop')],
    ['s3:DeleteBucket', 'arn:aws:s3:::shop'],
    ['s3:PutObject', 'arn:aws:s3:::shop/photo.jpg'],
    ['lambda:UpdateFunctionCode', at('lambda', 'function:shop')],
    ['dynamodb:DeleteTable', at('dynamodb', 'table/shop')],
    ['secretsmanager:GetSecretValue', at('secretsmanager', 'secret:shop-x')],
    ['iam:AttachRolePolicy', global('iam', `role/${APP}-ApiRole-x`)],
    ['iam:CreateAccessKey', global('iam', 'user/someone')],
    ['cloudformation:DeleteStack', at('cloudformation', 'stack/shop/1')],
    // Nor its own limits.
    ['cloudformation:UpdateStack', at('cloudformation', `stack/${PERMISSIONS}/1`)],
    ['iam:CreatePolicyVersion', LIMIT],
  ]
  expect(never.filter(([action, resource]) => allows(everything, action, resource)).map(([action]) => action)).toEqual([])
  for (const stack of [DATA, APP, DOMAIN]) {
    for (const action of ['CreateChangeSet', 'ExecuteChangeSet', 'DeleteChangeSet', 'DeleteStack', 'UpdateTerminationProtection']) {
      expect(allows(everything, `cloudformation:${action}`, at('cloudformation', `stack/${stack}/1`))).toBe(true)
    }
  }
})

test('no name is so long that CloudFormation would cut our stack’s name off', () => {
  templates.forEach((template, i) => {
    for (const [id, { Type }] of Object.entries(template.toJSON().Resources as Record<string, { Type: string }>)) {
      // A final backup adds "Snapshot-", and a random end is 13 long. 63 is the shortest limit AWS has.
      if (/^AWS::(RDS|S3::Bucket$|IAM::Role|Lambda::Function|DynamoDB)/.test(Type)) {
        expect(`${ours[i].stackName}-Snapshot-${id}`.length + 13, id).toBeLessThanOrEqual(63)
      }
    }
  })
})

test('it can start no server, and give nobody more rights', () => {
  const role = NEEDS['AWS::IAM::Role'].on[0]
  const tries: [string, string, Facts?][] = [
    ['ec2:RunInstances', at('ec2', 'instance/*')],
    ['ec2:StopInstances', at('ec2', 'instance/i-1'), OURS],
    ['ec2:TerminateInstances', at('ec2', 'instance/i-1'), OURS],
    ['ec2:CreateTags', at('ec2', 'instance/i-1'), NEW],
    ['s3:DeleteObject', 'arn:aws:s3:::shop/photo.jpg'],
    ['iam:CreateUser', global('iam', 'user/internapp-data-x')],
    ['iam:CreateAccessKey', global('iam', 'user/internapp-admin')],
    ['iam:CreateRole', role],
    ['iam:PutRolePolicy', role],
    ['iam:CreateRole', role, { 'iam:PermissionsBoundary': 'arn:aws:iam::aws:policy/AdministratorAccess' }],
    ['iam:AttachRolePolicy', role, OURS],
    ['iam:DeleteRolePermissionsBoundary', role, OURS],
    ['iam:PutRolePolicy', global('iam', `role/cdk-internapp-cfn-exec-role-${ACCOUNT}-${REGION}`), OURS],
    ['iam:CreatePolicyVersion', LIMIT],
    ['iam:PassRole', role, { 'iam:PassedToService': 'ec2.amazonaws.com' }],
    ['cloudformation:DeleteStack', at('cloudformation', 'stack/shop/1')],
    ['sts:AssumeRole', global('iam', 'role/shop')],
  ]
  expect(tries.filter(([action, resource, facts]) => allows(deploy, action, resource, facts)).map(([action]) => action)).toEqual([])
})

test("the functions' own rights fit inside their limit, which allows nothing outside ours", () => {
  expect(allows(limit, 'kms:Decrypt', at('kms', 'key/1'))).toBe(true)
  const samples: Record<string, string> = {
    logs: at('logs', `log-group:${APP}-ApiLogs-x:*`),
    'rds-data': NEEDS['AWS::RDS::DBCluster'].on[0],
    secretsmanager: NEEDS['AWS::SecretsManager::Secret'].on[0],
    dynamodb: NEEDS['AWS::DynamoDB::GlobalTable'].on[0],
    cloudwatch: '*',
  }
  const used = templates
    .flatMap((t) => Object.values(t.findResources('AWS::IAM::Policy')))
    .flatMap((p) => p.Properties.PolicyDocument.Statement as Statement[])
    .flatMap((s) => [s.Action].flat())
  expect(used.length).toBeGreaterThan(8)
  expect(used.filter((action) => !allows(limit, action, samples[action.split(':')[0]]))).toEqual([])
  for (const type of ['AWS::RDS::DBCluster', 'AWS::SecretsManager::Secret', 'AWS::DynamoDB::GlobalTable', 'AWS::Logs::LogGroup']) {
    expect(used.filter((action) => action !== 'cloudwatch:GetMetricData' && allows(limit, action, NEEDS[type].on[1]))).toEqual([])
  }
  for (const template of templates) {
    for (const role of Object.values(template.findResources('AWS::IAM::Role'))) {
      expect(JSON.stringify(role.Properties.PermissionsBoundary)).toContain(`${ACCOUNT}:policy/${FUNCTION_LIMIT}`)
    }
  }
})

test('the limits are made with the sign-in of whoever runs it, since CDK’s roles aren’t there yet and may not change them', () => {
  const { assumeRoleArn, cloudFormationExecutionRoleArn, stackTemplateAssetObjectUrl } = app.synth().getStackByName(PERMISSIONS)
  expect({ assumeRoleArn, cloudFormationExecutionRoleArn, stackTemplateAssetObjectUrl }).toEqual({})
})

test('each policy is short enough for AWS', () => {
  for (const name of [FUNCTION_LIMIT, ...DEPLOY_POLICIES]) expect(JSON.stringify(policy(name)).length).toBeLessThan(6000)
})
