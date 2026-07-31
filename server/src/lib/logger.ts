import pino from 'pino'
import { config, isProd } from '@/config/index.js'

/**
 * Structured logs. Credentials and tokens are redacted at the logger so a
 * careless log call cannot leak them.
 */
export const logger = pino({
  level: config.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers.cookie',
      'password',
      '*.password',
      '*.password_hash',
      '*.token',
      '*.refreshToken',
      '*.accessToken',
      '*.apiKey',
      'req.body.password',
      'req.body.currentPassword',
      'req.body.newPassword',
    ],
    censor: '[redacted]',
  },
  transport: isProd
    ? undefined
    : { target: 'pino/file', options: { destination: 1 } },
  base: { service: 'tas-api' },
})
