import { LegacyStackSynthesizer, Stack, type StackProps } from 'aws-cdk-lib'
import { Effect, ManagedPolicy, PolicyStatement } from 'aws-cdk-lib/aws-iam'
import type { Construct } from 'constructs'
import { SITE_HOST } from './settings'

/** The names of our stacks. CloudFormation starts the name of nearly everything it makes with them. */
export const DATA = 'internapp-data'
export const APP = 'internapp-app'
export const DOMAIN = 'internapp-domain'
export const PERMISSIONS = 'internapp-permissions'
/** The name of our API in API Gateway, where names are free to choose. */
export const GATEWAY = 'internapp-app-gateway'

/** The most a function of ours can ever do, whatever its own role says. */
export const FUNCTION_LIMIT = 'internapp-function-limit'
/** What must never happen. AWS lets a "never" win over any permission given later, by us or anyone else. */
export const NEVER = 'internapp-deploy-never'
/** What CloudFormation may do for us. Several, because AWS allows 6,144 characters in each. */
export const DEPLOY_POLICIES = ['internapp-deploy-named', 'internapp-deploy-tagged', NEVER]

type Props = StackProps & {
  /** The ids of the networks that other projects have in our region. `npm run bootstrap` looks them up. */
  othersNetworks: string[]
}

/**
 * Who may do what, made with your own sign-in before anything else. CDK normally gives CloudFormation
 * full control of the account. Here it can only change what has our name or our tag, because other
 * projects live in the same account. Every action comes from the lists AWS publishes per resource type,
 * and `test/permissions.test.ts` goes through them for each type we use.
 *
 * AWS has no names or tags for two CloudFront types, origin access controls and response headers policies,
 * so CloudFormation could change another project's. It also can't tell a thing we just made from another
 * project's that has no `project` tag. For networks the list of the others' closes that gap. For a user pool
 * or a CloudFront site of theirs it stays: a template that names theirs could put our tag on it.
 */
export class PermissionsStack extends Stack {
  constructor(scope: Construct, id: string, { othersNetworks, ...props }: Props) {
    // This one deploys with your own sign-in. The usual ones go through CDK's roles, which aren't there yet.
    super(scope, id, { ...props, synthesizer: new LegacyStackSynthesizer() })
    const limit = this.functionLimit()
    new ManagedPolicy(this, 'DeployNamed', { managedPolicyName: DEPLOY_POLICIES[0], statements: this.named(limit) })
    new ManagedPolicy(this, 'DeployTagged', { managedPolicyName: DEPLOY_POLICIES[1], statements: this.tagged() })
    new ManagedPolicy(this, 'DeployNever', { managedPolicyName: NEVER, statements: this.never(othersNetworks) })
  }

  /** An address in our region and account, such as `rds` and `cluster:internapp-data-*`. */
  private at = (service: string, ...resources: string[]) =>
    resources.map((resource) => `arn:aws:${service}:${this.region}:${this.account}:${resource}`)

  private ours = (service: string, kind: string) => this.at(service, `${kind}${DATA}-*`, `${kind}${APP}-*`)

  /** What we may change freely, because its name can only be ours. */
  private byName = {
    databases: this.at('rds', ...['cluster', 'db', 'subgrp', 'cluster-snapshot'].map((kind) => `${kind}:${DATA}-*`)),
    // AWS's own default settings, which a new database has to name.
    databaseDefaults: this.at('rds', 'cluster-pg:default.*', 'pg:default.*', 'og:default:*'),
    tables: this.at('dynamodb', `table/${DATA}-*`),
    functions: this.ours('lambda', 'function:'),
    logs: this.ours('logs', 'log-group:'),
    // Secrets are named after their place in our code, not after the stack. Both of ours start like this.
    secrets: this.at('secretsmanager', 'secret:internapp*'),
    buckets: [`arn:aws:s3:::${APP}-*`],
  }

  /** What CDK uploads before a deploy. */
  private uploads = `arn:aws:s3:::cdk-internapp-assets-${this.account}-${this.region}`

  private functionLimit() {
    return new ManagedPolicy(this, 'FunctionLimit', {
      managedPolicyName: FUNCTION_LIMIT,
      statements: [
        new PolicyStatement({
          actions: ['logs:CreateLogStream', 'logs:PutLogEvents', 'logs:StartQuery', 'logs:GetQueryResults'],
          resources: this.byName.logs,
        }),
        new PolicyStatement({ actions: ['rds-data:*'], resources: this.at('rds', `cluster:${DATA}-*`) }),
        new PolicyStatement({
          actions: ['secretsmanager:GetSecretValue', 'secretsmanager:DescribeSecret'],
          resources: this.byName.secrets,
        }),
        new PolicyStatement({ actions: ['dynamodb:PutItem', 'dynamodb:UpdateItem'], resources: this.byName.tables }),
        // AWS's own keys let the account's functions open secrets and settings. This limit must not get in the way.
        new PolicyStatement({ actions: ['kms:Decrypt'], resources: this.at('kms', 'key/*') }),
        new PolicyStatement({ actions: ['cloudwatch:GetMetricData'], resources: ['*'] }),
      ],
    })
  }

  /** Things whose name starts with one of our stacks' names, so AWS can limit by name. */
  private named(limit: ManagedPolicy) {
    const roles = [`arn:aws:iam::${this.account}:role/${DATA}-*`, `arn:aws:iam::${this.account}:role/${APP}-*`]
    const { databases, databaseDefaults, tables, functions, logs, secrets, buckets } = this.byName
    return [
      new PolicyStatement({ actions: ['rds:*'], resources: databases }),
      new PolicyStatement({
        actions: ['rds:CreateDBCluster', 'rds:CreateDBInstance', 'rds:ModifyDBCluster', 'rds:ModifyDBInstance'],
        resources: databaseDefaults,
      }),
      new PolicyStatement({ actions: ['dynamodb:*'], resources: tables }),
      new PolicyStatement({ actions: ['lambda:*'], resources: functions }),
      new PolicyStatement({ actions: ['logs:*'], resources: logs }),
      new PolicyStatement({ actions: ['s3:*'], resources: buckets }),
      new PolicyStatement({ actions: ['secretsmanager:*'], resources: secrets }),
      new PolicyStatement({
        actions: [
          'cloudfront:PublishFunction', 'cloudfront:UpdateFunction', 'cloudfront:DeleteFunction',
          'cloudfront:TagResource', 'cloudfront:UntagResource',
        ],
        resources: [`arn:aws:cloudfront::${this.account}:function/internapp-*`],
      }),
      // A role can only be made or given rights with the limit on it, so none can be made that does more.
      new PolicyStatement({
        actions: ['iam:CreateRole', 'iam:PutRolePolicy', 'iam:PutRolePermissionsBoundary'],
        resources: roles,
        conditions: { StringEquals: { 'iam:PermissionsBoundary': limit.managedPolicyArn } },
      }),
      new PolicyStatement({
        actions: [
          'iam:GetRole', 'iam:GetRolePolicy', 'iam:ListRolePolicies', 'iam:ListAttachedRolePolicies', 'iam:ListRoleTags',
          'iam:UpdateRole', 'iam:UpdateRoleDescription', 'iam:UpdateAssumeRolePolicy', 'iam:TagRole', 'iam:UntagRole',
          'iam:DeleteRole', 'iam:DeleteRolePolicy', 'iam:DetachRolePolicy',
        ],
        resources: roles,
      }),
      new PolicyStatement({
        actions: ['iam:PassRole'],
        resources: roles,
        conditions: { StringEquals: { 'iam:PassedToService': 'lambda.amazonaws.com' } },
      }),
      new PolicyStatement({
        // AWS makes its own role for these services the first time an account uses them.
        actions: ['iam:CreateServiceLinkedRole'],
        resources: [`arn:aws:iam::${this.account}:role/aws-service-role/*`],
        conditions: {
          StringEquals: {
            'iam:AWSServiceName': ['rds.amazonaws.com', 'replication.dynamodb.amazonaws.com', 'ops.apigateway.amazonaws.com'],
          },
        },
      }),
      new PolicyStatement({
        // Only while one of these services uses the key for us, on something this policy already allows.
        actions: ['kms:Encrypt', 'kms:Decrypt', 'kms:GenerateDataKey*', 'kms:CreateGrant'],
        resources: this.at('kms', 'key/*'),
        conditions: {
          StringEquals: {
            'kms:ViaService': ['rds', 's3', 'secretsmanager', 'lambda', 'dynamodb'].map(
              (service) => `${service}.${this.region}.amazonaws.com`,
            ),
          },
        },
      }),
      new PolicyStatement({
        actions: ['s3:GetObject', 's3:GetObjectVersion'],
        resources: [`${this.uploads}/*`],
      }),
      new PolicyStatement({
        actions: ['ssm:GetParameters'],
        resources: this.at('ssm', 'parameter/cdk-bootstrap/internapp/version'),
      }),
    ]
  }

  /** API Gateway has one action for each kind of request, and addresses without an account number. */
  private gateway = (...paths: string[]) => paths.map((path) => `arn:aws:apigateway:${this.region}::/${path}`)

  /** Things AWS names with a random id. They are told apart by the tag `project=internapp`. */
  private tagged() {
    const network = this.at('ec2', 'vpc/*', 'subnet/*', 'route-table/*', 'security-group/*')
    const oursOnly = { StringEquals: { 'aws:ResourceTag/project': 'internapp' } }
    const notAnothers = { StringEqualsIfExists: { 'aws:ResourceTag/project': 'internapp' } }
    return [
      new PolicyStatement({
        actions: [
          'ec2:DescribeVpcs', 'ec2:DescribeVpcAttribute', 'ec2:DescribeSubnets', 'ec2:DescribeRouteTables',
          'ec2:DescribeSecurityGroups', 'ec2:DescribeSecurityGroupRules', 'ec2:DescribeNetworkAcls',
          'ec2:DescribeNetworkInterfaces', 'ec2:DescribeInternetGateways', 'ec2:DescribeInstances',
          'ec2:DescribeAvailabilityZones', 'ec2:DescribeAccountAttributes', 'ec2:DescribeVpcEncryptionControls',
          'rds:Describe*', 'rds:ListTagsForResource',
          'logs:DescribeLogGroups', 'logs:DescribeIndexPolicies', 'logs:DescribeResourcePolicies',
          'cloudfront:Get*', 'cloudfront:DescribeFunction', 'cloudfront:ListTagsForResource',
          'dynamodb:ListTables', 'iam:ListRoles', 'application-autoscaling:Describe*', 'kms:DescribeKey',
          'secretsmanager:GetRandomPassword', 'cloudwatch:PutMetricData',
        ],
        resources: ['*'],
      }),
      // A certificate has no address until it exists, so asking for one is limited by the name it is for.
      new PolicyStatement({
        actions: ['acm:RequestCertificate'],
        resources: ['*'],
        conditions: { 'ForAllValues:StringEquals': { 'acm:DomainNames': [SITE_HOST] } },
      }),
      new PolicyStatement({
        actions: ['acm:DescribeCertificate', 'acm:ListTagsForCertificate', 'acm:AddTagsToCertificate'],
        resources: this.at('acm', 'certificate/*'),
        conditions: notAnothers,
      }),
      new PolicyStatement({
        actions: ['acm:DeleteCertificate', 'acm:RemoveTagsFromCertificate', 'acm:UpdateCertificateOptions'],
        resources: this.at('acm', 'certificate/*'),
        conditions: oursOnly,
      }),
      new PolicyStatement({
        actions: ['apigateway:POST'],
        resources: this.gateway('restapis'),
        conditions: { StringEquals: { 'apigateway:Request/ApiName': GATEWAY } },
      }),
      // Everything inside an API has its tags too, as far as permissions go.
      new PolicyStatement({
        actions: ['apigateway:POST', 'apigateway:PUT', 'apigateway:PATCH', 'apigateway:DELETE'],
        resources: this.gateway('restapis/*'),
        conditions: oursOnly,
      }),
      // Without the tag, because CloudFormation also looks whether something it deleted is really gone.
      new PolicyStatement({ actions: ['apigateway:GET'], resources: this.gateway('restapis/*', 'tags/*') }),
      // AWS says the second is only for certificates that visitors show. Some report that a plain address needs it too.
      new PolicyStatement({ actions: ['apigateway:POST', 'apigateway:AddCertificateToDomain'], resources: this.gateway('domainnames') }),
      new PolicyStatement({
        actions: ['apigateway:*'],
        resources: this.gateway(`domainnames/${SITE_HOST}`, `domainnames/${SITE_HOST}/*`),
      }),
      // AWS doesn't let a tag be limited by what it goes on, only by what it says.
      new PolicyStatement({
        actions: ['apigateway:PUT'],
        resources: this.gateway('tags/*'),
        conditions: { StringEqualsIfExists: { 'aws:RequestTag/project': 'internapp' } },
      }),
      new PolicyStatement({
        actions: [
          'cognito-idp:CreateUserPool', 'cloudfront:CreateDistribution', 'cloudfront:CreateFunction',
          // AWS has no names or tags for these two, so changing them can't be limited either.
          'cloudfront:CreateOriginAccessControl', 'cloudfront:UpdateOriginAccessControl', 'cloudfront:DeleteOriginAccessControl',
          'cloudfront:CreateResponseHeadersPolicy', 'cloudfront:UpdateResponseHeadersPolicy', 'cloudfront:DeleteResponseHeadersPolicy',
        ],
        resources: ['*'],
      }),
      // Making and finishing something new. AWS doesn't say whether our tag is on it by then, or whether
      // CloudFormation's own tags come first, so this allows what has no project yet.
      new PolicyStatement({
        actions: [
          'ec2:CreateVpc', 'ec2:CreateSubnet', 'ec2:CreateRouteTable', 'ec2:CreateSecurityGroup',
          'ec2:ModifyVpcAttribute', 'ec2:ModifySubnetAttribute',
          'ec2:AssociateRouteTable', 'ec2:ReplaceRouteTableAssociation',
          'ec2:AuthorizeSecurityGroupEgress', 'ec2:AuthorizeSecurityGroupIngress',
          'ec2:RevokeSecurityGroupEgress', 'ec2:RevokeSecurityGroupIngress',
        ],
        resources: [...network, ...this.at('ec2', 'security-group-rule/*')],
        conditions: notAnothers,
      }),
      new PolicyStatement({
        actions: ['ec2:CreateTags', 'cognito-idp:TagResource', 'cloudfront:TagResource'],
        resources: [
          ...network,
          ...this.at('cognito-idp', 'userpool/*'),
          `arn:aws:cloudfront::${this.account}:distribution/*`,
        ],
        conditions: {
          StringEqualsIfExists: { 'aws:ResourceTag/project': 'internapp', 'aws:RequestTag/project': 'internapp' },
        },
      }),
      new PolicyStatement({
        actions: [
          'ec2:DeleteVpc', 'ec2:DeleteSubnet', 'ec2:DeleteRouteTable', 'ec2:DeleteSecurityGroup',
          'ec2:DisassociateRouteTable', 'ec2:DeleteTags',
          'ec2:UpdateSecurityGroupRuleDescriptionsEgress', 'ec2:UpdateSecurityGroupRuleDescriptionsIngress',
        ],
        resources: network,
        conditions: oursOnly,
      }),
      new PolicyStatement({
        actions: [
          'cognito-idp:DescribeUserPool', 'cognito-idp:UpdateUserPool', 'cognito-idp:DeleteUserPool',
          'cognito-idp:GetUserPoolMfaConfig', 'cognito-idp:SetUserPoolMfaConfig', 'cognito-idp:AddCustomAttributes',
          'cognito-idp:UntagResource', 'cognito-idp:ListTagsForResource',
          'cognito-idp:CreateUserPoolClient', 'cognito-idp:DescribeUserPoolClient', 'cognito-idp:UpdateUserPoolClient',
          'cognito-idp:DeleteUserPoolClient', 'cognito-idp:ListUserPoolClientSecrets',
        ],
        resources: this.at('cognito-idp', 'userpool/*'),
        conditions: oursOnly,
      }),
      new PolicyStatement({
        actions: ['cloudfront:UpdateDistribution', 'cloudfront:DeleteDistribution', 'cloudfront:UntagResource'],
        resources: [`arn:aws:cloudfront::${this.account}:distribution/*`],
        conditions: oursOnly,
      }),
    ]
  }

  /** Goes on CloudFormation's role and on the role that starts it, which CDK lets touch every stack in the account. */
  private never(othersNetworks: string[]) {
    const networks = this.at('ec2', ...othersNetworks.map((id) => `vpc/${id}`))
    const refuse = (actions: string[], rest: object) => new PolicyStatement({ effect: Effect.DENY, actions, ...rest })
    return [
      refuse(
        [
          'ec2:RunInstances', 'ec2:StartInstances', 'ec2:StopInstances', 'ec2:RebootInstances', 'ec2:TerminateInstances',
          'ec2:ModifyInstanceAttribute', 'ec2:CreateFleet', 'ec2:RequestSpot*', 'ec2:CreateNatGateway',
          'iam:*User*', 'iam:*AccessKey*', 'iam:*LoginProfile*', 'iam:AttachRolePolicy', 'iam:DeleteRolePermissionsBoundary',
          'iam:CreatePolicy*', 'iam:DeletePolicy*', 'iam:SetDefaultPolicyVersion',
        ],
        { resources: ['*'] },
      ),
      refuse(
        [
          'rds:Delete*', 'rds:Modify*', 'rds:Start*', 'rds:Stop*', 'rds:Reboot*', 'rds:Restore*', 'rds:Failover*',
          'dynamodb:Delete*', 'dynamodb:Update*', 'dynamodb:Put*', 'lambda:Delete*', 'lambda:Update*', 'lambda:Put*',
          'logs:Delete*', 'logs:Put*', 's3:Delete*', 's3:Put*', 'secretsmanager:Delete*', 'secretsmanager:Put*',
          'secretsmanager:Update*', 'secretsmanager:GetSecretValue',
          'cloudformation:CreateStack*', 'cloudformation:UpdateStack', 'cloudformation:DeleteStack',
          'cloudformation:CreateChangeSet', 'cloudformation:DeleteChangeSet', 'cloudformation:Execute*',
          'cloudformation:RollbackStack', 'cloudformation:ContinueUpdateRollback', 'cloudformation:UpdateTerminationProtection',
        ],
        {
          notResources: [
            ...Object.values(this.byName).flat(),
            this.uploads,
            `${this.uploads}/*`,
            ...this.at('cloudformation', `stack/${DATA}/*`, `stack/${APP}/*`, `stack/${DOMAIN}/*`),
          ],
        },
      ),
      refuse(['apigateway:POST', 'apigateway:PUT', 'apigateway:PATCH', 'apigateway:DELETE'], {
        // `account` holds settings that every project's APIs share.
        notResources: this.gateway('restapis', 'restapis/*', 'domainnames', `domainnames/${SITE_HOST}`, `domainnames/${SITE_HOST}/*`, 'tags/*'),
      }),
      ...(networks.length
        ? [
            refuse(['ec2:*'], { resources: networks }),
            refuse(['ec2:*'], { resources: ['*'], conditions: { ArnEquals: { 'ec2:Vpc': networks } } }),
          ]
        : []),
    ]
  }
}
