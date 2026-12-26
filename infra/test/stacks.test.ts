import { App, Tags } from 'aws-cdk-lib'
import { Match, Template } from 'aws-cdk-lib/assertions'
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, test } from 'vitest'
import { AppStack } from '../app-stack'
import { CONTENT_SECURITY_POLICY } from '../content-security-policy'
import { DataStack } from '../data-stack'
import { COPIES, REGION, REQUESTS, SIGN_UPS_PER_DAY, SITE_HOST } from '../settings'

const CERTIFICATE = 'arn:aws:acm:ap-south-1:000000000000:certificate/1'

function build(copies: typeof COPIES = COPIES, certificate?: string, moved?: boolean) {
  const app = new App({ context: { '@aws-cdk/core:bootstrapQualifier': 'internapp' } })
  const env = { region: REGION }
  const data = new DataStack(app, 'internapp-data', { env, terminationProtection: true, copies })
  const site = new AppStack(app, 'internapp-app', { env, data, copies, certificate, moved })
  Tags.of(app).add('project', 'internapp')
  return { dataStack: data, data: Template.fromStack(data), site: Template.fromStack(site) }
}

let stacks: ReturnType<typeof build>
/** The site with its own address, before pages at the old one lead there. */
let named: Template
beforeAll(() => {
  stacks = build()
  named = build(COPIES, CERTIFICATE).site
})

const all = () => [stacks.data, stacks.site, named]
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
    const untaggable = /Policy|Permission|Url$|UserPoolClient|Association|SecretTargetAttachment|ApiGateway::(Resource|Method|Deployment|GatewayResponse|BasePathMapping)$/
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
        ServerlessV2ScalingConfiguration: { MinCapacity: 0, MaxCapacity: 2, SecondsUntilAutoPause: 1800 },
      }),
    })
    expect(stacks.dataStack.terminationProtection).toBe(true)
  })

  test('the Server tab says when it sleeps, and how many copies there can be', () => {
    const tab = readFileSync('src/components/admin/ServerPanel.tsx', 'utf8')
    const [cluster] = Object.values(stacks.data.findResources('AWS::RDS::DBCluster'))
    const minutes = cluster.Properties.ServerlessV2ScalingConfiguration.SecondsUntilAutoPause / 60
    expect(tab).toContain(`it sleeps after ${minutes} minutes without visitors`)
    expect(tab).toContain(`We allow ${COPIES!.api}, `)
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
      RefreshTokenValidity: 12 * 60,
      TokenValidityUnits: Match.objectLike({ RefreshToken: 'minutes' }),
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

  test('waits longer than a sleeping database takes', () => {
    const [api] = Object.values(stacks.site.findResources('AWS::Lambda::Function'))
    const wake = Number(/WAKE_MS = ([\d_]+)/.exec(readFileSync('api/src/db/client.ts', 'utf8'))![1].replace('_', ''))
    expect(api.Properties.Timeout * 1000).toBeGreaterThan(wake)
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

  test('answers everyone, but only through its address', () => {
    stacks.site.allResourcesProperties('AWS::Lambda::Url', { AuthType: 'NONE', Cors: Match.absent(), InvokeMode: 'RESPONSE_STREAM' })
    const doors = Object.values(stacks.site.findResources('AWS::Lambda::Permission')).map(({ Properties: { FunctionName: _, ...door } }) => door)
    // The two that AWS asks for: https://docs.aws.amazon.com/lambda/latest/dg/urls-auth.html
    expect(doors).toHaveLength(2)
    expect(doors).toContainEqual({ Action: 'lambda:InvokeFunctionUrl', Principal: '*', FunctionUrlAuthType: 'NONE' })
    expect(doors).toContainEqual({ Action: 'lambda:InvokeFunction', Principal: '*', InvokedViaFunctionUrl: true })
  })
})

describe('the site', () => {
  test('has the function’s address, without the slash at its end, and nothing in front of it', () => {
    const [name] = Object.keys(stacks.site.findResources('AWS::Lambda::Url'))
    const host = { 'Fn::Select': [2, { 'Fn::Split': ['/', { 'Fn::GetAtt': [name, 'FunctionUrl'] }] }] }
    const Value = { 'Fn::Join': ['', ['https://', host]] }
    expect(stacks.site.toJSON().Outputs).toEqual({ SiteUrl: { Value }, FunctionUrl: { Value } })
    expect(resources(stacks.site).filter(([, r]) => /CloudFront|S3|ApiGateway/.test(r.Type))).toEqual([])
  })

  describe('at its own address', () => {
    const only = (type: string) => {
      const found = Object.values(named.findResources(`AWS::ApiGateway::${type}`))
      expect(found, type).toHaveLength(1)
      return found[0].Properties
    }

    test('is reached through our own API and by no other name', () => {
      expect(only('RestApi')).toMatchObject({
        Name: 'internapp-app-gateway',
        DisableExecuteApiEndpoint: true,
        EndpointConfiguration: { Types: ['REGIONAL'] },
      })
      expect(only('DomainName')).toMatchObject({
        DomainName: SITE_HOST, RegionalCertificateArn: CERTIFICATE, SecurityPolicy: 'TLS_1_2', EndpointConfiguration: { Types: ['REGIONAL'] },
      })
      // Without a base path, the stage's name is not in any address.
      expect(only('BasePathMapping')).not.toHaveProperty('BasePath')
      const { SiteUrl, FunctionUrl, DomainUrl, DomainTarget, ...others } = named.toJSON().Outputs
      expect(others).toEqual({})
      expect(DomainUrl.Value).toBe(`https://${SITE_HOST}`)
      expect(JSON.stringify(DomainTarget)).toContain('RegionalDomainName')
      expect(SiteUrl).toEqual(FunctionUrl)
    })

    test('passes everything to the same function, in pieces, and waits longer than the function may take', () => {
      const methods = Object.values(named.findResources('AWS::ApiGateway::Method')).map((m) => m.Properties)
      expect(methods).toHaveLength(2)
      const [api] = Object.values(named.findResources('AWS::Lambda::Function'))
      for (const { HttpMethod, AuthorizationType, Integration } of methods) {
        expect({ HttpMethod, AuthorizationType }).toEqual({ HttpMethod: 'ANY', AuthorizationType: 'NONE' })
        expect(Integration).toMatchObject({ Type: 'AWS_PROXY', ResponseTransferMode: 'STREAM' })
        expect(JSON.stringify(Integration.Uri)).toContain('/response-streaming-invocations')
        expect(Integration.TimeoutInMillis).toBeGreaterThan(api.Properties.Timeout * 1000)
      }
      expect(only('Resource').PathPart).toBe('{proxy+}')
      const doors = Object.values(named.findResources('AWS::Lambda::Permission')).map((p) => p.Properties)
      const fromGateway = doors.filter((d) => d.Principal === 'apigateway.amazonaws.com')
      expect(doors).toHaveLength(4)
      expect(fromGateway).toHaveLength(2)
      for (const { SourceArn } of fromGateway) expect(JSON.stringify(SourceArn)).toMatch(/:execute-api:.*{"Ref":"Gateway/)
    })

    test('lets through all that Lambda takes, and no more', () => {
      expect(REQUESTS.aSecond).toBe(COPIES!.api * 10)
      expect(only('Stage').MethodSettings).toEqual([
        { HttpMethod: '*', ResourcePath: '/*', DataTraceEnabled: false, ThrottlingRateLimit: REQUESTS.aSecond, ThrottlingBurstLimit: REQUESTS.atOnce },
      ])
    })

    test('changes no setting that other projects share', () => {
      for (const type of ['Account', 'UsagePlan', 'ApiKey', 'VpcLink']) named.resourceCountIs(`AWS::ApiGateway::${type}`, 0)
    })

    test('says what Lambda answered when it gives no answer of ours, and keeps its own status', () => {
      const { ResponseType, StatusCode, ResponseTemplates } = only('GatewayResponse')
      // A status here would be on every 5xx, also after something was saved.
      expect({ ResponseType, StatusCode }).toEqual({ ResponseType: 'DEFAULT_5XX', StatusCode: undefined })
      expect(JSON.parse(ResponseTemplates['application/json'])).toEqual({ message: expect.any(String), lambda: '$context.integrationStatus' })
    })

    test('takes over the pages of the old address only when that is turned on, and only once it is there', () => {
      const movedTo = (template: Template) => Object.values(template.findResources('AWS::Lambda::Function'))[0].Properties.Environment.Variables.MOVED_TO
      const moved = build(COPIES, CERTIFICATE, true).site
      expect([named, build(COPIES, undefined, true).site, moved].map(movedTo)).toEqual([undefined, undefined, SITE_HOST])
      expect(moved.toJSON().Outputs.SiteUrl.Value).toBe(`https://${SITE_HOST}`)
    })
  })

  test('lets the browser reach every address the code calls', () => {
    const rule = (name: string) => CONTENT_SECURITY_POLICY.split('; ').find((r) => r.startsWith(`${name} `))!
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
