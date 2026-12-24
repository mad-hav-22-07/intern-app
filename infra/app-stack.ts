import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib'
import * as cloudfront from 'aws-cdk-lib/aws-cloudfront'
import * as origins from 'aws-cdk-lib/aws-cloudfront-origins'
import { PolicyStatement } from 'aws-cdk-lib/aws-iam'
import * as lambda from 'aws-cdk-lib/aws-lambda'
import * as s3 from 'aws-cdk-lib/aws-s3'
import type { Construct } from 'constructs'
import { fileURLToPath } from 'node:url'
import { CONTENT_SECURITY_POLICY } from './content-security-policy'
import type { DataStack } from './data-stack'
import { roleWithLogs } from './role'
import type { COPIES } from './settings'

type Props = StackProps & { data: DataStack; copies: typeof COPIES }

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** The API and the site. Nothing here is lost if it is made again. */
export class AppStack extends Stack {
  constructor(scope: Construct, id: string, { data, copies, ...props }: Props) {
    super(scope, id, props)
    const api = this.api(data, copies)
    const apiUrl = api.addFunctionUrl({ authType: lambda.FunctionUrlAuthType.AWS_IAM })

    const files = new s3.Bucket(this, 'Files', {
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
    })
    const site = new cloudfront.Distribution(this, 'Site', {
      comment: 'internapp',
      // The cheapest group of CloudFront locations that includes India.
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200,
      httpVersion: cloudfront.HttpVersion.HTTP2_AND_3,
      defaultBehavior: {
        origin: origins.S3BucketOrigin.withOriginAccessControl(files),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        responseHeadersPolicy: this.headers(),
        functionAssociations: [
          {
            eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
            // An error page for the whole site would also turn the API's own 404s into index.html.
            function: new cloudfront.Function(this, 'PageAddress', {
              // CDK would start its name with the region, and we may only change names that start with ours.
              functionName: 'internapp-page-address',
              runtime: cloudfront.FunctionRuntime.JS_2_0,
              code: cloudfront.FunctionCode.fromFile({ filePath: here('./page-address.js') }),
            }),
          },
        ],
      },
      additionalBehaviors: {
        '/api/*': {
          // CloudFront signs every request, and Lambda refuses any that it didn't sign.
          origin: origins.FunctionUrlOrigin.withOriginAccessControl(apiUrl, { readTimeout: Duration.seconds(50) }),
          viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.HTTPS_ONLY,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          cachePolicy: cloudfront.CachePolicy.CACHING_DISABLED,
          originRequestPolicy: cloudfront.OriginRequestPolicy.ALL_VIEWER_EXCEPT_HOST_HEADER,
        },
      },
    })

    new CfnOutput(this, 'SiteUrl', { value: `https://${site.distributionDomainName}` })
    new CfnOutput(this, 'FilesBucket', { value: files.bucketName })
    new CfnOutput(this, 'ApiUrl', { value: apiUrl.url })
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
      // The API waits up to 35 seconds for the database, then CloudFront up to 50 for the API.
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

  private headers() {
    return new cloudfront.ResponseHeadersPolicy(this, 'Headers', {
      securityHeadersBehavior: {
        contentSecurityPolicy: { contentSecurityPolicy: CONTENT_SECURITY_POLICY, override: true },
        contentTypeOptions: { override: true },
        frameOptions: { frameOption: cloudfront.HeadersFrameOption.DENY, override: true },
        referrerPolicy: {
          referrerPolicy: cloudfront.HeadersReferrerPolicy.STRICT_ORIGIN_WHEN_CROSS_ORIGIN,
          override: true,
        },
        strictTransportSecurity: { accessControlMaxAge: Duration.days(365), override: true },
      },
      customHeadersBehavior: {
        customHeaders: [
          { header: 'permissions-policy', value: 'camera=(), microphone=(), geolocation=()', override: true },
        ],
      },
    })
  }
}
