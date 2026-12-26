import { CfnOutput, Stack, type StackProps } from 'aws-cdk-lib'
import { Certificate, CertificateValidation } from 'aws-cdk-lib/aws-certificatemanager'
import type { Construct } from 'constructs'
import { SITE_HOST } from './settings'

/**
 * The certificate for the site's own address. On its own, because making it waits until the record AWS asks for is in
 * Netlify, where the domain's DNS is. A release of the site must not wait for that.
 */
export class DomainStack extends Stack {
  constructor(scope: Construct, id: string, props: StackProps) {
    super(scope, id, props)
    const certificate = new Certificate(this, 'Certificate', {
      domainName: SITE_HOST,
      validation: CertificateValidation.fromDns(),
    })
    new CfnOutput(this, 'CertificateArn', { value: certificate.certificateArn })
  }
}
