import type { Usage } from '../api/src/ai/claude'

/** Claude Haiku 5.5, in US dollars per million tokens, for requests of up to 100,000 tokens. */
const PRICE = { input: 0.1, cacheRead: 0.01, cacheWrite: 0.125, output: 0.5 }

export const costOf = (used: Usage) =>
  (used.input * PRICE.input + used.cacheRead * PRICE.cacheRead + used.cacheWrite * PRICE.cacheWrite + used.output * PRICE.output) / 1e6

export const describeUsage = (used: Usage) =>
  `${used.input} tokens in, ${used.cacheWrite} written to the cache, ${used.cacheRead} read from it, ${used.output} out. $${costOf(used).toFixed(5)}`
