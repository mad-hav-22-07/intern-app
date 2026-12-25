import { DATABASE_WAKING } from '@shared/contracts/common'

/** An error the student is allowed to read. Anything else becomes a plain 500. */
export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export const notFound = (what: string) => new AppError(404, 'not_found', `${what} not found.`)
export const forbidden = (message: string) => new AppError(403, 'forbidden', message)
export const conflict = (message: string) => new AppError(409, 'conflict', message)
export const databaseWaking = () =>
  new AppError(503, DATABASE_WAKING, 'The site’s database is still starting up. Wait a minute and try again.')
export const badRequest = (message: string) => new AppError(400, 'bad_request', message)
