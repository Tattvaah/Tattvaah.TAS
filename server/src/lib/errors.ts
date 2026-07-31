/**
 * One error type for anything the client should see. Everything else becomes a
 * 500 with an opaque message, so internal detail never leaks.
 */
export class AppError extends Error {
  readonly statusCode: number
  readonly code: string
  readonly details?: unknown
  readonly expose = true

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message)
    this.name = 'AppError'
    this.statusCode = statusCode
    this.code = code
    this.details = details
  }
}

export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'bad_request', message, details)

export const unauthorized = (message = 'You need to sign in to do that.') =>
  new AppError(401, 'unauthorized', message)

export const forbidden = (message = 'You do not have permission to do that.') =>
  new AppError(403, 'forbidden', message)

export const notFound = (what = 'That') => new AppError(404, 'not_found', `${what} could not be found.`)

export const conflict = (message: string, details?: unknown) =>
  new AppError(409, 'conflict', message, details)

/** The request was well-formed but breaks a rule of the method. */
export const declined = (message: string, ruleCode: string) =>
  new AppError(422, 'declined', message, { ruleCode })

export const tooManyRequests = (message = 'Too many requests. Please slow down.') =>
  new AppError(429, 'rate_limited', message)

export const serviceUnavailable = (message: string, code = 'unavailable') =>
  new AppError(503, code, message)
