import { REGION } from './settings'

/**
 * Everything the browser may load or call. A new outside address in `src/` has to be added here too.
 * `npm run test:features` runs the site under it.
 */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'none'",
  // The JavaScript judge builds the student's code with `new Function`, in a worker made from a Blob.
  // The hash is of the one script written in `index.html`. After changing that, `npm test` says the new one.
  "script-src 'self' 'unsafe-eval' 'sha256-Jh3zDd1UKxGT/3D7bR5D9bKlRNouQnrCWwrWWCqesms='",
  'worker-src blob:',
  "style-src 'self'",
  "font-src 'self'",
  // Company logos: Google answers with a redirect to one of its gstatic.com servers.
  "img-src 'self' data: https://www.google.com https://*.gstatic.com",
  `connect-src 'self' https://cognito-idp.${REGION}.amazonaws.com https://ce.judge0.com https://codeforces.com https://competeapi.vercel.app`,
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ')
