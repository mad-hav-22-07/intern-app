export const REGION = 'ap-south-1'
/** The site's own address. The DNS of tensors.in is on Netlify, where Madhav adds our records by hand. */
export const SITE_HOST = 'prep.tensors.in'
/**
 * Sends everyone who opens a page at the function's address on to SITE_HOST. Turn it on once `npm run test:live` has
 * passed there: a release refuses it while SITE_HOST doesn't answer. To go back, turn it off and release again.
 */
export const MOVED = false
/** Aurora needs a network in two of them. */
export const ZONES = [`${REGION}a`, `${REGION}b`]

/**
 * The most copies of each function that may run at once. AWS sets this many aside for us, so a flood on our
 * site can't use up what the account's other projects share. 40 is 20 testers with two requests each, all
 * waiting for the database to wake.
 *
 * AWS keeps 100 for functions without a number of their own, so the account's limit must be at least 145
 * above what other projects have set aside. `npm run release` checks this. If the limit is too low, ask AWS
 * to raise "Concurrent executions" for Lambda. `null` deploys without a cap. It protects nobody, so use it
 * only if the account has nothing else on Lambda.
 */
export const COPIES: { api: number; signUp: number } | null = { api: 40, signUp: 5 }

/**
 * The most requests API Gateway lets through, against a flood that would cost $3.50 a million. 400 a second is all that
 * Lambda takes with 40 copies, 10 each, so less would turn away students there is room for. 800 may come at once: the
 * load plan counts 36 files on a first visit, so that is about 20 testers opening the site in the same second.
 */
export const REQUESTS = { aSecond: 400, atOnce: 800 }

/**
 * The most accounts that may be started in a day, by everyone together. Without it a script could start
 * thousands with made-up roll numbers: Cognito charges for each one after the first 10,000 in a month, and
 * stops at 50 emails a day for the whole AWS account. Raise it on a day when many students are invited.
 */
export const SIGN_UPS_PER_DAY = 30
