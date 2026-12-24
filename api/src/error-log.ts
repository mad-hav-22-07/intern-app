import { DrizzleQueryError } from 'drizzle-orm'
import type { PinoLoggerOptions } from 'fastify/types/logger'

const DATABASE_ERRORS = ['DatabaseErrorException', 'BadRequestException', 'ValidationException']

function causesOf(error: Error): Error[] {
  const chain = [error]
  while (chain.at(-1)!.cause instanceof Error && chain.length < 5) chain.push(chain.at(-1)!.cause as Error)
  return chain
}

/** Postgres puts its five-character code in `code`. Aurora's Data API writes it into the message instead. */
const sqlState = (error: Error) =>
  (error as { code?: unknown }).code ?? /SQLState: (\w{5})/.exec(error.message)?.[1]

/** The build shortens class names, so the one we look for is written out. */
const typeOf = (error: Error) => (error instanceof DrizzleQueryError ? 'DrizzleQueryError' : error.name)

const isFromDatabase = (error: Error) =>
  error instanceof DrizzleQueryError || 'severity' in error || DATABASE_ERRORS.includes(error.name)

/** Only the lines saying where in the code it happened. The start of a stack repeats the message. */
function placesIn({ stack = '', message }: Error) {
  const start = stack.indexOf(message)
  if (start < 0) return []
  return stack.slice(start + message.length).split('\n').filter((line) => line.startsWith('    at '))
}

/**
 * What the log may say about an error. A database error repeats the values of its query in its message,
 * its stack, its parameters and its cause, and those can name who wrote an anonymous post. So it is described
 * by its codes and by the statement, which has $1 where a value was. Every other field is left out.
 */
export function describeError(error: unknown) {
  if (!(error instanceof Error)) return { type: typeof error, message: 'Not an error object', stack: '' }
  const chain = causesOf(error)
  const fromDatabase = chain.some(isFromDatabase)
  const query = chain.find((e) => e instanceof DrizzleQueryError)?.query
  const constraint = chain.map((e) => (e as { constraint?: unknown }).constraint).find(Boolean)
  const types = chain.map((e) => [typeOf(e), sqlState(e)].filter(Boolean).join(' ')).join(', caused by ')
  return {
    type: typeOf(error),
    message: fromDatabase ? `The database refused or never answered: ${types}` : error.message,
    ...(fromDatabase ? { query, constraint } : chain.length > 1 && { causes: types }),
    stack: placesIn(error).join('\n'),
  }
}

/** Settings for the log that apply `describeError` to every error, wherever it is logged. */
export const errorsInLog: Pick<PinoLoggerOptions, 'hooks'> & { serializers: { err: typeof describeError } } = {
  serializers: { err: describeError },
  hooks: {
    // Given a bare error, the log would also copy its message next to the description.
    logMethod(args, write) {
      const [first, ...rest] = args as [unknown, ...unknown[]]
      if (first instanceof Error) write.apply(this, [{ err: first }, ...(rest.length ? rest : ['error'])] as never)
      else write.apply(this, args)
    },
  },
}
