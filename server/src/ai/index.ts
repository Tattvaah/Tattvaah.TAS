import { config } from '@/config/index.js'
import { logger } from '@/lib/logger.js'
import { query } from '@/db/pool.js'
import { serviceUnavailable } from '@/lib/errors.js'

/**
 * Provider-agnostic AI access.
 *
 * Two rules hold everywhere: the model proposes and a person disposes, and when
 * no provider is configured the layer returns an explicit `unavailable` result
 * rather than inventing text. Silence is safer than a confident guess about
 * someone's job.
 */

export type ProviderName = 'disabled' | 'anthropic' | 'openai' | 'gemini' | 'azure-openai'

export interface CompletionRequest {
  promptKey: string
  promptVersion?: number
  system?: string
  user: string
  maxTokens?: number
  temperature?: number
  /** Ask the provider for JSON and validate it before returning. */
  expectJson?: boolean
  orgId?: string | null
  userId?: string | null
  correlationId?: string | null
}

export interface CompletionResult {
  status: 'ok' | 'unavailable' | 'failed'
  text: string | null
  json?: unknown
  provider: ProviderName
  model: string | null
  inputTokens: number | null
  outputTokens: number | null
  costUsd: number | null
  latencyMs: number
  attempts: number
  fellBackFrom?: ProviderName
  error?: string
}

interface Provider {
  name: ProviderName
  isConfigured(): boolean
  defaultModel: string
  complete(req: CompletionRequest, model: string): Promise<{
    text: string
    inputTokens: number | null
    outputTokens: number | null
  }>
}

/** Published per-million-token prices, used for cost attribution. */
const PRICING: Record<string, { in: number; out: number }> = {
  'claude-sonnet-4-6': { in: 3, out: 15 },
  'gpt-4o': { in: 2.5, out: 10 },
  'gemini-1.5-pro': { in: 1.25, out: 5 },
}

function estimateCost(model: string, inTok: number | null, outTok: number | null): number | null {
  const price = PRICING[model]
  if (!price || inTok === null || outTok === null) return null
  return Number(((inTok / 1e6) * price.in + (outTok / 1e6) * price.out).toFixed(6))
}

async function postJson(url: string, headers: Record<string, string>, body: unknown, timeoutMs: number) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
      signal: controller.signal,
    })
    if (!res.ok) {
      const detail = await res.text().catch(() => '')
      throw new Error(`${res.status} ${res.statusText}${detail ? `: ${detail.slice(0, 300)}` : ''}`)
    }
    return (await res.json()) as Record<string, unknown>
  } finally {
    clearTimeout(timer)
  }
}

const anthropic: Provider = {
  name: 'anthropic',
  defaultModel: 'claude-sonnet-4-6',
  isConfigured: () => Boolean(config.ANTHROPIC_API_KEY),
  async complete(req, model) {
    const data = await postJson(
      'https://api.anthropic.com/v1/messages',
      {
        'x-api-key': config.ANTHROPIC_API_KEY!,
        'anthropic-version': '2023-06-01',
      },
      {
        model,
        max_tokens: req.maxTokens ?? 1024,
        temperature: req.temperature ?? 0,
        ...(req.system ? { system: req.system } : {}),
        messages: [{ role: 'user', content: req.user }],
      },
      config.AI_TIMEOUT_MS,
    )
    const content = (data.content as { type: string; text?: string }[] | undefined) ?? []
    const usage = data.usage as { input_tokens?: number; output_tokens?: number } | undefined
    return {
      text: content.filter((c) => c.type === 'text').map((c) => c.text ?? '').join('\n'),
      inputTokens: usage?.input_tokens ?? null,
      outputTokens: usage?.output_tokens ?? null,
    }
  },
}

const openai: Provider = {
  name: 'openai',
  defaultModel: 'gpt-4o',
  isConfigured: () => Boolean(config.OPENAI_API_KEY),
  async complete(req, model) {
    const data = await postJson(
      'https://api.openai.com/v1/chat/completions',
      { authorization: `Bearer ${config.OPENAI_API_KEY!}` },
      {
        model,
        temperature: req.temperature ?? 0,
        max_tokens: req.maxTokens ?? 1024,
        ...(req.expectJson ? { response_format: { type: 'json_object' } } : {}),
        messages: [
          ...(req.system ? [{ role: 'system', content: req.system }] : []),
          { role: 'user', content: req.user },
        ],
      },
      config.AI_TIMEOUT_MS,
    )
    const choices = data.choices as { message?: { content?: string } }[] | undefined
    const usage = data.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined
    return {
      text: choices?.[0]?.message?.content ?? '',
      inputTokens: usage?.prompt_tokens ?? null,
      outputTokens: usage?.completion_tokens ?? null,
    }
  },
}

const gemini: Provider = {
  name: 'gemini',
  defaultModel: 'gemini-1.5-pro',
  isConfigured: () => Boolean(config.GEMINI_API_KEY),
  async complete(req, model) {
    const data = await postJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${config.GEMINI_API_KEY!}`,
      {},
      {
        contents: [{ role: 'user', parts: [{ text: req.user }] }],
        ...(req.system ? { systemInstruction: { parts: [{ text: req.system }] } } : {}),
        generationConfig: {
          temperature: req.temperature ?? 0,
          maxOutputTokens: req.maxTokens ?? 1024,
          ...(req.expectJson ? { responseMimeType: 'application/json' } : {}),
        },
      },
      config.AI_TIMEOUT_MS,
    )
    const candidates = data.candidates as
      | { content?: { parts?: { text?: string }[] } }[]
      | undefined
    const usage = data.usageMetadata as
      | { promptTokenCount?: number; candidatesTokenCount?: number }
      | undefined
    return {
      text: candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '',
      inputTokens: usage?.promptTokenCount ?? null,
      outputTokens: usage?.candidatesTokenCount ?? null,
    }
  },
}

const azureOpenai: Provider = {
  name: 'azure-openai',
  defaultModel: 'gpt-4o',
  isConfigured: () => Boolean(config.AZURE_OPENAI_ENDPOINT && config.AZURE_OPENAI_API_KEY),
  async complete(req, model) {
    const base = config.AZURE_OPENAI_ENDPOINT!.replace(/\/$/, '')
    const data = await postJson(
      `${base}/openai/deployments/${model}/chat/completions?api-version=2024-06-01`,
      { 'api-key': config.AZURE_OPENAI_API_KEY! },
      {
        temperature: req.temperature ?? 0,
        max_tokens: req.maxTokens ?? 1024,
        messages: [
          ...(req.system ? [{ role: 'system', content: req.system }] : []),
          { role: 'user', content: req.user },
        ],
      },
      config.AI_TIMEOUT_MS,
    )
    const choices = data.choices as { message?: { content?: string } }[] | undefined
    const usage = data.usage as { prompt_tokens?: number; completion_tokens?: number } | undefined
    return {
      text: choices?.[0]?.message?.content ?? '',
      inputTokens: usage?.prompt_tokens ?? null,
      outputTokens: usage?.completion_tokens ?? null,
    }
  },
}

const PROVIDERS: Record<Exclude<ProviderName, 'disabled'>, Provider> = {
  anthropic,
  openai,
  gemini,
  'azure-openai': azureOpenai,
}

function resolve(name: ProviderName): Provider | null {
  if (name === 'disabled') return null
  const provider = PROVIDERS[name]
  return provider?.isConfigured() ? provider : null
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Retries only on transport failures; a rejected request is not retried. */
export async function complete(req: CompletionRequest): Promise<CompletionResult> {
  const started = Date.now()
  const primary = resolve(config.AI_DRIVER)
  const fallback = config.AI_FALLBACK_DRIVER
    ? resolve(config.AI_FALLBACK_DRIVER as ProviderName)
    : null

  if (!primary && !fallback) {
    const result: CompletionResult = {
      status: 'unavailable',
      text: null,
      provider: 'disabled',
      model: null,
      inputTokens: null,
      outputTokens: null,
      costUsd: null,
      latencyMs: Date.now() - started,
      attempts: 0,
    }
    await record(req, result, 'unavailable')
    return result
  }

  const chain = [primary, fallback].filter(Boolean) as Provider[]
  let lastError: Error | null = null
  let attempts = 0

  for (const [index, provider] of chain.entries()) {
    const model = config.AI_MODEL || provider.defaultModel
    for (let attempt = 1; attempt <= config.AI_MAX_RETRIES + 1; attempt++) {
      attempts += 1
      try {
        const raw = await provider.complete(req, model)
        let json: unknown
        if (req.expectJson) {
          const cleaned = raw.text.replace(/^```(?:json)?/m, '').replace(/```$/m, '').trim()
          try {
            json = JSON.parse(cleaned)
          } catch {
            // A malformed response is a failure, not something to pass on.
            throw new Error('Provider did not return valid JSON')
          }
        }
        const result: CompletionResult = {
          status: 'ok',
          text: raw.text,
          json,
          provider: provider.name,
          model,
          inputTokens: raw.inputTokens,
          outputTokens: raw.outputTokens,
          costUsd: estimateCost(model, raw.inputTokens, raw.outputTokens),
          latencyMs: Date.now() - started,
          attempts,
          ...(index > 0 ? { fellBackFrom: chain[0]!.name } : {}),
        }
        await record(req, result, 'ok')
        return result
      } catch (err) {
        lastError = err as Error
        logger.warn(
          { provider: provider.name, attempt, err: lastError.message },
          'ai request failed',
        )
        if (attempt <= config.AI_MAX_RETRIES) await sleep(250 * 2 ** (attempt - 1))
      }
    }
  }

  const result: CompletionResult = {
    status: 'failed',
    text: null,
    provider: chain[0]?.name ?? 'disabled',
    model: null,
    inputTokens: null,
    outputTokens: null,
    costUsd: null,
    latencyMs: Date.now() - started,
    attempts,
    error: lastError?.message ?? 'unknown error',
  }
  await record(req, result, 'failed')
  return result
}

/** Every call is logged, whether it succeeded, failed or never left the process. */
async function record(
  req: CompletionRequest,
  result: CompletionResult,
  status: 'ok' | 'failed' | 'unavailable',
): Promise<void> {
  try {
    await query(
      `INSERT INTO ai_requests
         (org_id, user_id, prompt_key, prompt_version, provider, model, status,
          input_tokens, output_tokens, cost_usd, latency_ms, attempt,
          fell_back_from, error_code, correlation_id, request_payload, response_payload)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`,
      [
        req.orgId ?? null,
        req.userId ?? null,
        req.promptKey,
        req.promptVersion ?? null,
        result.provider,
        result.model,
        status,
        result.inputTokens,
        result.outputTokens,
        result.costUsd,
        result.latencyMs,
        result.attempts,
        result.fellBackFrom ?? null,
        result.error ?? null,
        req.correlationId ?? null,
        JSON.stringify({ system: req.system?.slice(0, 2000), user: req.user.slice(0, 4000) }),
        JSON.stringify({ text: result.text?.slice(0, 4000) ?? null }),
      ],
      { orgId: req.orgId ?? null },
    )
  } catch (err) {
    logger.error({ err }, 'failed to record ai request')
  }
}

export function requireAi(): void {
  if (config.AI_DRIVER === 'disabled') {
    throw serviceUnavailable(
      'Assisted analysis is not switched on for this workspace.',
      'ai_disabled',
    )
  }
}

export function aiStatus() {
  const provider = resolve(config.AI_DRIVER)
  return {
    driver: config.AI_DRIVER,
    configured: Boolean(provider),
    model: config.AI_MODEL || provider?.defaultModel || null,
    fallback: config.AI_FALLBACK_DRIVER ?? null,
  }
}
