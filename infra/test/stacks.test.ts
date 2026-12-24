import { App, Tags } from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, test } from 'vitest'
import { AppStack } from '../app-stack'
import { DataStack } from '../data-stack'
import { COPIES, REGION, SIGN_UPS_PER_DAY } from '../settings'

function build(copies: typeof COPIES = COPIES) {
  const app = new App({ context: { '@aws-cdk/core:bootstrapQualifier': 'internapp' } })
  const env = { region: REGION }
  const data = new DataStack(app, 'internapp-data', { env, terminationProtection: true, copies })
  const site = new AppStack(app, 'internapp-app', { env, data, copies })
  Tags.of(app).add('project', 'internapp')
  return { dataStack: data, data: Template.fromStack(data), site: Template.fromStack(site) }
}

let stacks: ReturnType<typeof build>
beforeAll(() => {
  stacks = build()
})

const all = () => [stacks.data, stacks.site]
const resources = (template: Template) => Object.entries(template.toJSON().Resources as Record<string, Resource>)
type Resource = { Type: string; Properties: Record<string, any>; DeletionPolicy?: string; UpdateReplacePolicy?: string }

/** Every permission a function's role has, one line per action and resource. */
function permissions(template: Template, policyName: RegExp) {
  return resources(template)
    .filter(([name, r]) => r.Type === 'AWS::IAM::Policy' && policyName.test(name))
    .flatMap(([, r]) => r.Properties.PolicyDocument.Statement as { Action: string | string[]; Resource: unknown }[])
    .flatMap((s) => [s.Action].flat().flatMap((a) => [s.Resource].flat().map((r) => `${a} ${JSON.stringify(r)}`)))
}

describe('other projects in the account', () => {
  test('our files go through our own CDK setup, not the shared one', () => {
    const text = JSON.stringify(all().map((t) => t.toJSON()))
    expect(text).toContain('cdk-internapp-assets-')
    expect(text).not.toContain('hnb659fds')
    const settings = JSON.parse(readFileSync('infra/cdk.json', 'utf8'))
    expect(settings.toolkitStackName).toBe('internapp-toolkit')
    expect(settings.context['@aws-cdk/core:bootstrapQualifier']).toBe('internapp')
  })

  test('everything that can have a tag has ours', () => {
    const untaggable = /Policy|Permission|Url$|OriginAccessControl|UserPoolClient|Association|SecretTargetAttachment|CloudFront::Function/
    for (const template of all()) {
      for (const [name, { Type, Properties }] of resources(template)) {
        if (untaggable.test(Type)) continue
        expect(JSON.stringify(Properties), name).toMatch(/"project"(,"Value")?:"internapp"/)
      }
    }
  })

  test('each function has a cap on copies, and can be deployed without one', () => {
    const caps = (built: typeof stacks) =>
      [built.data, built.site].flatMap((t) =>
        Object.values(t.findResources('AWS::Lambda::Function')).map((f) => f.Properties.ReservedConcurrentExecutions),
      )
    expect(caps(stacks)).toEqual([5, 40])
    expect(caps(build(null))).toEqual([undefined, undefined])
  })
})

describe('the database', () => {
  test('sleeps when idle, stays small, and is hard to lose', () => {
    stacks.data.hasResource('AWS::RDS::DBCluster', {
      DeletionPolicy: 'Snapshot',
      UpdateReplacePolicy: 'Snapshot',
      Properties: Match.objectLike({
        Engine: 'aurora-postgresql',
        EngineVersion: '17.7',
        EnableHttpEndpoint: true,
        StorageEncrypted: true,
        DeletionProtection: true,
        BackupRetentionPeriod: 7,
        ServerlessV2ScalingConfiguration: { MinCapacity: 0, MaxCapacity: 2, SecondsUntilAutoPause: 300 },
      }),
    })
    expect(stacks.dataStack.terminationProtection).toBe(true)
  })

  test('has no way in or out of its network', () => {
    for (const type of ['InternetGateway', 'NatGateway', 'EgressOnlyInternetGateway', 'Route', 'SecurityGroupIngress']) {
      stacks.data.resourceCountIs(`AWS::EC2::${type}`, 0)
    }
    stacks.data.allResourcesProperties('AWS::EC2::SecurityGroup', { SecurityGroupIngress: Match.absent() })
    stacks.data.allResourcesProperties('AWS::RDS::DBInstance', { PubliclyAccessible: false })
  })
})

describe('sign-in', () => {
  test('the user pool is as .env.example says', () => {
    stacks.data.hasResource('AWS::Cognito::UserPool', {
      // Kept in every case but one: a first deploy that fails, when it is still empty.
      DeletionPolicy: 'RetainExceptOnCreate',
      UpdateReplacePolicy: 'Retain',
      Properties: Match.objectLike({
        AliasAttributes: ['email'],
        UsernameAttributes: Match.absent(),
        UsernameConfiguration: { CaseSensitive: false },
        UserPoolTier: 'LITE',
        AutoVerifiedAttributes: ['email'],
        AccountRecoverySetting: { RecoveryMechanisms: [{ Name: 'verified_email', Priority: 1 }] },
        MfaConfiguration: 'OFF',
        UserAttributeUpdateSettings: { AttributesRequireVerificationBeforeUpdate: ['email'] },
        Policies: {
          PasswordPolicy: Match.objectLike({
            MinimumLength: 10,
            RequireNumbers: true,
            RequireLowercase: false,
            RequireUppercase: false,
            RequireSymbols: false,
          }),
        },
        EmailConfiguration: { EmailSendingAccount: 'COGNITO_DEFAULT' },
        LambdaConfig: { PreSignUp: Match.anyValue() },
        DeletionProtection: 'ACTIVE',
      }),
    })
  })

  test('the app client is as .env.example says, and the site can write nothing but a name and an email', () => {
    stacks.data.hasResourceProperties('AWS::Cognito::UserPoolClient', {
      GenerateSecret: false,
      PreventUserExistenceErrors: 'ENABLED',
      ExplicitAuthFlows: ['ALLOW_USER_PASSWORD_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
      EnableTokenRevocation: true,
      RefreshTokenRotation: Match.absent(),
      ReadAttributes: ['email', 'email_verified', 'name'],
      WriteAttributes: ['email', 'name'],
    })
  })
})

describe('the sign-up check', () => {
  test('is told the daily total, and may only write to its own table and log', () => {
    stacks.data.hasResourceProperties('AWS::Lambda::Function', {
      Environment: { Variables: { TABLE: { Ref: Match.stringLikeRegexp('^SignUps') }, PER_DAY: String(SIGN_UPS_PER_DAY) } },
    })
    const lines = permissions(stacks.data, /^PreSignUpRole/)
    expect(lines).toHaveLength(4)
    for (const line of lines) {
      expect(line).toMatch(/^dynamodb:(PutItem|UpdateItem) .*"SignUps|^logs:(CreateLogStream|PutLogEvents) .*"PreSignUpLogs/)
    }
  })

  test('answers our user pool and nobody else', () => {
    const doors = Object.values(stacks.data.findResources('AWS::Lambda::Permission')).map((p) => p.Properties)
    expect(doors).toHaveLength(1)
    expect(doors[0].Principal).toBe('cognito-idp.amazonaws.com')
    expect(JSON.stringify(doors[0].SourceArn)).toMatch(/"Accounts/)
  })
})

describe('the Claude key', () => {
  test('is kept if the stack goes, and no deploy can put anything over a pasted one', () => {
    const secrets = resources(stacks.data).filter(([, r]) => r.Type === 'AWS::SecretsManager::Secret')
    const [, key] = secrets.find(([name]) => name === 'internappClaudeKey')!
    expect(key.DeletionPolicy).toBe('RetainExceptOnCreate')
    expect(key.UpdateReplacePolicy).toBe('Retain')
    // AWS writes a value only for SecretString or GenerateSecretString, and a new name would mean a new, empty secret.
    expect(Object.keys(key.Properties).sort()).toEqual(['Description', 'Tags'])
  })
})

describe('the API', () => {
  test('may use our database, its password, the Claude key, its own log and numbers, and nothing else', () => {
    const lines = permissions(stacks.site, /^ApiRole/)
    const allowed = [
      /^logs:(CreateLogStream|PutLogEvents|StartQuery|GetQueryResults) .*ApiLogs/,
      /^rds-data:\w+ .*:cluster:.*internapp-data:ExportsOutputRefDatabase/,
      /^secretsmanager:(DescribeSecret|GetSecretValue) .*internapp-data:ExportsOutputRefDatabaseSecret/,
      /^secretsmanager:GetSecretValue .*internapp-data:ExportsOutputRefinternappClaudeKey/,
      /^cloudwatch:GetMetricData "\*"$/,
    ]
    for (const line of lines) expect(allowed.some((rule) => rule.test(line)), line).toBe(true)
    for (const rule of allowed) expect(lines.some((line) => rule.test(line)), String(rule)).toBe(true)
  })

  test("no role has one of AWS's broad ready-made policies", () => {
    for (const template of all()) {
      template.allResourcesProperties('AWS::IAM::Role', { ManagedPolicyArns: Match.absent() })
    }
  })

  test('each part waits longer than the one behind it', () => {
    const [api] = Object.values(stacks.site.findResources('AWS::Lambda::Function'))
    const [site] = Object.values(stacks.site.findResources('AWS::CloudFront::Distribution'))
    const waits = site.Properties.DistributionConfig.Origins.map((o: any) => o.CustomOriginConfig?.OriginReadTimeout)
    const wake = Number(/WAKE_MS = ([\d_]+)/.exec(readFileSync('api/src/db/client.ts', 'utf8'))![1].replace('_', ''))
    expect(api.Properties.Timeout * 1000).toBeGreaterThan(wake)
    expect(waits.filter(Boolean)).toEqual([50])
    expect(50).toBeGreaterThan(api.Properties.Timeout)
  })

  test('runs on Node.js 24 with its log kept for a month', () => {
    for (const template of all()) {
      template.allResourcesProperties('AWS::Lambda::Function', {
        Runtime: 'nodejs24.x',
        Architectures: ['arm64'],
        LoggingConfig: { LogGroup: Match.anyValue() },
      })
      template.allResourcesProperties('AWS::Logs::LogGroup', { RetentionInDays: 30 })
    }
  })

  test('answers CloudFront and nobody else', () => {
    stacks.site.allResourcesProperties('AWS::Lambda::Url', { AuthType: 'AWS_IAM' })
    const doors = Object.values(stacks.site.findResources('AWS::Lambda::Permission')).map((p) => p.Properties)
    expect(doors.map((p) => p.Action).sort()).toEqual(['lambda:InvokeFunction', 'lambda:InvokeFunctionUrl'])
    for (const door of doors) {
      expect(door.Principal).toBe('cloudfront.amazonaws.com')
      expect(JSON.stringify(door.SourceArn)).toMatch(/:distribution\/.*Site/)
    }
    // Without this, anyone with permission to invoke could skip the address and call the function itself.
    expect(doors.find((p) => p.Action === 'lambda:InvokeFunction')!.InvokedViaFunctionUrl).toBe(true)
  })
})

describe('the site', () => {
  const config = () =>
    Object.values(stacks.site.findResources('AWS::CloudFront::Distribution'))[0].Properties.DistributionConfig

  test('sends /api to the API without caching, signed, with every header except the host', () => {
    const [api, ...others] = config().CacheBehaviors
    expect(others).toEqual([])
    expect(api).toMatchObject({
      PathPattern: '/api/*',
      AllowedMethods: expect.arrayContaining(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
      // AWS's own CachingDisabled and AllViewerExceptHostHeader.
      CachePolicyId: '4135ea2d-6df8-44a3-9df3-4b5a84be39ad',
      OriginRequestPolicyId: 'b689b0a8-53d0-40ab-baf2-68738e2966ac',
      ViewerProtocolPolicy: 'https-only',
    })
    stacks.site.hasResourceProperties('AWS::CloudFront::OriginAccessControl', {
      OriginAccessControlConfig: { OriginAccessControlOriginType: 'lambda', SigningBehavior: 'always' },
    })
  })

  test('has no error page, which would replace the errors from the API', () => {
    expect(config().CustomErrorResponses).toBeUndefined()
  })

  test('keeps its files private', () => {
    stacks.site.allResourcesProperties('AWS::S3::Bucket', {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    })
  })

  test('lets the browser reach every address the code calls', () => {
    const [headers] = Object.values(stacks.site.findResources('AWS::CloudFront::ResponseHeadersPolicy'))
    const policy: string = headers.Properties.ResponseHeadersPolicyConfig.SecurityHeadersConfig.ContentSecurityPolicy.ContentSecurityPolicy
    const rule = (name: string) => policy.split('; ').find((r) => r.startsWith(`${name} `))!
    const hosts = (file: string, pattern: RegExp) =>
      [...readFileSync(file, 'utf8').matchAll(pattern)].map((m) => new URL(m[1]).origin)

    const called = [
      ...hosts('src/lib/judge.ts', /'(https:\/\/[^']+)'/g),
      ...hosts('src/lib/contests.ts', /getJson[^(]*\(\s*'(https:\/\/[^']+)'/g),
    ]
    expect(called).toHaveLength(3)
    for (const host of [...called, `https://cognito-idp.${REGION}.amazonaws.com`]) {
      expect(rule('connect-src')).toContain(host)
    }
    const [logos] = hosts('src/components/ui/CompanyLogo.tsx', /`(https:\/\/[^`$]+)/g)
    expect(rule('img-src')).toContain(logos)
  })
})
