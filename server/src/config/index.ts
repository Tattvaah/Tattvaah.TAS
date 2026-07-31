import { z } from 'zod'

/**
 * Configuration is validated once, at boot. A missing or malformed value stops
 * the process immediately with a readable message, rather than surfacing as a
 * confusing runtime error hours later.
 */

const bool = (def: boolean) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? def : v === 'true' || v === '1'))

const int = (def: number) =>
  z
    .string()
    .optional()
    .transform((v) => (v === undefined || v === '' ? def : Number(v)))
    .pipe(z.number().int().positive())

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: int(8080),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),

  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  DATABASE_POOL_MAX: int(10),
  DATABASE_SSL: bool(false),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  ACCESS_TOKEN_TTL_SECONDS: int(900),
  REFRESH_TOKEN_TTL_DAYS: int(30),

  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173')
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean)),
  COOKIE_DOMAIN: z.string().optional(),
  COOKIE_SECURE: bool(false),

  RATE_LIMIT_MAX: int(300),
  RATE_LIMIT_WINDOW: z.string().default('1 minute'),
  AUTH_RATE_LIMIT_MAX: int(10),

  EMAIL_DRIVER: z.enum(['log', 'smtp', 'resend', 'sendgrid', 'ses']).default('log'),
  EMAIL_FROM: z.string().default('TAS One Role <no-reply@example.com>'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: int(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  SENDGRID_API_KEY: z.string().optional(),
  AWS_REGION: z.string().optional(),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),

  STORAGE_DRIVER: z.enum(['local', 's3', 'azure', 'gcs']).default('local'),
  STORAGE_LOCAL_DIR: z.string().default('./var/uploads'),
  STORAGE_BUCKET: z.string().optional(),
  STORAGE_PUBLIC_BASE_URL: z.string().optional(),
  AZURE_STORAGE_CONNECTION_STRING: z.string().optional(),
  GCS_PROJECT_ID: z.string().optional(),
  GCS_KEY_FILE: z.string().optional(),

  AI_DRIVER: z
    .enum(['disabled', 'anthropic', 'openai', 'gemini', 'azure-openai'])
    .default('disabled'),
  AI_MODEL: z.string().optional(),
  AI_TIMEOUT_MS: int(30_000),
  AI_MAX_RETRIES: int(2),
  AI_FALLBACK_DRIVER: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  GEMINI_API_KEY: z.string().optional(),
  AZURE_OPENAI_ENDPOINT: z.string().optional(),
  AZURE_OPENAI_API_KEY: z.string().optional(),

  SEED_DEMO: bool(true),
})

export type Config = z.infer<typeof schema>

function load(): Config {
  const parsed = schema.safeParse(process.env)
  if (!parsed.success) {
    const lines = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`)
    console.error(`Invalid configuration:\n${lines.join('\n')}`)
    process.exit(1)
  }
  const cfg = parsed.data

  // Refuse to start production with development defaults still in place.
  if (cfg.NODE_ENV === 'production') {
    const problems: string[] = []
    if (cfg.JWT_SECRET.includes('dev-only') || cfg.JWT_SECRET.length < 32) {
      problems.push('JWT_SECRET must be a strong, unique value of 32+ characters')
    }
    if (!cfg.COOKIE_SECURE) problems.push('COOKIE_SECURE must be true')
    if (cfg.CORS_ORIGINS.some((o) => o.startsWith('http://'))) {
      problems.push('CORS_ORIGINS must use https')
    }
    if (problems.length > 0) {
      console.error(
        `Unsafe production configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`,
      )
      process.exit(1)
    }
  }
  return cfg
}

export const config = load()
export const isProd = config.NODE_ENV === 'production'
export const isTest = config.NODE_ENV === 'test'
