import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { config } from '@/config/index.js'
import { badRequest } from '@/lib/errors.js'
import { logger } from '@/lib/logger.js'

/**
 * File storage behind one interface. The local driver works with no credentials;
 * the cloud drivers need their SDK installed and fail loudly rather than
 * silently dropping a customer's document.
 */

export interface StoredObject {
  key: string
  size: number
  contentType: string
  checksum: string
}

const ALLOWED_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/csv',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
])

const MAX_BYTES = 25 * 1024 * 1024

export function validateUpload(filename: string, contentType: string, size: number): void {
  if (size <= 0) throw badRequest('That file is empty.')
  if (size > MAX_BYTES) throw badRequest('Files must be 25 MB or smaller.')
  if (!ALLOWED_TYPES.has(contentType)) throw badRequest(`Files of type ${contentType} are not accepted.`)
  if (/[\\/]|\.\./.test(filename)) throw badRequest('That file name is not allowed.')
}

/** Keys are generated, never taken from user input, so traversal is impossible. */
export function buildKey(orgId: string, roleId: string, filename: string): string {
  const safe = filename.replace(/[^A-Za-z0-9._-]/g, '_').slice(-80)
  return `${orgId}/${roleId}/${randomUUID()}-${safe}`
}

function localPath(key: string): string {
  const base = resolve(config.STORAGE_LOCAL_DIR)
  const full = resolve(join(base, key))
  if (!full.startsWith(base)) throw badRequest('Invalid storage key.')
  return full
}

export async function put(key: string, body: Buffer, contentType: string): Promise<StoredObject> {
  const checksum = createHash('sha256').update(body).digest('hex')

  switch (config.STORAGE_DRIVER) {
    case 'local': {
      const path = localPath(key)
      await mkdir(dirname(path), { recursive: true })
      await writeFile(path, body)
      break
    }
    case 's3':
      throw new Error(
        'S3 driver requires "@aws-sdk/client-s3". Install it and implement put/get/signed URLs in src/storage/index.ts.',
      )
    case 'azure':
      throw new Error(
        'Azure driver requires "@azure/storage-blob". Install it and implement put/get/signed URLs in src/storage/index.ts.',
      )
    case 'gcs':
      throw new Error(
        'GCS driver requires "@google-cloud/storage". Install it and implement put/get/signed URLs in src/storage/index.ts.',
      )
  }

  return { key, size: body.byteLength, contentType, checksum }
}

export async function get(key: string): Promise<Buffer> {
  if (config.STORAGE_DRIVER !== 'local') {
    throw new Error(`Download is not implemented for driver "${config.STORAGE_DRIVER}".`)
  }
  return readFile(localPath(key))
}

export async function remove(key: string): Promise<void> {
  if (config.STORAGE_DRIVER !== 'local') return
  await unlink(localPath(key)).catch(() => undefined)
}

/**
 * A short-lived URL for direct download. The local driver signs a path served by
 * the API; cloud drivers would return a provider-signed URL.
 */
export function signedUrl(key: string, ttlSeconds = 300): string {
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds
  const signature = createHash('sha256')
    .update(`${key}:${expires}:${config.JWT_SECRET}`)
    .digest('hex')
    .slice(0, 32)
  const base = config.STORAGE_PUBLIC_BASE_URL?.replace(/\/$/, '') ?? ''
  return `${base}/v1/files/${encodeURIComponent(key)}?expires=${expires}&signature=${signature}`
}

export function verifySignedUrl(key: string, expires: number, signature: string): boolean {
  if (!Number.isFinite(expires) || expires * 1000 < Date.now()) return false
  const expected = createHash('sha256')
    .update(`${key}:${expires}:${config.JWT_SECRET}`)
    .digest('hex')
    .slice(0, 32)
  return expected === signature
}

/**
 * Hook for a malware scanner. Nothing is marked clean by default when a scanner
 * is expected but absent — documents stay pending rather than being trusted.
 */
export async function scan(key: string): Promise<'clean' | 'infected' | 'skipped'> {
  logger.debug({ key }, 'virus scan hook (no scanner configured)')
  return 'skipped'
}
