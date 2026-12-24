import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib'
import * as cognito from 'aws-cdk-lib/aws-cognito'
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import * as lambda from 'aws-cdk-lib/aws-lambda'
import { NodejsFunction, OutputFormat } from 'aws-cdk-lib/aws-lambda-nodejs'
import * as rds from 'aws-cdk-lib/aws-rds'
import type { Construct } from 'constructs'
import { fileURLToPath } from 'node:url'
import { roleWithLogs } from './role'
import { REGION, type COPIES } from './settings'

type Props = StackProps & { copies: typeof COPIES }

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url))

/** What can't be made again: the database and the students' accounts. It changes rarely. */
export class DataStack extends Stack {
  readonly cluster: rds.DatabaseCluster
  readonly userPool: cognito.UserPool
  readonly client: cognito.UserPoolClient
  readonly databaseName = 'internapp'

  constructor(scope: Construct, id: string, { copies, ...props }: Props) {
    super(scope, id, props)
    this.cluster = this.database()
    this.userPool = this.accounts(copies)
    this.client = this.userPool.addClient('Site', {
      generateSecret: false,
      preventUserExistenceErrors: true,
      authFlows: { userPassword: true },
      disableOAuth: true,
      enableTokenRevocation: true,
      idTokenValidity: Duration.hours(1),
      accessTokenValidity: Duration.hours(1),
      refreshTokenValidity: Duration.days(30),
      readAttributes: new cognito.ClientAttributes().withStandardAttributes({
        email: true,
        emailVerified: true,
        fullname: true,
      }),
      // Sign-up can't send the email without this. A changed one counts only after its own code is entered,
      // and the API knows a student by `sub`, which nobody can write.
      writeAttributes: new cognito.ClientAttributes().withStandardAttributes({ email: true, fullname: true }),
    })

    const outputs = {
      UserPoolId: this.userPool.userPoolId,
      ClientId: this.client.userPoolClientId,
      DatabaseName: this.databaseName,
      ClusterArn: this.cluster.clusterArn,
      SecretArn: this.cluster.secret!.secretArn,
    }
    for (const [name, value] of Object.entries(outputs)) new CfnOutput(this, name, { value })
  }

  private database() {
    // Lambda reaches the database through AWS's Data API, so this network has no way in or out.
    const vpc = new ec2.Vpc(this, 'Network', {
      ipAddresses: ec2.IpAddresses.cidr('10.0.0.0/24'),
      // Named here, or CDK would look them up and save the account number in a file.
      availabilityZones: [`${REGION}a`, `${REGION}b`],
      natGateways: 0,
      subnetConfiguration: [{ name: 'Database', subnetType: ec2.SubnetType.PRIVATE_ISOLATED }],
      restrictDefaultSecurityGroup: false,
    })
    return new rds.DatabaseCluster(this, 'Database', {
      // A long-term version: supported until February 2030, and AWS only patches it.
      engine: rds.DatabaseClusterEngine.auroraPostgres({ version: rds.AuroraPostgresEngineVersion.VER_17_7 }),
      writer: rds.ClusterInstance.serverlessV2('Writer', { autoMinorVersionUpgrade: false }),
      serverlessV2MinCapacity: 0,
      serverlessV2MaxCapacity: 2,
      serverlessV2AutoPauseDuration: Duration.minutes(5),
      enableDataApi: true,
      defaultDatabaseName: this.databaseName,
      credentials: rds.Credentials.fromGeneratedSecret('internapp'),
      vpc,
      vpcSubnets: { subnetType: ec2.SubnetType.PRIVATE_ISOLATED },
      storageEncrypted: true,
      backup: { retention: Duration.days(7) },
      deletionProtection: true,
      removalPolicy: RemovalPolicy.SNAPSHOT,
    })
  }

  /** The settings the site needs, explained in `.env.example`. */
  private accounts(copies: Props['copies']) {
    const signUps = new dynamodb.TableV2(this, 'SignUps', {
      partitionKey: { name: 'slot', type: dynamodb.AttributeType.STRING },
      timeToLiveAttribute: 'freeAt',
      // Nothing in it matters after an hour.
      removalPolicy: RemovalPolicy.DESTROY,
    })
    const { role, logGroup } = roleWithLogs(this, 'PreSignUp')
    const preSignUp = new NodejsFunction(this, 'PreSignUp', {
      entry: here('./pre-sign-up.ts'),
      depsLockFilePath: here('./package-lock.json'),
      runtime: lambda.Runtime.NODEJS_24_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      // Cognito gives up after 5 seconds.
      timeout: Duration.seconds(5),
      reservedConcurrentExecutions: copies?.signUp,
      environment: { TABLE: signUps.tableName },
      bundling: { format: OutputFormat.ESM, target: 'node24', minify: true, bundleAwsSDK: true },
      role,
      logGroup,
    })
    signUps.grant(role, 'dynamodb:PutItem')

    return new cognito.UserPool(this, 'Accounts', {
      selfSignUpEnabled: true,
      // The username is random and the email is an alias, so sign-up never says who has an account.
      signInAliases: { username: true, email: true },
      signInCaseSensitive: false,
      autoVerify: { email: true },
      keepOriginal: { email: true },
      accountRecovery: cognito.AccountRecovery.EMAIL_ONLY,
      mfa: cognito.Mfa.OFF,
      featurePlan: cognito.FeaturePlan.LITE,
      passwordPolicy: {
        minLength: 10,
        requireDigits: true,
        requireLowercase: false,
        requireUppercase: false,
        requireSymbols: false,
      },
      email: cognito.UserPoolEmail.withCognito(),
      userVerification: {
        emailStyle: cognito.VerificationEmailStyle.CODE,
        emailSubject: 'Your Internship Prep code',
        emailBody: 'Your code is {####}. If you did not ask for it, ignore this email.',
      },
      lambdaTriggers: { preSignUp },
      deletionProtection: true,
      removalPolicy: RemovalPolicy.RETAIN,
    })
  }
}
