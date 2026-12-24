import { DrizzleQueryError } from 'drizzle-orm'
import type { PinoLoggerOptions } from 'fastify/types/logger'

const DATABASE_ERRORS = ['DatabaseErrorException', 'BadRequestException', 'ValidationException']

/** The error and every one inside it, each once, since two can name each other as the cause. */
function errorsIn(error: Error): Error[] {
  const found = new Set([error])
  for (const e of found) {
    for (const inner of [e.cause, ...((e as Partial<AggregateError>).errors ?? [])]) {
      if (inner instanceof Error) found.add(inner)
    }
  }
  return [...found]
}

/** Postgres puts its five-character code in `code`. Aurora's Data API writes it into the message instead. */
const sqlState = (error: Error) =>
  (error as { code?: unknown }).code ?? /SQLState: (\w{5})/.exec(error.message)?.[1]

/** The build shortens class names, so the one we look for is written out. */
const typeOf = (error: Error) => (error instanceof DrizzleQueryError ? 'DrizzleQueryError' : error.name)

const isFromDatabase = (error: Error) =>
  error instanceof DrizzleQueryError || 'severity' in error || DATABASE_ERRORS.includes(error.name)

/** Node.js quotes the value it stumbled over, such as text that isn't JSON or a header it can't send. */
const withoutValues = (error: Error) =>
  error instanceof SyntaxError
    ? 'Some text could not be read. It is left out here.'
    : error.message.replace(/(?<!\w)["'`].*["'`]/s, '"..."')

/** Only the lines saying where in the code it happened. The start of a stack repeats the message. */
function placesIn({ stack = '', message }: Error) {
  const start = stack.indexOf(message)
  if (start < 0) return []
  return stack.slice(start + message.length).split('\n').filter((line) => line.startsWith('    at '))
}

/**
 * What the log may say about an error. A database error repeats the values of its query in its message,
 * its stack, its parameters and its cause, and those can name who wrote an anonymous post. So it is described
 * by its codes and by the statement, which has $1 where a value was. Any other error keeps its message, without
 * what is in quotes. Every other field is left out.
 */
export function describeError(error: unknown) {
  if (!(error instanceof Error)) return { type: typeof error, message: 'Not an error object', stack: '' }
  const chain = errorsIn(error)
  const fromDatabase = chain.some(isFromDatabase)
  const query = chain.find((e) => e instanceof DrizzleQueryError)?.query
  const constraint = chain.map((e) => (e as { constraint?: unknown }).constraint).find(Boolean)
  const types = chain.map((e) => [typeOf(e), sqlState(e)].filter(Boolean).join(' ')).join(', caused by ')
  return {
    type: typeOf(error),
    message: fromDatabase ? `The database refused or never answered: ${types}` : withoutValues(error),
    ...(fromDatabase ? { query, constraint } : chain.length > 1 && { causes: types }),
    stack: placesIn(error).join('\n'),
  }
}

/** Settings for the log that apply `describeError` to every error, wherever it is logged. */
export const errorsInLog: Pick<PinoLoggerOptions, 'hooks'> & { serializers: { err: typeof describeError } } = {
  serializers: { err: describeError },
  hooks: {
    // Without words of its own, a line about an error would also get the error's message as it was.
    logMethod(args, write) {
      const [first, ...rest] = args as [unknown, ...unknown[]]
      const details = first instanceof Error ? { err: first } : first
      const isBare = !rest.length && details instanceof Object && 'err' in details
      write.apply(this, (isBare ? [details, 'error'] : [details, ...rest]) as never)
    },
  },
}
