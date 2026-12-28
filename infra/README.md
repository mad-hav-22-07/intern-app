# The AWS setup

Everything here is made by CDK, which turns these TypeScript files into a list of AWS resources. You only need
this folder to put the site live. It has its own packages, so nobody else has to install them.

## First time

Run every command in a terminal, from the main folder of the project, one at a time.

1. **Keep two browser windows.** Root's MFA belongs to someone else, so stay signed in as root in your normal
   window and leave that window alone. Sign in to AWS as `internapp-admin`, with its MFA code, in a private window.
2. **Sign the laptop in:** `aws login --profile internapp --region ap-south-1`. It opens your normal window, where
   root is signed in. Don't choose root. Copy the address the command prints into the private window and choose
   `internapp-admin` there. This lasts up to 12 hours. After that, run it again.
3. **Check who you are:** `AWS_PROFILE=internapp aws sts get-caller-identity`. The `Arn` line must end in
   `user/internapp-admin`.
4. **Install the packages:** `npm ci`, then `npm --prefix infra ci`.
5. **Prepare the account:** `AWS_PROFILE=internapp npm --prefix infra run bootstrap`. It makes the
   limits, storage and roles that our releases use, all with our own name, so another project's CDK setup isn't
   touched. Once is enough, and running it again is safe. "When to prepare the account again" below says when to.
6. **Read what would be made:** `AWS_PROFILE=internapp npm run release -- --plan`. It changes nothing. The first time,
   everything should be new.
7. **Put it live:** `AWS_PROFILE=internapp npm run release -- --yes`. The last line is the site's address.
8. **Turn on the assistant and the feedback on cases** with one Claude key, as described below. Do it before you invite
   anyone. Until then the site says that these two aren't switched on, and the rest works. The interviewer uses the same
   key, but mock interviews are closed for now.
9. **Test the live site before you invite anyone:** `npm run test:live -- <the site's address>`. It makes four test
   accounts, uses the site for a few minutes in Chrome, then removes them and says what it removed. Don't run it while
   students are using the site: it puts two posts on the forum and deletes them, with any answer someone wrote to them.
10. **Sign up on the live site** with your own `@smail.iitm.ac.in` address, and sign in. The test can't read email, so
    this is the only check of the emailed code.
11. **Make yourself an admin.** In the private window, open CloudFormation in Mumbai, then `internapp-data`, then
    Outputs. Copy three values into `.env.local`: `DatabaseName` as `DB_NAME`, `ClusterArn` as `DB_CLUSTER_ARN` and
    `SecretArn` as `DB_SECRET_ARN`. Then run `AWS_PROFILE=internapp npm run make-admin -- <your roll> --live`.

## Our own address: prep.tensors.in

`tensors.in` is registered at GoDaddy, and its DNS is on Netlify, where another website runs. So AWS can't add records
for us. The release prints each one, and Madhav adds it by hand. A subdomain isn't bought or registered: it exists as soon
as its record does. Leave every other record in Netlify as it is.

The site goes on working at its old address (`….lambda-url.ap-south-1.on.aws`) all this time. To see where things stand,
run `AWS_PROFILE=internapp npm run release -- --plan`. It changes nothing, and prints the record that is needed next.

1. **Prepare the account again,** once: `AWS_PROFILE=internapp npm --prefix infra run bootstrap`. A release may not touch
   API Gateway before that, and leaves the new address out.
2. **Add the first record.** It proves to AWS that the domain is ours, so that AWS makes the certificate, which is what lets
   browsers open the address with `https`. In Netlify, open **Domains**, then `tensors.in`, then **Add new record**, and
   copy the type, name and value the release printed. Leave this record there for good, because AWS looks for it again
   whenever it renews the certificate. If a release says that there is no certificate yet, it asks for one and prints the record.
3. **Release again** once AWS has seen it, usually within half an hour. AWS gives up after 72 hours, and the release then
   says how to ask again. If it is still waiting after a few hours, look in Netlify for a `CAA` record on `tensors.in`: if
   there is one, it has to allow `amazon.com` too. There was none on 26 December 2026.
   This release puts the site live first and then connects the address. If the second part fails, AWS undoes only that
   part, and the next release tries it again.
4. **Add the second record** that this release prints. It leads `prep` to our site.
5. **Release a third time** once the address opens. It checks the new address like the old one. That can take an hour,
   because whoever asked for the address before the record was there is told "no such address" for that long.
6. **Try everything there:** `npm run test:live -- https://prep.tensors.in`.
7. **Move everyone.** Set `MOVED` to `true` in `settings.ts` and release. Whoever opens a page at the old address then lands
   on the same page at the new one. A tab that is still open there goes on working until its next reload.

Invite people only after step 7. A browser keeps its sign-in, drafts and unsent papers for one address, so whoever used the
old one signs in again and doesn't find those drafts. What is saved to the account is there. Always give the
whole link, with `https://`, because API Gateway doesn't answer `http://`.

**To go back,** set `MOVED` to `false` and release. Pages at the old address then open there again. The new address goes
on working beside it, so leave both records and the stacks as they are. If the new address itself is down, the old one
still answers, and only step 7 sends people away from it.

**Never release a version from before all this,** one without `MOVED` in `settings.ts`, once the address is connected. It would
delete the address, and a new one needs another second record in Netlify. Only a release from here on refuses to do that.

AWS renews the certificate by itself, about twice a year, as long as the first record is there.

## The Claude key

The assistant, the feedback on practice cases and the interviewer in mock interviews are Claude Haiku 5.5, through the
Claude API. They share one key. It is paid from the owner's own Claude account, not from AWS: the Max plan includes $100
of API credits a month, already linked. The Claude Console organization has a limit of $40 a month and no card, so there
is no other bill. When the credits or the limit run out, all three say so to students, and the rest of the site goes on:
cases keep their worked solution, and mock interviews their fixed questions. Leave auto-reload off and don't add a card.
"What Claude costs" below says how far the $40 goes.

**Mock interviews are closed for now,** so the interviewer asks Claude nothing and costs nothing: the API refuses every
request for one. `shared/interviewsOpen.ts` opens them again. What this page says about them is for then.

1. Open [API keys](https://platform.claude.com/keys/api-keys) in Claude Console and click **Create key**. If it first
   offers other ways to connect, click **Somewhere else**.
2. Name it `internapp-live`. Set **Expires** to **Never**, **Linked account** to your own name, marked **(you)**, and
   **Scope** to the workspace `internapp`. A key for the whole organization won't work here.
3. Create it and copy it. Claude Console shows it only once.
4. In the private AWS window, open Secrets Manager in Mumbai and the secret whose name starts with
   `internappClaudeKey`. Click **Retrieve secret value**. It says there is no value yet. Click **Set secret value**,
   paste the key and save. For a later key, click **Edit** instead.
5. Ask the assistant something on the live site. A new key works within five minutes, without a release.

Never paste the key into a chat, not even with Claude, or into a message or a file that Git keeps. If it may have
leaked, delete it on the API keys page, make a new one and paste that into the same secret.

**What leaves AWS:** the question, the chat so far, the role the student is preparing for and what the assistant looks
up go to Anthropic. So does an answer to a case when the student has it checked, with the case and our solution, and
a mock interview with Claude, with our notes on its questions. No name,
email or roll number is added. Anthropic normally deletes them
[within 30 days](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data).
See what it has cost on the [Cost](https://platform.claude.com/spending/cost) page, and the limit under
[Spend limits](https://platform.claude.com/spending/spend-limits).

## Every release

1. `AWS_PROFILE=internapp npm run release -- --plan` shows what would change. Look for "destroy" or "replace" next to a
   database or a user pool. Either means losing data, so stop and ask.
2. `AWS_PROFILE=internapp npm run release -- --yes` deploys the database and accounts, updates the tables, deploys the
   API with the site in it, and checks the live address.

The address stays the same from release to release, unless `internapp-app` is deleted and made again. The old
files are gone at once, so a tab that was open during a release reloads itself, a second or two later, on the next page
it opens.

If a step fails, it stops there and says why. Fix that and run it again. If the very first deploy of a stack fails,
AWS keeps a half-made one that has to be cleared before another try, and the release says how.

`npm --prefix infra test` checks all of this without AWS.

### Going back to the version before

For when a release breaks something that can't be fixed quickly.

1. If `prep.tensors.in` is connected, the commit must have `MOVED` in `infra/settings.ts`. An older one deletes that address.
   Put the last good commit in a folder of its own: `git worktree add ../intern-app-before <commit>`, then
   `cd ../intern-app-before`.
2. `npm ci`, then `npm --prefix infra ci`.
3. `AWS_PROFILE=internapp npm run release -- --plan`, read it, and then the same with `--yes`.

**Leave the tables as they are.** The older code works on the newer tables, and what students saved in between stays and
shows again once the new version is back. This was tried on a laptop for commit `c563896` on the tables of 0005. It
holds only while migrations add things: one that removes or renames a column needs a plan of its own.

For a short time during a release the site may show raw text in place of pages, if the way Lambda sends replies changes
with it (`invokeMode` in `app-stack.ts`), as from `c563896` to the version after it and back. So release when few people
are on the site.

When `api/data/questions` has changed, a student in the middle of a paper has to start it again, and a challenge that
only one friend has finished gives the other one different questions. Release when nobody is in either.

## When to prepare the account again

Run the command in step 5 again when `permissions-stack.ts` changes, or when another project gets a new network (VPC)
in Mumbai. The list of networks a release may never change is made when that command runs.

If the very first run fails, it can leave an empty bucket named `cdk-internapp-assets-`, the account number and
`-ap-south-1`. Delete that bucket in the S3 console before you try again.

If a release stops with "not authorized", the message names the missing permission. Add it in `permissions-stack.ts`,
run step 5 again, and then the release.

## What a release can and can't touch

A release may change only what has our name or the tag `project=internapp`. It can't start, stop or delete a server,
change another project's database, bucket, function or network, or make users and keys. This limits releases, not
your own `internapp-admin` sign-in, which can still do everything. AWS has no way to close these gaps:

- A release may still use CloudFront, for the public launch. Two of its small settings, origin access controls and
  response headers policies, have no names or tags to limit by, so a mistake in our files could change another
  project's.
- A user pool or CloudFront site of another project that has no `project` tag could be marked as ours, but only if
  someone wrote its id into our files.
- An API in API Gateway is ours by its tag, and AWS can't limit who gets a tag. One of another project could be marked as
  ours, but only by a command of its own: our files can't name it. A release can also read the settings of the others' APIs.
- CDK's lookup role can read most of the account and change nothing. Anyone in the account who may take on roles can
  use it. That is how CDK makes it.

## What there is

| Stack | Holds | How often it changes |
| --- | --- | --- |
| `internapp-permissions` | The most that a release and our functions may do in the shared account | Almost never |
| `internapp-toolkit` | The bucket and roles CDK deploys with | Almost never |
| `internapp-data` | The database with its password and private network, the user pool, the function and small table that limit sign-ups, and the secret for the Claude key | Rarely. It can't be deleted by accident |
| `internapp-domain` | The certificate for `prep.tensors.in`. On its own, because making it waits for a record in Netlify | Never |
| `internapp-app` | One Lambda function, which answers `/api` and sends the site's files, open to the internet at its own address. In front of it, once there is a certificate, API Gateway with `prep.tensors.in` | Every release |

- **API Gateway only passes things on.** Both addresses reach the same function, and `api/src/gateway.ts` gives the two kinds
  of request one form, so sign-in, limits and security headers are the same. Limits count by student, and nothing trusts an IP
  address or the name of the host. It has to be a REST API, the only kind that sends Claude's reply on as it is written.
- **At most 400 requests a second** through API Gateway, and 800 at once: `REQUESTS` in `settings.ts`, which says why.
- **When all copies are busy,** Lambda says so with a 429 at the old address. API Gateway makes it a 500 and gives the
  same answer when our code broke off part-way, perhaps after saving. So we have it add Lambda's own status, as `lambda`.
  The site asks again for a page or a list after any of these, but sends a save again only if `lambda` is 429.
- **No CloudFront yet,** because AWS Support has to verify the account before it may be used, which can take days.
- **The login travels as `x-login`, and every change with a hash of its body,** because CloudFront may be put in front
  for the public launch, and it would need both.
- **The site is packed with the API.** `npm run build:api` builds it, compresses it once and puts it in
  `dist-api/site`. The function adds the id of our user pool to the page, so the files don't depend on it and what you
  say yes to is what goes out. `api/src/site.ts` sends the files and has the security headers.
- **A flood of our site can't use up the other projects' Lambda.** `COPIES` in `settings.ts` is the most copies of our
  functions that can run at once, and Lambda takes at most 10 requests a second for each. This holds for Lambda only.
  Cognito's limits on requests per second are shared by every user pool in the account and region, and the browser
  calls Cognito directly.
- **Before many people arrive at once,** open the forum yourself a minute earlier. That wakes the database. Each reply
  that Claude is writing keeps one of the 40 copies busy. When all are busy, pages and files are refused too. The site
  repeats its own requests up to 3 times, and reloads itself up to twice for a refused file. Someone whose page itself was
  refused sees a short error in curly brackets and has to reload. Tell a group so before it comes: "If you see a line of
  text in curly brackets, reload the page."
- **30 new accounts a day, for everyone together.** `SIGN_UPS_PER_DAY` in `settings.ts` stops a script from starting
  thousands of made-up accounts, which Cognito would charge for. It doesn't stop a stranger from using up the 30, and
  then nobody can sign up until midnight in India. It doesn't count emails for a repeated code or a forgotten
  password, and Cognito sends only 50 emails a day for the whole AWS account. Sign-ups that are started and never
  finished count too.
- **The database sleeps after 30 minutes without visitors** (`infra/data-stack.ts`), and sleeping costs nothing. Changing
  that number changes the database in place: AWS doesn't replace or restart it. Every quiet spell costs up to $0.04 more
  than with 5 minutes, which is the shortest AWS allows. Opening the sign-in page starts waking it, so much of the wait
  is over by the time someone has typed a password.
- **Waiting for the database.** The API says at once that it is waking, and the site asks again for a minute. After a day or
  more of sleep, AWS says waking can take over 30 seconds. A release waits 35 seconds for each statement.
- **What a page may load** is in `content-security-policy.ts`. A new outside address has to be added there.

## What it costs

US dollars a month in Mumbai, before tax, from AWS's price lists of December 2026. The free allowances are shared by
the whole account, so the table counts them only where it says so.

| Part | Price | Nobody using it | 20 testers |
| --- | --- | --- | --- |
| [Database, while awake](https://aws.amazon.com/rds/aurora/pricing/) | $0.18 per unit-hour. Awake it uses 0.5 to 2 units, asleep none | $0 | $23.20 to $34 |
| [Database storage](https://aws.amazon.com/rds/aurora/pricing/) | $0.11 per GB, and $0.22 per million reads and writes | $0.11 | $0.33 |
| [Database backups](https://aws.amazon.com/rds/aurora/pricing/) | $0.023 per GB above the size of the database | $0.02 | $0.05 |
| [Database requests](https://aws.amazon.com/rds/aurora/pricing/) (Data API) | $0.397 per million | $0 | $0.45 |
| [Database password and Claude key](https://aws.amazon.com/secrets-manager/pricing/) | $0.40 each, and $0.05 per 10,000 reads | $0.80 | $0.80 |
| [Lambda](https://aws.amazon.com/lambda/pricing/) | $0.0000133334 per GB-second, and $0.20 per million requests | $0 | $1.40 |
| [API Gateway](https://aws.amazon.com/api-gateway/pricing/), in front of `prep.tensors.in` | $3.50 per million requests | $0 | $1.05 |
| [Logs and the Server tab](https://aws.amazon.com/cloudwatch/pricing/) | $0.67 per GB written, $0.03 per GB kept, $0.01 per 1,000 numbers read | $0 | $0.18 |
| [Data sent out of Lambda](https://aws.amazon.com/ec2/pricing/on-demand/#Data_Transfer), at the EC2 rate | $0.1093 per GB after 100 GB a month free for the whole account. Data coming in is free | $0 | $0 inside the free allowance, or about $0.35 |
| [Uploaded releases in S3](https://aws.amazon.com/s3/pricing/) | $0.025 per GB, $0.005 per 1,000 uploads | $0.01 | $0.02 |
| [Accounts](https://aws.amazon.com/cognito/pricing/) (Cognito Lite) | $0.0055 a student after 10,000 free | $0 | $0 inside the free allowance, or $0.11 |
| [Sign-up limit](https://aws.amazon.com/dynamodb/pricing/on-demand/) (DynamoDB) | $0.71 per million writes | $0 | $0 |
| **Total** | | **about $0.95** | **about $27 to $39** |

The 20-tester column is a guess, not a measurement: 200 requests a day each and normal use of Claude, with 5
questions to the database per request, and the database in use 4 hours a day for 30 days at 0.5 to 1 unit.

- Every open page also asks for new challenges, every 10 seconds in use and every 30 otherwise. That is about 300 more
  requests a day each, with 3 questions to the database. It goes on until 30 minutes after the page was last used, so a
  page left open keeps the database awake that much longer. After each of 5 quiet spells a day, at half a unit, that is
  $6.75.
- After each of these spells the database also waits 30 minutes before it sleeps, and not 5, which is another $5.60.

The database decides the normal bill.

### What Claude costs

This comes out of the API credits, not the AWS bill. While mock interviews are closed, leave their row out: normal use is
then about $4 a month, and one student can cost about 18 cents a day at most. For 20 students and 30 days, in US dollars:

| | Normal use, as a guess | Every limit used up, at ordinary length | Every limit used up, all as long as it can be |
| --- | --- | --- | --- |
| Assistant, 12 questions a day each | $1.45 for 4 a day | $4.50 | $30 |
| Checks of answers to cases, 10 a day each | $2.40 for 2 a day | $12 | $24 |
| Mock interviews, 2 a day each | $1.65 for one every other day | $7 | $46 |
| **Together** | **about $5.50** | **about $23** | **about $100** |

**Against the limit of $40 a month in Claude Console:** normal use takes about a seventh of it, and even 20 students
who use up every limit each day stay under it. By the same guess, about 145 students fit at normal use. More than 35
who use up everything don't, so look at the limits below again before the public launch.

The last column doesn't fit: at that rate the $40 is gone after 12 days. Someone can also waste money on purpose,
with failing checks and the same answer sent again and again.

**The most one student can cost is about 75 cents a day:** 57 cents for two interviews, 11 for checks and 7 for the
assistant. That takes a script such as Tamil, where the same number of letters can be far more tokens. In English it is
about 40 cents. One student alone would need more than seven weeks to use up the $40, but all 20 together less than
three days. `MAX_SAID` keeps an interview from costing more: it limits what was said to 60,000 bytes, which has room for
every answer at its full length in English, or about 20,000 Tamil letters. It also keeps every request under 100,000
tokens. From there on Claude costs five times as much for each.

The limit holds in every case. Once it is reached, all three stop for everyone until the next month, or until you
raise it. The rest of the site goes on. Look at the [Cost](https://platform.claude.com/spending/cost) page once a
week. If it is over $10 in a week, lower the limits a day: `DAILY_LIMIT` in `service.ts` of `assistant` and of
`feedback`, both in `api/src/modules/`, and `INTERVIEWS_A_DAY` in `shared/contracts/interviews.ts`.

All of this is worked out from the longest texts our code allows, and nothing was measured with a real key. It
counts 2.5 characters a token, [as Anthropic does](https://platform.claude.com/docs/en/models/haiku-5-5/overview),
and that page's prices: $0.10 per million tokens read and $0.50 per million written, thinking included. Claude keeps
the rules for five minutes, at a quarter more, and then reads them again for a tenth. `npm run try:assistant` and
`npm run try:feedback` print the real numbers, for about 3 and 6 cents. `npm run try:interviews` does too, for
conversations in a file.

**One question to the assistant**, at the most. The limits are in `api/src/modules/assistant/`:

| | Tokens |
| --- | --- |
| Request 1 reads the rules and tools (2,500), the chat so far (1,800) and the question (250) | 4,550 |
| Request 2 reads that again, everything looked up (4,000) and what Claude wrote before (2,000) | 10,550 |
| Request 3 reads the same | 10,550 |
| All of it, if it is all kept and never read again, at $0.125 per million | 25,650, or $0.0032 |
| Writing and thinking in all three together, at $0.50 per million | 2,000, or $0.0010 |
| **One question** | **$0.0042** |

An ordinary question makes two requests, reads most of the rules from what is kept, and costs about $0.0006.

**One check of an answer to a case.** The limits are in `api/src/modules/feedback/`:

| | Tokens | Ordinary | Most |
| --- | --- | --- | --- |
| The rules and the form of the reply, kept for five minutes, at $0.125 per million | 5,100 | $0.0006 | $0.0006 |
| The case, our solution and the answer, at $0.10 per million | 1,300, or 3,500 for the longest | $0.0001 | $0.0004 |
| Thinking and the feedback, at $0.50 per million | 2,500 as a guess, or 6,000 at most | $0.0013 | $0.0030 |
| **One check** | | **$0.0020** | **$0.0040** |

A failed check isn't counted for the student, but Claude may charge for it. After 10 of those in a day the student
has to wait until midnight, so failures could at worst cost as much again.

**One mock interview.** The limits are `MAX_CALLS`, `MAX_REVIEWS` and `MAX_SAID` in `api/src/modules/interviews/service.ts`, and the
tokens in `claude.ts` beside it:

| | Turns, hints and reviews | Read | Written | Cost |
| --- | --- | --- | --- | --- |
| Typical: 3 questions, 6 answers of 70 words | 6, 1 and 1 | 32,000 tokens | 4,600 | $0.0055 |
| Longest: 5 questions, 14 answers of 500 words | 14, 10 and 1 | 285,000 | 20,400 | $0.039 |
| Every request the limits allow, each as long as it can be, in English | 36 and 4 reviews | 960,000 | 78,000 | $0.13 |
| The same in a script with a token for every byte, which is the most there can be | 36 and 4 reviews | 2,450,000 | 78,000 | $0.29 |

On AWS, each reply keeps one of the 40 copies busy while Claude writes, for 45 seconds at most, even if the student
closes the page. At 8 seconds each, normal use adds about $0.65 a month, which is in the Lambda line above. With every
limit used up it is about $2.50.

### If something goes wrong

AWS never stops at an amount by itself. Only the first one below has a ceiling. The others are examples.

| What happens | Cost |
| --- | --- |
| Something keeps the database awake all month | $66 at half a unit, $263 at the 2 units it can't go above |
| Someone without an account opens the sign-in page all month to wake the database | About $95, by waiting each time until it sleeps again, because it works hardest just after waking. Asking more often costs less: it then stays awake at half a unit, and each copy of the API asks it once a minute at most, which adds under $10 |
| Someone downloads our largest file as fast as our 40 copies allow, 400 times a second | About $540 a day, and about $13,000 if nobody stops it for a month. It also uses up the free 100 GB the other projects share |
| Someone sends the API 400 requests a second all month | About $2,850: $1,380 for the time, $210 for the requests, $140 for the data and up to about $1,100 for the log. Lambda refuses anything faster, and refusing is free. Through `prep.tensors.in` it is about $3,100 more for API Gateway |
| Someone floods sign-up all month | About $600, mostly for the table that counts sign-ups. No extra accounts are made |

### Switch the site off

1. In the private window, open Lambda in Mumbai, then **Functions**, then the one whose name starts with
   `internapp-app-Api`.
2. Open the **Configuration** tab, then **Concurrency** in the list on the left, which may be
   called **Concurrency and recursion detection**. Under **Concurrency**, click **Edit**.
3. Choose **Reserve concurrency**, type `0` and click **Save**.

Within moments every visitor gets an error, nothing runs and nothing is lost. To bring the site back, do the same with
`40`. A release doesn't do that for you.

This doesn't stop a flood of sign-ups, which goes straight to Cognito. For that, open the user pool in Cognito and turn
off self-registration on its **Sign-up** page. Turn it on again by hand afterwards.
