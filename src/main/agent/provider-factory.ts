import { translate, localizeText } from '../../shared/localization'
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
    throw new Error(translate(language, "runtime.the_model_responded_but_did_not_complete_the_too.c636b4"))
  }
  return {
    ok: true,
    message: translate(language, "legacy.connected_the_model_supports_tool_calling.27451d"),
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
    : translate(language, "runtime.the_model_provider_request_failed.6d2b97")
  const withoutKey = apiKey ? source.split(apiKey).join('[REDACTED]') : source
  const sanitized = withoutKey.replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [REDACTED]')
  if (/timed?\s*out|timeout|aborted due to timeout|超时/i.test(sanitized)) {
    return translate(language, "runtime.the_model_response_timed_out_try_again_later_or_.77ef14")
  }
  if (APICallError.isInstance(underlying) && underlying.statusCode != null) {
    const status = underlying.statusCode
    const summary = (status >= 500 ? translate(language, "runtime.the_model_service_or_its_upstream_is_temporarily.0831ec") : (status === 401 || status === 403 ? translate(language, "runtime.the_model_service_rejected_the_request_check_the.1a95b1") : (status === 429 ? translate(language, "runtime.the_model_service_is_rate_limited_or_out_of_quot.013b80") : translate(language, "runtime.the_model_service_rejected_the_request_check_the.9283fb"))))
    // Do not reflect request bodies, response bodies, headers or URL credentials.
    const statusLabel = translate(language, "runtime.http.6d158b", { p0: status })
    return `${summary}${statusLabel}${sanitized ? ` · ${sanitized}` : ''}`
  }
  if (language !== 'zh-CN') {
    const translations: Array<[string, string]> = [
      ['服务地址格式无效', 'The service URL is invalid.'],
      ['服务地址只支持 HTTP 或 HTTPS', 'The service URL must use HTTP or HTTPS.'],
      ['服务地址不能包含用户名或密码', 'The service URL cannot contain a username or password.'],
      ['模型列表接口返回了无法识别的数据', 'The model-list endpoint returned unrecognized data.'],
      ['服务已连接，但没有返回可用模型', 'Connected to the service, but it returned no available models.'],
      ['模型可以响应，但没有完成工具调用测试', 'The model responded but did not complete the tool-calling test.']
    ]
    const translated = translations.find(([chinese]) => sanitized.includes(chinese))
    if (translated) return localizeText(language, translated[0], translated[1])
  }
  return sanitized
}
