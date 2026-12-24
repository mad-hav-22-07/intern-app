export const REGION = 'ap-south-1'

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

/** Claude for Blue Book answers. `null` keeps it off, and the API then has no permission to call it. */
export const BEDROCK: { region: string; model: `global.${string}` } | null = null
