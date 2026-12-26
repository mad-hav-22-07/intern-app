import { CfnOutput, Duration, Fn, Stack, type StackProps } from 'aws-cdk-lib'
import {
  EndpointType, LambdaRestApi, ResponseTransferMode, ResponseType, SecurityPolicy,
} from 'aws-cdk-lib/aws-apigateway'
import { Certificate } from 'aws-cdk-lib/aws-certificatemanager'
import { PolicyStatement } from 'aws-cdk-lib/aws-iam'
import * as lambda from 'aws-cdk-lib/aws-lambda'
import type { Construct } from 'constructs'
import { fileURLToPath } from 'node:url'
import type { DataStack } from './data-stack'
import { GATEWAY } from './permissions-stack'
import { roleWithLogs } from './role'
import { REQUESTS, SITE_HOST, type COPIES } from './settings'

type Props = StackProps & {
  data: DataStack
  copies: typeof COPIES
  /** The certificate for the site's own address. Without it the site has only the function's address. */
  certificate?: string
  /** Pages opened at the function's address go to the site's own. */
  moved?: boolean
}

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/**
 * One function for the API and the site, with two addresses: its own, and ours through API Gateway. No data is lost if
 * it is made again, but the first address changes and so does what our DNS record has to point at.
 */
export class AppStack extends Stack {
  constructor(scope: Construct, id: string, { data, copies, certificate, moved, ...props }: Props) {
    super(scope, id, props)
    const hasMoved = Boolean(certificate && moved)
    const api = this.api(data, copies, hasMoved)
    // Open to everyone, also after the move, so that pages still open there go on working. CDK adds the two permissions AWS asks for.
    const { url } = api.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.NONE,
      // The assistant's reply appears as it is written.
      invokeMode: lambda.InvokeMode.RESPONSE_STREAM,
    })
    const functionUrl = `https://${Fn.select(2, Fn.split('/', url))}`
    new CfnOutput(this, 'SiteUrl', { value: hasMoved ? `https://${SITE_HOST}` : functionUrl })
    new CfnOutput(this, 'FunctionUrl', { value: functionUrl })
    if (certificate) this.gateway(api, certificate)
  }

  /** Our own address. Only this kind of API sends a reply on in pieces, and CloudFront isn't open to this account yet. */
  private gateway(api: lambda.Function, certificate: string) {
    const gateway = new LambdaRestApi(this, 'Gateway', {
      handler: api,
      restApiName: GATEWAY,
      endpointTypes: [EndpointType.REGIONAL],
      // Its log needs a role that is set for the whole account.
      cloudWatchRole: false,
      // Our address is the only way in, so the name of the stage is never in one.
      disableExecuteApiEndpoint: true,
      deployOptions: { stageName: 'live', throttlingRateLimit: REQUESTS.aSecond, throttlingBurstLimit: REQUESTS.atOnce },
      domainName: {
        domainName: SITE_HOST,
        certificate: Certificate.fromCertificateArn(this, 'Certificate', certificate),
        endpointType: EndpointType.REGIONAL,
        securityPolicy: SecurityPolicy.TLS_1_2,
      },
      integrationOptions: {
        responseTransferMode: ResponseTransferMode.STREAM,
        // Longer than the function's own limit, so that the function is the one to end a request.
        timeout: Duration.seconds(50),
        allowTestInvoke: false,
      },
    })
    // CDK's output, which would show the address that is switched off.
    gateway.node.tryRemoveChild('Endpoint')
    // `src/lib/api.ts` reads `lambda`. It is 429 only when Lambda had no room, and then nothing was saved. AWS gives the same
    // kind of answer when the function broke off part-way, so the status of all of them can't just be made a 429.
    gateway.addGatewayResponse('NoAnswer', {
      type: ResponseType.DEFAULT_5XX,
      responseHeaders: { 'cache-control': "'no-store'" },
      templates: {
        'application/json': JSON.stringify({
          message: 'The site could not answer. Wait a few seconds, then reload the page.',
          lambda: '$context.integrationStatus',
        }),
      },
    })
    new CfnOutput(this, 'DomainUrl', { value: `https://${SITE_HOST}` })
    new CfnOutput(this, 'DomainTarget', { value: gateway.domainName!.domainNameAliasDomainName })
  }

  private api(data: DataStack, copies: Props['copies'], hasMoved: boolean) {
    const { role, logGroup } = roleWithLogs(this, 'Api')
    data.cluster.grantDataApiAccess(role)

    // The Server tab in Admin. AWS has no way to limit GetMetricData to some metrics; it only reads numbers.
    role.addToPolicy(new PolicyStatement({ actions: ['cloudwatch:GetMetricData'], resources: ['*'] }))
    role.addToPolicy(
      new PolicyStatement({ actions: ['logs:StartQuery', 'logs:GetQueryResults'], resources: [logGroup.logGroupArn] }),
    )
    role.addToPolicy(
      new PolicyStatement({ actions: ['secretsmanager:GetSecretValue'], resources: [data.claudeKey.ref] }),
    )

    return new lambda.Function(this, 'Api', {
      code: lambda.Code.fromAsset(here('../dist-api')),
      handler: 'lambda.handler',
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      // It uses about 230 MB. The rest is for speed, since AWS gives CPU in proportion to memory.
      memorySize: 1024,
      // The API waits up to 35 seconds for the database.
      timeout: Duration.seconds(45),
      reservedConcurrentExecutions: copies?.api,
      environment: {
        COGNITO_USER_POOL_ID: data.userPool.userPoolId,
        COGNITO_CLIENT_ID: data.client.userPoolClientId,
        DB_NAME: data.databaseName,
        DB_CLUSTER_ARN: data.cluster.clusterArn,
        DB_SECRET_ARN: data.cluster.secret!.secretArn,
        // Where the key is, not the key. The API fetches that when a question needs it.
        CLAUDE_KEY_SECRET_ARN: data.claudeKey.ref,
        ...(hasMoved && { MOVED_TO: SITE_HOST }),
        // Errors in the log then name our own files and lines, not the packed one.
        NODE_OPTIONS: '--enable-source-maps',
      },
      role,
      logGroup,
    })
  }
}
