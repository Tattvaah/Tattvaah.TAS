import { z } from 'zod'

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().optional(),
})

export interface Page<T> {
  items: T[]
  nextCursor: string | null
  total?: number
}

/** Opaque keyset cursor. Keyset beats OFFSET: stable under concurrent writes. */
export function encodeCursor(value: { at: string; id: string }): string {
  return Buffer.from(`${value.at}|${value.id}`).toString('base64url')
}

export function decodeCursor(cursor: string): { at: string; id: string } | null {
  try {
    const [at, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|')
    if (!at || !id) return null
    if (Number.isNaN(new Date(at).getTime())) return null
    return { at, id }
  } catch {
    return null
  }
}

export function page<T extends { id: string }>(
  rows: T[],
  limit: number,
  cursorFieldOf: (row: T) => string,
): Page<T> {
  const hasMore = rows.length > limit
  const items = hasMore ? rows.slice(0, limit) : rows
  const last = items[items.length - 1]
  return {
    items,
    nextCursor: hasMore && last ? encodeCursor({ at: cursorFieldOf(last), id: last.id }) : null,
  }
}
