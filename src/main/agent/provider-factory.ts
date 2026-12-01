import {providerTemperature} from './model-settings'
import { APICallError, defaultSettingsMiddleware, RetryError, stepCountIs, tool, ToolLoopAgent, wrapLanguageModel, type LanguageModel } from 'ai'
import { z } from 'zod'
import type { AppLanguage } from '../../shared/app-settings'
import type { AgentProviderTestResult } from '../../shared/agent-types'
import type { PrivateAgentProvider } from './agent-store'
import { normalizeProviderBaseUrl } from './provider-config'

export const PROVIDER_TEST_TIMEOUT = {
  totalMs: 60_000,
  stepMs: 45_000
} as const
export const PROVIDER_TEST_MAX_OUTPUT_TOKENS = 2_048

export function providerTestToolChoice(
  providerType: PrivateAgentProvider['type'],
  stepNumber: number
): 'auto' | 'required' | 'none' {
  if (stepNumber > 0) return 'none'
  return providerType === 'antigravity' ? 'auto' : 'required'
}

export function providerTestReasoning(
  provider: Pick<PrivateAgentProvider, 'type' | 'model'>
): 'low' | undefined {
  return ['google', 'antigravity'].includes(provider.type) &&
    /(^|\/)gemini-3(?:[.-]|$)/i.test(provider.model)
    ? 'low'
    : undefined
}

const fetchStatelessResponses: typeof fetch = async (input, init) => {
  if (typeof init?.body === 'string') {
    const payload = JSON.parse(init.body) as Record<string, unknown>
    if (payload.store === false && Array.isArray(payload.input)) {
      // The SDK still serializes message/reasoning IDs with store:false. Strip
      // them after conversion so grouped reasoning stays intact; call_id links
      // and nested content (including file IDs and tool arguments) are retained.
      const items = payload.input.map((item: unknown) => {
        if (!item || typeof item !== 'object' || Array.isArray(item)) return item
        const { id: _serverItemId, ...content } = item as Record<string, unknown>
        return content
      })
      init = { ...init, body: JSON.stringify({ ...payload, input: items }) }
    }
  }
  return globalThis.fetch(input, {...init,redirect:'error'})
}

const credentialFetch:typeof fetch=(input,init)=>globalThis.fetch(input,{...init,redirect:'error'})

export async function createProviderModel(provider: PrivateAgentProvider): Promise<LanguageModel> {
  const baseURL = normalizeProviderBaseUrl(provider.type, provider.baseUrl)
  switch (provider.type) {
    case 'openai':
      // Keep tool/reasoning history in each request. Imported Responses gateways
      // cannot necessarily resolve the SDK's default server-side item references.
      return wrapLanguageModel({
        model: (await import('@ai-sdk/openai')).createOpenAI({ apiKey: provider.apiKey, baseURL, fetch: fetchStatelessResponses })(provider.model),
        middleware: defaultSettingsMiddleware({
          settings: { providerOptions: { openai: { store: false } } }
        })
      })
    case 'anthropic':
      return (await import('@ai-sdk/anthropic')).createAnthropic({
        apiKey: provider.apiKey,
        baseURL,
        fetch: credentialFetch
      })(provider.model)
    case 'antigravity':
    case 'google':
      return (await import('@ai-sdk/google')).createGoogleGenerativeAI({
        apiKey: provider.apiKey,
        baseURL,
        fetch: credentialFetch
      })(provider.model)
    case 'openai-compatible':
      return (await import('@ai-sdk/openai-compatible')).createOpenAICompatible({
        name: provider.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'custom',
        apiKey: provider.apiKey,
        baseURL,
        fetch: credentialFetch
      })(provider.model)
  }
}

export async function testProviderConnection(
  provider: PrivateAgentProvider,
  signal?: AbortSignal,
  language: AppLanguage = 'zh-CN'
): Promise<AgentProviderTestResult> {
  let toolCalled = false
  const probe = tool({
    description: 'Required connection probe. Call this tool exactly once.',
    strict: true,
    inputSchema: z.object({
      acknowledgement: z.string().describe('A short acknowledgement')
    }),
    execute: async ({ acknowledgement }) => {
      toolCalled = true
      return { ok: true, acknowledgement }
    }
  })
  const agent = new ToolLoopAgent({
    id: 'diskcollie-provider-test',
    model: await createProviderModel(provider),
    instructions: 'You are a connection tester. Call connection_probe once, then answer with OK.',
    tools: { connection_probe: probe },
    toolChoice: providerTestToolChoice(provider.type, 0),
    prepareStep: ({ stepNumber }) => ({
      toolChoice: providerTestToolChoice(provider.type, stepNumber)
    }),
    stopWhen: stepCountIs(2),
    maxOutputTokens: PROVIDER_TEST_MAX_OUTPUT_TOKENS,
    reasoning: providerTestReasoning(provider),
    temperature: providerTemperature(provider,0)
  })
  await agent.generate({
    prompt: 'Verify that tool calling works.',
    abortSignal: signal,
    timeout: PROVIDER_TEST_TIMEOUT
  })
  if (!toolCalled) {
    throw new Error(language === 'en-US'
      ? 'The model responded but did not complete the tool-calling test.'
      : '模型可以响应，但没有完成工具调用测试')
  }
  return {
    ok: true,
    message: language === 'en-US'
      ? 'Connected. The model supports tool calling.'
      : '连接成功，模型支持工具调用',
    toolCalling: true,
    testedAt: new Date().toISOString()
  }
}

export function providerErrorMessage(
  error: unknown,
  apiKey: string,
  language: AppLanguage = 'zh-CN'
): string {
  const underlying = RetryError.isInstance(error) ? error.lastError : error
  const source = underlying instanceof Error
    ? underlying.message
    : language === 'en-US' ? 'The model provider request failed.' : '模型供应商请求失败'
  const withoutKey = apiKey ? source.split(apiKey).join('[REDACTED]') : source
  const sanitized = withoutKey.replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [REDACTED]')
  if (/timed?\s*out|timeout|aborted due to timeout|超时/i.test(sanitized)) {
    return language === 'en-US'
      ? 'The model response timed out. Try again later or choose a faster model.'
      : '模型响应超时，请稍后重试或选择响应更快的模型'
  }
  if (APICallError.isInstance(underlying) && underlying.statusCode != null) {
    const status = underlying.statusCode
    const summary = language === 'en-US'
      ? status >= 500 ? 'The model service or its upstream is temporarily unavailable. Try again later.'
        : status === 401 || status === 403 ? 'The model service rejected the request. Check the API key and model access.'
          : status === 429 ? 'The model service is rate limited or out of quota. Try again later or check your account.'
            : 'The model service rejected the request. Check the service URL and model configuration.'
      : status >= 500 ? '模型服务或其上游暂时不可用，请稍后重试'
        : status === 401 || status === 403 ? '模型服务拒绝了请求，请检查请求密钥和模型权限'
          : status === 429 ? '模型服务限流或额度不足，请稍后重试或检查账户额度'
            : '模型服务拒绝了请求，请检查服务地址和模型配置'
    // Do not reflect request bodies, response bodies, headers or URL credentials.
    const statusLabel = language === 'en-US' ? ` (HTTP ${status})` : `（HTTP ${status}）`
    return `${summary}${statusLabel}${sanitized ? ` · ${sanitized}` : ''}`
  }
  if (language === 'en-US') {
    const translations: Array<[string, string]> = [
      ['服务地址格式无效', 'The service URL is invalid.'],
      ['服务地址只支持 HTTP 或 HTTPS', 'The service URL must use HTTP or HTTPS.'],
      ['服务地址不能包含用户名或密码', 'The service URL cannot contain a username or password.'],
      ['模型列表接口返回了无法识别的数据', 'The model-list endpoint returned unrecognized data.'],
      ['服务已连接，但没有返回可用模型', 'Connected to the service, but it returned no available models.'],
      ['模型可以响应，但没有完成工具调用测试', 'The model responded but did not complete the tool-calling test.']
    ]
    const translated = translations.find(([chinese]) => sanitized.includes(chinese))
    if (translated) return translated[1]
  }
  return sanitized
}
