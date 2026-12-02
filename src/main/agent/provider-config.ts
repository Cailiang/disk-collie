import { translate, type LocaleId } from '../../shared/localization'
import type {
  AgentProviderModelsResult,
  AgentProviderType
} from '../../shared/agent-types'

export interface PrivateModelDiscoveryInput {
  type: AgentProviderType
  baseUrl: string
  apiKey: string
}

type FetchProvider = (
  input: string | URL | Request,
  init?: RequestInit
) => Promise<Response>

const DEFAULT_API_PATH: Record<AgentProviderType, string> = {
  'openai-compatible': '/v1',
  openai: '/v1',
  anthropic: '/v1',
  antigravity: '/antigravity/v1beta',
  google: '/v1beta'
}

const ENDPOINT_SUFFIXES = [
  '/chat/completions',
  '/responses',
  '/messages',
  '/models'
]

function usesGeminiProtocol(type: AgentProviderType): boolean {
  return type === 'google' || type === 'antigravity'
}

export function normalizeProviderBaseUrl(type: AgentProviderType, value: string): string {
  const source = value.trim()
  let parsed: URL
  try {
    parsed = new URL(source)
  } catch {
    throw new Error('服务地址格式无效')
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('服务地址只支持 HTTP 或 HTTPS')
  }
  if (parsed.username || parsed.password) {
    throw new Error('服务地址不能包含用户名或密码')
  }

  parsed.search = ''
  parsed.hash = ''
  let pathname = parsed.pathname.replace(/\/+$/, '')
  const lowercasePath = pathname.toLowerCase()
  const endpointSuffix = ENDPOINT_SUFFIXES.find((suffix) => lowercasePath.endsWith(suffix))
  if (endpointSuffix) pathname = pathname.slice(0, -endpointSuffix.length)
  if (!pathname || pathname === '/') pathname = DEFAULT_API_PATH[type]
  else if (usesGeminiProtocol(type) && !/\/v\d+(?:(?:alpha|beta)\d*)?$/i.test(pathname)) {
    if (type === 'antigravity' && !/(^|\/)antigravity$/i.test(pathname)) {
      pathname = `${pathname}/antigravity`
    }
    pathname = `${pathname}/v1beta`
  }
  parsed.pathname = pathname.replace(/\/+$/, '')
  return parsed.toString().replace(/\/+$/, '')
}

const NON_AGENT_MODEL_PATTERNS = [
  /(^|[-_.])(audio|realtime|transcribe|transcription)([-_.]|$)/,
  /(^|[-_.])(image|dall-e)([-_.]|$)/,
  /(^|[-_.])(embedding|embeddings|embed)([-_.]|$)/,
  /(^|[-_.])(moderation|tts|speech|whisper)([-_.]|$)/,
  /^codex-auto-review$/
]

function stringArray(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null
  return value.filter((item): item is string => typeof item === 'string')
}

export function isAgentCapableModel(
  type: AgentProviderType,
  id: string,
  metadata: Record<string, unknown>
): boolean {
  const normalizedId = id.toLowerCase()
  if (NON_AGENT_MODEL_PATTERNS.some((pattern) => pattern.test(normalizedId))) return false

  if (usesGeminiProtocol(type)) {
    const methods = stringArray(metadata.supportedGenerationMethods)
    if (methods?.length) {
      return methods.some((method) =>
        ['generatecontent', 'streamgeneratecontent'].includes(method.toLowerCase())
      )
    }
  }

  const endpoints = stringArray(metadata.supported_endpoint_types) ??
    stringArray(metadata.supportedEndpoints)
  if (endpoints?.length) {
    return endpoints.some((endpoint) => /chat|response|message|generatecontent/i.test(endpoint))
  }
  return true
}

function parseModels(
  type: AgentProviderType,
  payload: unknown
): { models: string[]; excludedModelCount: number } {
  if (!payload || typeof payload !== 'object') return { models: [], excludedModelCount: 0 }
  const record = payload as Record<string, unknown>
  const geminiProtocol = usesGeminiProtocol(type)
  const entries = geminiProtocol ? record.models : record.data
  if (!Array.isArray(entries)) return { models: [], excludedModelCount: 0 }
  const discovered = entries.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return []
    const item = entry as Record<string, unknown>
    const value = geminiProtocol ? item.name : item.id
    if (typeof value !== 'string' || !value.trim()) return []
    const id = geminiProtocol ? value.replace(/^models\//, '') : value
    return id.trim() ? [{ id: id.trim(), metadata: item }] : []
  })
  const unique = [...new Map(discovered.map((model) => [model.id, model])).values()]
  const models = unique
    .filter((model) => isAgentCapableModel(type, model.id, model.metadata))
    .map((model) => model.id)
    .sort((left, right) =>
      left.localeCompare(right, 'en', { numeric: true, sensitivity: 'base' })
    )
  return { models, excludedModelCount: unique.length - models.length }
}

function discoveryHeaders(input: PrivateModelDiscoveryInput): HeadersInit {
  if (input.type === 'anthropic') {
    return {
      Accept: 'application/json',
      'anthropic-version': '2023-06-01',
      'x-api-key': input.apiKey
    }
  }
  if (usesGeminiProtocol(input.type)) {
    return { Accept: 'application/json', 'x-goog-api-key': input.apiKey }
  }
  return {
    Accept: 'application/json',
    Authorization: `Bearer ${input.apiKey}`
  }
}

function modelsEndpoint(input: PrivateModelDiscoveryInput, baseUrl: string): URL {
  return new URL(`${baseUrl.replace(/\/+$/, '')}/models`)
}

function responseSummary(source: string): string {
  const compact = source.replace(/\s+/g, ' ').trim()
  if (!compact) return ''
  try {
    const payload = JSON.parse(compact) as Record<string, unknown>
    const nested = payload.error && typeof payload.error === 'object'
      ? payload.error as Record<string, unknown>
      : null
    const message = nested?.message ?? payload.message ?? payload.error
    if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 1_600)
  } catch {
    // Plain-text gateway errors are still useful diagnostics.
  }
  return compact.slice(0, 1_600)
}

async function responseError(response: Response, requestUrl: URL, language: LocaleId): Promise<Error> {
  const status = response.status
  const displayUrl = new URL(requestUrl)
  displayUrl.searchParams.delete('key')
  const responseDetail = responseSummary(await response.text().catch(() => ''))
  const key = status === 401 || status === 403 ? 'provider.discoveryUnauthorized'
    : status === 404 || status === 405 ? 'provider.discoveryUnsupported'
    : status === 429 ? 'provider.discoveryRateLimited'
    : status >= 500 ? 'provider.discoveryUnavailable' : 'provider.discoveryFailed'
  const summary = translate(language, key, { status })
  const context = translate(language, 'provider.requestUrl', { url: displayUrl.toString() })
  const detail = responseDetail ? translate(language, 'provider.responseDetail', { detail: responseDetail }) : ''
  return new Error(`${summary} ${context}${detail}`)
}

export async function discoverProviderModels(
  input: PrivateModelDiscoveryInput,
  fetchProvider: FetchProvider = fetch,
  timeoutMs = 15_000,
  language: LocaleId = 'zh-CN'
): Promise<AgentProviderModelsResult> {
  const resolvedBaseUrl = normalizeProviderBaseUrl(input.type, input.baseUrl)
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const endpoint = modelsEndpoint(input, resolvedBaseUrl)
    const response = await fetchProvider(endpoint, {
      method: 'GET',
      redirect: 'error',
      headers: discoveryHeaders(input),
      signal: controller.signal
    })
    if (!response.ok) throw await responseError(response, endpoint, language)
    let payload: unknown
    try {
      payload = await response.json()
    } catch {
      throw new Error(translate(language, 'provider.invalidResponse'))
    }
    const { models, excludedModelCount } = parseModels(input.type, payload)
    if (!models.length) throw new Error(translate(language, 'provider.noModels'))
    return { models, resolvedBaseUrl, excludedModelCount }
  } catch (error) {
    if (controller.signal.aborted) {
      throw new Error(translate(language, 'provider.discoveryTimeout'))
    }
    throw error
  } finally {
    clearTimeout(timeout)
  }
}
