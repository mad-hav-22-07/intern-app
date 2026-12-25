/**
 * The code of the 503 that says nothing was done yet, because the database is still waking. The same request can be
 * sent again. In a file without Zod, which every page would have to download with it.
 */
export const DATABASE_WAKING = 'database_waking'
