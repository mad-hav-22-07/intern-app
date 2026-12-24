import { CfnOutput, Duration, Fn, Stack, type StackProps } from 'aws-cdk-lib'
import { PolicyStatement } from 'aws-cdk-lib/aws-iam'
import * as lambda from 'aws-cdk-lib/aws-lambda'
import type { Construct } from 'constructs'
import { fileURLToPath } from 'node:url'
import type { DataStack } from './data-stack'
import { roleWithLogs } from './role'
import type { COPIES } from './settings'

type Props = StackProps & { data: DataStack; copies: typeof COPIES }

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** One function for the API and the site. No data is lost if it is made again, but its address changes. */
export class AppStack extends Stack {
  constructor(scope: Construct, id: string, { data, copies, ...props }: Props) {
    super(scope, id, props)
    const api = this.api(data, copies)
    // Open to everyone: it is the site's own address. CDK adds the two permissions AWS asks for.
    const { url } = api.addFunctionUrl({
      authType: lambda.FunctionUrlAuthType.NONE,
      // The assistant's reply appears as it is written.
      invokeMode: lambda.InvokeMode.RESPONSE_STREAM,
    })
    new CfnOutput(this, 'SiteUrl', { value: `https://${Fn.select(2, Fn.split('/', url))}` })
  }

  private api(data: DataStack, copies: Props['copies']) {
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
        // Errors in the log then name our own files and lines, not the packed one.
        NODE_OPTIONS: '--enable-source-maps',
      },
      role,
      logGroup,
    })
  }
}
