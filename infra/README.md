# The AWS setup

Everything here is made by CDK, which turns these TypeScript files into a list of AWS resources. You only need
this folder to put the site live. It has its own packages, so nobody else has to install them.

## First time

1. Sign in to AWS as `internapp-admin`, never as root. The commands below refuse root.
2. `npm --prefix infra ci`
3. `npm --prefix infra run bootstrap`, once per account. It makes a bucket and roles that CDK deploys with. They
   have our own name, `internapp`, so another project's CDK setup isn't touched.
4. `npm run release`

## Every release

`npm run release` from the main folder. It builds, shows what would change on AWS and waits for you to type `yes`.
Then it deploys the database and accounts, updates the tables, deploys the API, publishes the site and checks the
live address. If a step fails it stops there and says why. Running it again is safe.

Before you type `yes`, look for "destroy" or "replace" next to a database or a user pool. Either means losing data.

`npm --prefix infra test` checks all of this without AWS.

## What there is

| Stack | Holds | How often it changes |
| --- | --- | --- |
| `internapp-toolkit` | The bucket and roles CDK deploys with | Almost never |
| `internapp-data` | The database with its password and private network, the user pool, and the function and small table that limit sign-ups | Rarely. It can't be deleted by accident |
| `internapp-app` | The API on Lambda, the site's files in S3, and CloudFront in front of both | Every release |

- **The login travels as `x-login`.** CloudFront signs every request to Lambda, and Lambda refuses any it didn't
  sign, so nobody can go around CloudFront. The signature sits in `Authorization`, where the login used to be. Lambda
  also needs a hash of the body of every change. `src/lib/api.ts` sends both.
- **A flood stays ours.** `COPIES` in `settings.ts` is the most copies of our functions that can run at once. The
  rest of the account's Lambda capacity stays free for the other projects.
- **Waiting for the database.** The API waits 35 seconds for it to wake, Lambda allows 45 and CloudFront 50. After a
  day or more of sleep, AWS says waking can take over 30 seconds, so the first try may fail and the second work.
- **What a page may load** is in `content-security-policy.ts`. A new outside address has to be added there.

## What it costs

US dollars a month in Mumbai, before tax, from AWS's price lists of December 2026. The free allowances are shared by
the whole account, so the table counts them only where it says so.

| Part | Price | Nobody using it | 20 testers |
| --- | --- | --- | --- |
| [Database, while awake](https://aws.amazon.com/rds/aurora/pricing/) | $0.18 per unit-hour. Awake it uses 0.5 to 2 units, asleep none | $0 | $10.80 to $21.60 |
| [Database storage](https://aws.amazon.com/rds/aurora/pricing/) | $0.11 per GB, and $0.22 per million reads and writes | $0.11 | $0.33 |
| [Database backups](https://aws.amazon.com/rds/aurora/pricing/) | $0.023 per GB above the size of the database | $0.02 | $0.05 |
| [Database requests](https://aws.amazon.com/rds/aurora/pricing/) (Data API) | $0.397 per million | $0 | $0.24 |
| [Database password](https://aws.amazon.com/secrets-manager/pricing/) | $0.40 each, and $0.05 per 10,000 reads | $0.40 | $0.40 |
| [Lambda](https://aws.amazon.com/lambda/pricing/) | $0.0000133334 per GB-second, and $0.20 per million requests | $0 | $0.35 |
| [Logs and the Server tab](https://aws.amazon.com/cloudwatch/pricing/) | $0.67 per GB written, $0.03 per GB kept, $0.01 per 1,000 numbers read | $0 | $0.15 |
| [CloudFront](https://aws.amazon.com/cloudfront/pricing/pay-as-you-go/) | $0.109 per GB and $0.012 per 10,000 requests in India, after 1 TB and 10 million free | $0 | $0 inside the free allowance, or about $0.75 |
| [Files in S3](https://aws.amazon.com/s3/pricing/) | $0.025 per GB, $0.005 per 1,000 uploads | $0.01 | $0.02 |
| [Accounts](https://aws.amazon.com/cognito/pricing/) (Cognito Lite) | $0.0055 a student after 10,000 free | $0 | $0 inside the free allowance, or $0.11 |
| [Sign-up limit](https://aws.amazon.com/dynamodb/pricing/on-demand/) (DynamoDB) | $0.71 per million writes | $0 | $0 |
| **Total** | | **about $0.55** | **about $12 to $24** |

The 20-tester column is a guess, not a measurement: the database awake 4 hours a day for 30 days at 0.5 to 1 unit,
and 200 requests a day each, with 5 questions to the database per request. The database decides the bill. If something
kept it awake all month it would cost $66 at half a unit, and $263 at the 2 units it can't go above. Claude is extra when it is on.
