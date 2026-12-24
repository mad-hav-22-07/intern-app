import { BootstraplessSynthesizer, Stack, type StackProps } from 'aws-cdk-lib'
import { ManagedPolicy, PolicyStatement } from 'aws-cdk-lib/aws-iam'
import type { Construct } from 'constructs'

/** The names of our two stacks. CloudFormation starts the name of nearly everything it makes with them. */
export const DATA = 'internapp-data'
export const APP = 'internapp-app'

/** The most a function of ours can ever do, whatever its own role says. */
export const FUNCTION_LIMIT = 'internapp-function-limit'
/** What CloudFormation may do for us. Two, because AWS allows 6,144 characters in each. */
export const DEPLOY_POLICIES = ['internapp-deploy-named', 'internapp-deploy-tagged']

/**
 * Who may do what, made with your own sign-in before anything else. CDK normally gives CloudFormation
 * full control of the account. Here it can only change what has our name or our tag, because other
 * projects live in the same account. Every action comes from the lists AWS publishes per resource type,
 * and `test/permissions.test.ts` goes through them for each type we use.
 */
export class PermissionsStack extends Stack {
  constructor(scope: Construct, id: string, props: StackProps) {
    super(scope, id, { ...props, synthesizer: new BootstraplessSynthesizer() })
    const limit = this.functionLimit()
    new ManagedPolicy(this, 'DeployNamed', { managedPolicyName: DEPLOY_POLICIES[0], statements: this.named(limit) })
    new ManagedPolicy(this, 'DeployTagged', { managedPolicyName: DEPLOY_POLICIES[1], statements: this.tagged() })
  }

  /** An address in our region and account, such as `rds` and `cluster:internapp-data-*`. */
  private at = (service: string, ...resources: string[]) =>
    resources.map((resource) => `arn:aws:${service}:${this.region}:${this.account}:${resource}`)

  private ours = (service: string, kind: string) => this.at(service, `${kind}${DATA}-*`, `${kind}${APP}-*`)

  private functionLimit() {
    return new ManagedPolicy(this, 'FunctionLimit', {
      managedPolicyName: FUNCTION_LIMIT,
      statements: [
        new PolicyStatement({
          actions: ['logs:CreateLogStream', 'logs:PutLogEvents', 'logs:StartQuery', 'logs:GetQueryResults'],
          resources: this.ours('logs', 'log-group:'),
        }),
        new PolicyStatement({ actions: ['rds-data:*'], resources: this.at('rds', `cluster:${DATA}-*`) }),
        new PolicyStatement({
          actions: ['secretsmanager:GetSecretValue', 'secretsmanager:DescribeSecret'],
          resources: this.at('secretsmanager', 'secret:internapp*'),
        }),
        new PolicyStatement({
          actions: ['dynamodb:PutItem', 'dynamodb:UpdateItem'],
          resources: this.at('dynamodb', `table/${DATA}-*`),
        }),
        new PolicyStatement({ actions: ['cloudwatch:GetMetricData'], resources: ['*'] }),
      ],
    })
  }

  /** Things whose name starts with one of our stacks' names, so AWS can limit by name. */
  private named(limit: ManagedPolicy) {
    const roles = [`arn:aws:iam::${this.account}:role/${DATA}-*`, `arn:aws:iam::${this.account}:role/${APP}-*`]
    const databases = ['cluster', 'db', 'subgrp', 'cluster-snapshot'].map((kind) => `${kind}:${DATA}-*`)
    const bucket = `arn:aws:s3:::${APP}-*`
    return [
      new PolicyStatement({
        actions: [
          'rds:CreateDBSubnetGroup', 'rds:ModifyDBSubnetGroup', 'rds:DeleteDBSubnetGroup',
          'rds:CreateDBCluster', 'rds:ModifyDBCluster', 'rds:DeleteDBCluster', 'rds:CreateDBClusterSnapshot',
          'rds:CreateDBInstance', 'rds:ModifyDBInstance', 'rds:DeleteDBInstance', 'rds:RebootDBInstance',
          'rds:EnableHttpEndpoint', 'rds:DisableHttpEndpoint',
          'rds:AddTagsToResource', 'rds:RemoveTagsFromResource',
        ],
        // The last three are AWS's own default settings, which a new database has to name.
        resources: this.at('rds', ...databases, 'cluster-pg:default.*', 'pg:default.*', 'og:default:*'),
      }),
      new PolicyStatement({ actions: ['dynamodb:*'], resources: this.at('dynamodb', `table/${DATA}-*`) }),
      new PolicyStatement({
        actions: [
          'lambda:CreateFunction', 'lambda:CreateFunctionUrlConfig', 'lambda:Get*', 'lambda:ListTags',
          'lambda:UpdateFunction*', 'lambda:DeleteFunction*', 'lambda:PutFunction*', 'lambda:PutRuntimeManagementConfig',
          'lambda:AddPermission', 'lambda:RemovePermission', 'lambda:TagResource', 'lambda:UntagResource',
        ],
        resources: this.ours('lambda', 'function:'),
      }),
      new PolicyStatement({
        actions: [
          'logs:CreateLogGroup', 'logs:DeleteLogGroup', 'logs:PutRetentionPolicy', 'logs:DeleteRetentionPolicy',
          'logs:GetDataProtectionPolicy', 'logs:TagResource', 'logs:UntagResource', 'logs:ListTagsForResource',
        ],
        resources: this.ours('logs', 'log-group:'),
      }),
      new PolicyStatement({
        actions: [
          's3:CreateBucket', 's3:DeleteBucket', 's3:ListBucket', 's3:GetBucket*', 's3:PutBucket*', 's3:DeleteBucketPolicy',
          's3:Get*Configuration', 's3:PutEncryptionConfiguration', 's3:TagResource', 's3:UntagResource', 's3:ListTagsForResource',
        ],
        resources: [bucket],
      }),
      new PolicyStatement({
        actions: [
          // Secrets are named after their place in our code, not after the stack. Both of ours start like this.
          'secretsmanager:CreateSecret', 'secretsmanager:DescribeSecret', 'secretsmanager:GetSecretValue',
          'secretsmanager:PutSecretValue', 'secretsmanager:UpdateSecret', 'secretsmanager:DeleteSecret',
          'secretsmanager:TagResource', 'secretsmanager:UntagResource',
        ],
        resources: this.at('secretsmanager', 'secret:internapp*'),
      }),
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
          'iam:GetRole', 'iam:GetRolePolicy', 'iam:ListRolePolicies', 'iam:ListAttachedRolePolicies',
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
          StringEquals: { 'iam:AWSServiceName': ['rds.amazonaws.com', 'replication.dynamodb.amazonaws.com'] },
        },
      }),
      new PolicyStatement({
        actions: ['s3:GetObject', 's3:GetObjectVersion'],
        resources: [`arn:aws:s3:::cdk-internapp-assets-${this.account}-${this.region}/*`],
      }),
      new PolicyStatement({
        actions: ['ssm:GetParameters'],
        resources: this.at('ssm', 'parameter/cdk-bootstrap/internapp/version'),
      }),
    ]
  }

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
          'dynamodb:ListTables', 'application-autoscaling:Describe*', 'kms:DescribeKey',
          'secretsmanager:GetRandomPassword', 'cloudwatch:PutMetricData',
        ],
        resources: ['*'],
      }),
      // Making something new can't change what is there.
      new PolicyStatement({ actions: ['ec2:CreateVpc'], resources: this.at('ec2', 'vpc/*') }),
      new PolicyStatement({
        actions: ['ec2:CreateSubnet', 'ec2:CreateRouteTable', 'ec2:CreateSecurityGroup'],
        resources: this.at('ec2', 'subnet/*', 'route-table/*', 'security-group/*'),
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
      // Our tag, on something that has no project yet.
      new PolicyStatement({
        actions: ['ec2:CreateTags', 'cognito-idp:TagResource', 'cloudfront:TagResource'],
        resources: [
          ...network,
          ...this.at('cognito-idp', 'userpool/*'),
          `arn:aws:cloudfront::${this.account}:distribution/*`,
        ],
        conditions: { ...notAnothers, StringEquals: { 'aws:RequestTag/project': 'internapp' } },
      }),
      // CloudFormation finishes a new network with these, and AWS doesn't say whether its tag is on by then.
      new PolicyStatement({
        actions: [
          'ec2:ModifyVpcAttribute', 'ec2:ModifySubnetAttribute',
          'ec2:AuthorizeSecurityGroupEgress', 'ec2:AuthorizeSecurityGroupIngress',
          'ec2:RevokeSecurityGroupEgress', 'ec2:RevokeSecurityGroupIngress',
        ],
        resources: [...network, ...this.at('ec2', 'security-group-rule/*')],
        conditions: notAnothers,
      }),
      new PolicyStatement({
        actions: [
          'ec2:CreateSubnet', 'ec2:CreateRouteTable', 'ec2:CreateSecurityGroup',
          'ec2:AssociateRouteTable', 'ec2:DisassociateRouteTable', 'ec2:ReplaceRouteTableAssociation',
          'ec2:DeleteVpc', 'ec2:DeleteSubnet', 'ec2:DeleteRouteTable', 'ec2:DeleteSecurityGroup',
          'ec2:UpdateSecurityGroupRuleDescriptionsEgress', 'ec2:UpdateSecurityGroupRuleDescriptionsIngress',
          'ec2:CreateTags', 'ec2:DeleteTags',
        ],
        resources: network,
        conditions: oursOnly,
      }),
      new PolicyStatement({
        actions: [
          'cognito-idp:DescribeUserPool', 'cognito-idp:UpdateUserPool', 'cognito-idp:DeleteUserPool',
          'cognito-idp:GetUserPoolMfaConfig', 'cognito-idp:SetUserPoolMfaConfig', 'cognito-idp:AddCustomAttributes',
          'cognito-idp:TagResource', 'cognito-idp:UntagResource', 'cognito-idp:ListTagsForResource',
          'cognito-idp:CreateUserPoolClient', 'cognito-idp:DescribeUserPoolClient', 'cognito-idp:UpdateUserPoolClient',
          'cognito-idp:DeleteUserPoolClient', 'cognito-idp:ListUserPoolClientSecrets',
        ],
        resources: this.at('cognito-idp', 'userpool/*'),
        conditions: oursOnly,
      }),
      new PolicyStatement({
        actions: [
          'cloudfront:UpdateDistribution', 'cloudfront:DeleteDistribution',
          'cloudfront:TagResource', 'cloudfront:UntagResource',
        ],
        resources: [`arn:aws:cloudfront::${this.account}:distribution/*`],
        conditions: oursOnly,
      }),
    ]
  }
}
