# Grafana dashboard for the live site

`internapp-server.json` shows load, delay, errors, the database, sign-ins and the slowest addresses.
Grafana only draws the charts. The numbers stay in CloudWatch, AWS's own monitoring, and Grafana
asks for them each time someone opens the page. Hover over the i on a panel to see what is normal.

Admin → Server in the site shows the same measures without Grafana. Use this when you want to see
how they changed through the day.

## Which one to use

Prices were read on 24 December 2026.

| | Price for three people | What to know |
| --- | --- | --- |
| [Grafana Cloud, free plan](https://grafana.com/pricing/) | $0 | Three people a month at most. Needs an account with Grafana and a read-only role in our AWS account. |
| [Amazon Managed Grafana](https://aws.amazon.com/grafana/pricing/) | $19 a month: $9 for one editor, $5 for each of two viewers | Free for the first 90 days. Not offered in Mumbai, so it would run in Singapore. Sign-in needs AWS IAM Identity Center or another SAML login service. |
| [CloudWatch dashboards](https://aws.amazon.com/cloudwatch/pricing/) | $0 for the first three in the account, then $3 a month each | No Grafana. Other projects in the account may already use the free three. Everyone who looks needs an AWS login. This file can't be imported there. |

**Use Grafana Cloud's free plan.** It costs nothing for three people, and nobody needs a login to an
AWS account that also runs other projects.

AWS charges a little for each look, whichever Grafana is used: $0.01 for every 1,000 metrics, and this
page asks for 13. A hundred looks a day comes to about $0.40 a month. Left refreshing every 5 minutes
all month, it is about $1.10. Searching the log costs $0.0067 per GB, which is next to nothing at our
size. That is why the dashboard doesn't refresh by itself. Looking at it never wakes the database.

## What Grafana is allowed to do

Give Grafana a role of its own with this policy and nothing else. Put the role in an `internapp-*`
CDK stack, and ask Madhav before adding it. Replace `ACCOUNT_ID` and `LOG_GROUP`.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "cloudwatch:GetMetricData",
        "cloudwatch:ListMetrics",
        "logs:DescribeLogGroups",
        "logs:StopQuery"
      ],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": ["logs:StartQuery", "logs:GetQueryResults"],
      "Resource": [
        "arn:aws:logs:ap-south-1:ACCOUNT_ID:log-group:LOG_GROUP",
        "arn:aws:logs:ap-south-1:ACCOUNT_ID:log-group:LOG_GROUP:*"
      ]
    }
  ]
}
```

The log group is written both ways because AWS's own pages give both.

This can't change anything, or read the database. It can read our API's log and no other. AWS has no way
to limit the first four actions to one project, so whoever uses this Grafana could also see the names
and metrics of the other projects in the account. The dashboard's lists hide those names, except for
user pools, whose names are random.

## Setting it up

The site has to be live and used at least once, or there is nothing to choose from in the lists.

1. In Grafana, open Connections → Add new connection → CloudWatch, and add a data source.
2. For authentication choose Grafana Assume Role. The page then shows Grafana's AWS account number and an
   external ID. Create the role in AWS with both of them in its trust policy, and paste the role's ARN
   back into Grafana. Keep the external ID in the policy: without it, other Grafana customers could use
   the role. ([Grafana's instructions](https://grafana.com/docs/grafana/latest/datasources/aws-cloudwatch/aws-authentication/))
3. Set the default region to `ap-south-1` and press Save & test. Both lines should say it worked.
4. Open Dashboards → New → Import and upload `internapp-server.json`.
5. Check the lists at the top. Function, log group and database pick ours if the name starts with
   `internapp`, or for the log group, contains it. Choose the user pool and app client by hand if the
   account has more than one.

Grafana's documents don't say whether the free plan includes Assume Role. If it's missing from the
list, stop and ask Madhav. The other way is a long-lived AWS key kept in Grafana.

## Changing it

Change the dashboard in Grafana, then export it as JSON over this file. Three panels read the request
log and need `route`, `status`, `ms` and `dbMs`, which are written in `api/src/traffic.ts`. If one is
renamed there, rename it here too.
