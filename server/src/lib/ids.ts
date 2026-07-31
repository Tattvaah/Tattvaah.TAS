import { randomBytes, randomUUID } from 'node:crypto'

export const uuid = (): string => randomUUID()

export const token = (bytes = 32): string => randomBytes(bytes).toString('base64url')

/** Short, human-quotable reference for support conversations. */
export const correlationId = (): string => randomBytes(8).toString('hex')
