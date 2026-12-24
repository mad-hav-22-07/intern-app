import { RemovalPolicy } from 'aws-cdk-lib'
import { ManagedPolicy, Role, ServicePrincipal } from 'aws-cdk-lib/aws-iam'
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs'
import type { Construct } from 'constructs'
import { FUNCTION_LIMIT } from './permissions-stack'

/** A function's role and log. AWS's ready-made role may write to every log in the account; this one can't. */
export function roleWithLogs(scope: Construct, name: string) {
  const logGroup = new LogGroup(scope, `${name}Logs`, {
    retention: RetentionDays.ONE_MONTH,
    removalPolicy: RemovalPolicy.DESTROY,
  })
  const role = new Role(scope, `${name}Role`, {
    assumedBy: new ServicePrincipal('lambda.amazonaws.com'),
    permissionsBoundary: ManagedPolicy.fromManagedPolicyName(scope, `${name}Limit`, FUNCTION_LIMIT),
  })
  logGroup.grantWrite(role)
  return { role, logGroup }
}
