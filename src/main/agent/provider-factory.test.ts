import { describe, expect, it, vi } from 'vitest'
import { APICallError, RetryError, stepCountIs, tool, ToolLoopAgent } from 'ai'
import { z } from 'zod'
import type { PrivateAgentProvider } from './agent-store'
import {
  createProviderModel,
  PROVIDER_TEST_MAX_OUTPUT_TOKENS,
  PROVIDER_TEST_TIMEOUT,
  providerErrorMessage,
  providerTestReasoning,
  providerTestToolChoice,
  testProviderConnection
} from './provider-factory'

function provider(type: PrivateAgentProvider['type']): PrivateAgentProvider {
  return {
    id: type,
    name: type,
    type,
    baseUrl: 'https://models.example.com/v1',
    model: 'test-model',
    apiKey: 'secret-provider-key',
    isDefault: true,
    connectionState: 'untested',
    keyPresent: true,
    keyHint: '••••-key',
    createdAt: '2026-07-29T00:00:00.000Z',
    updatedAt: '2026-07-29T00:00:00.000Z'
  }
}

describe('Agent provider factory', () => {
  it.each(['openai-compatible', 'openai', 'anthropic', 'antigravity', 'google'] as const)(
    'creates a %s language model without making a request',
    async (type) => {
      const model = await createProviderModel(provider(type))
      if (typeof model === 'string') throw new Error('Expected a configured language model')
      expect(model.modelId).toBe('test-model')
    }
  )

  it('removes API keys and bearer credentials from provider errors', () => {
    const message = providerErrorMessage(
      new Error('request failed for secret-provider-key with Bearer reflected-token'),
      'secret-provider-key'
    )
    expect(message).toBe('request failed for [REDACTED] with Bearer [REDACTED]')
  })

  it('turns SDK timeout errors into an actionable message', () => {
    expect(providerErrorMessage(new Error('request timed out after 20000ms'), 'secret'))
      .toBe('模型响应超时，请稍后重试或选择响应更快的模型')
  })

  it('localizes provider timeouts for English Agent interactions', () => {
    expect(providerErrorMessage(new Error('request timed out'), 'secret', 'en-US'))
      .toBe('The model response timed out. Try again later or choose a faster model.')
  })

  it('reports the HTTP cause of exhausted retries without exposing credentials or request data', () => {
    const upstream = new APICallError({
      message: 'Upstream request failed for secret-provider-key with Bearer reflected-token',
      url: 'https://models.example.com/v1/responses?key=secret-provider-key',
      statusCode: 502,
      requestBodyValues: { input: 'PRIVATE_REQUEST_CONTENT' },
      responseBody: 'PRIVATE_RESPONSE_BODY'
    })
    const error = new RetryError({ message: 'Failed after 3 attempts', reason: 'maxRetriesExceeded', errors: [upstream] })
    const message = providerErrorMessage(error, 'secret-provider-key')
    expect(message).toContain('模型服务或其上游暂时不可用，请稍后重试（HTTP 502）')
    expect(message).toContain('Upstream request failed for [REDACTED] with Bearer [REDACTED]')
    expect(message).not.toMatch(/secret-provider-key|reflected-token|PRIVATE_|Failed after/)
    expect(providerErrorMessage(error, 'secret-provider-key', 'en-US')).toContain('upstream is temporarily unavailable')
  })

  it.each([
    [401, '请求密钥和模型权限'],
    [429, '限流或额度不足'],
    [400, '服务地址和模型配置']
  ])('explains HTTP %s provider failures', (statusCode, expected) => {
    const error = new APICallError({ message: 'Rejected', url: 'https://models.example.com/v1/responses', statusCode, requestBodyValues: {} })
    expect(providerErrorMessage(error, 'secret')).toContain(expected)
    expect(providerErrorMessage(error, 'secret')).toContain(`HTTP ${statusCode}`)
  })

  it.each(['https://models.example.com/v1', 'https://api.openai.com/v1'])(
    'completes a Responses tool round trip without server-side history at %s', async (baseUrl) => {
      const requests: Array<Record<string, any>> = []
      const fetchProvider = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        expect(String(input)).toBe(`${baseUrl}/responses`)
        const body = JSON.parse(init?.body as string)
        requests.push(body)
        // A stateless gateway cannot resolve previous-response IDs or item references.
        if (body.store !== false || body.previous_response_id || body.input.some((item: any) => item.type === 'item_reference' || item.id != null)) {
          return new Response(JSON.stringify({ error: { message: 'Upstream request failed' } }), {status: 502})
        }
        const output = requests.length === 1 ? [
          {type: 'reasoning', id: 'rs_probe', summary: [], encrypted_content: 'opaque-reasoning'},
          {type: 'message', id: 'msg_probe', role: 'assistant', phase: 'commentary', content: [{type: 'output_text', text: 'Checking the connection.', annotations: []}]},
          {type: 'function_call', id: 'fc_probe', call_id: 'call_probe', name: 'connection_probe', arguments: '{"acknowledgement":"ready"}'}
        ] : [{type: 'message', id: 'msg_probe', role: 'assistant', content: [{type: 'output_text', text: 'OK', annotations: []}]}]
        return new Response(JSON.stringify({id: `resp_${requests.length}`, output, usage: {input_tokens: 1, output_tokens: 1}}), {headers: {'content-type': 'application/json'}})
      })
      try {
        const result = await testProviderConnection({...provider('openai'), baseUrl, model: 'gpt-6.1-sol'})
        expect(result.toolCalling).toBe(true)
        expect(requests).toHaveLength(2)
        expect(requests[0].include).toContain('reasoning.encrypted_content')
        expect(requests[1].input).toEqual(expect.arrayContaining([
          expect.objectContaining({role: 'assistant', phase: 'commentary', content: [{type: 'output_text', text: 'Checking the connection.'}]}),
          expect.objectContaining({type: 'reasoning', encrypted_content: 'opaque-reasoning'}),
          expect.objectContaining({type: 'function_call', call_id: 'call_probe', name: 'connection_probe', arguments: '{"acknowledgement":"ready"}'}),
          expect.objectContaining({type: 'function_call_output', call_id: 'call_probe', output: '{"ok":true,"acknowledgement":"ready"}'})
        ]))
      } finally {
        fetchProvider.mockRestore()
      }
    }
  )

  it('replays multiple tool steps with full messages and reasoning but no persisted item IDs', async () => {
    const requests: Array<Record<string, any>> = []
    const fetchProvider = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      const body = JSON.parse(init?.body as string)
      requests.push(body)
      expect(body.store).toBe(false)
      expect(body.input.every((item: any) => item.id == null && item.type !== 'item_reference')).toBe(true)
      const step = requests.length
      const output = step < 3 ? [
        {type: 'reasoning', id: `rs_${step}`, summary: [{type: 'summary_text', text: `Reasoning ${step}`}], encrypted_content: `opaque-${step}`},
        {type: 'message', id: `msg_${step}`, role: 'assistant', phase: 'commentary', content: [{type: 'output_text', text: `Checking step ${step}`, annotations: []}]},
        {type: 'function_call', id: `fc_${step}`, call_id: `call_${step}`, name: 'inspect', arguments: JSON.stringify({id: `owned-${step}`})}
      ] : [{type: 'message', id: 'msg_final', role: 'assistant', content: [{type: 'output_text', text: 'Done', annotations: []}]}]
      return new Response(JSON.stringify({id: `resp_${step}`, output, usage: {input_tokens: 1, output_tokens: 1}}), {headers: {'content-type': 'application/json'}})
    })
    try {
      const inspected: string[] = []
      const agent = new ToolLoopAgent({
        model: await createProviderModel({...provider('openai'), model: 'gpt-6.1-sol'}),
        tools: {inspect: tool({inputSchema: z.object({id: z.string()}), execute: async ({id}) => {inspected.push(id);return {id, ok: true}}})},
        stopWhen: stepCountIs(3), maxRetries: 0
      })
      const result = await agent.generate({prompt: 'Inspect two owned fixtures.'})
      expect(result.text).toBe('Done')
      expect(requests).toHaveLength(3)
      expect(inspected).toEqual(['owned-1', 'owned-2'])
      for (const step of [1, 2]) {
        expect(requests[2].input).toEqual(expect.arrayContaining([
          expect.objectContaining({role: 'assistant', content: [{type: 'output_text', text: `Checking step ${step}`}]}),
          expect.objectContaining({type: 'reasoning', encrypted_content: `opaque-${step}`}),
          expect.objectContaining({type: 'function_call', call_id: `call_${step}`, arguments: JSON.stringify({id: `owned-${step}`})}),
          expect.objectContaining({type: 'function_call_output', call_id: `call_${step}`, output: JSON.stringify({id: `owned-${step}`, ok: true})})
        ]))
      }
    } finally {
      fetchProvider.mockRestore()
    }
  })

  it('allows slower reasoning models to complete a two-step tool probe', () => {
    expect(PROVIDER_TEST_TIMEOUT).toEqual({ totalMs: 60_000, stepMs: 45_000 })
    expect(PROVIDER_TEST_MAX_OUTPUT_TOKENS).toBe(2_048)
    expect(providerTestToolChoice('google', 0)).toBe('required')
    expect(providerTestToolChoice('antigravity', 0)).toBe('auto')
    expect(providerTestToolChoice('antigravity', 1)).toBe('none')
    expect(providerTestReasoning({ type: 'google', model: 'gemini-3.1-pro-high' })).toBe('low')
    expect(providerTestReasoning({ type: 'antigravity', model: 'gemini-3.1-pro-high' })).toBe('low')
    expect(providerTestReasoning({ type: 'google', model: 'gemini-2.5-pro' })).toBeUndefined()
    expect(providerTestReasoning({ type: 'anthropic', model: 'claude-opus-4-6' })).toBeUndefined()
  })

  it('sends Antigravity a strict VALIDATED probe and continues with its tool result', async () => {
    const requestBodies: Array<Record<string, unknown>> = []
    const fetchProvider = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_input, init) => {
      if (typeof init?.body !== 'string') throw new Error('Expected a JSON request body')
      requestBodies.push(JSON.parse(init.body) as Record<string, unknown>)
      const parts = requestBodies.length === 1
        ? [{ functionCall: { name: 'connection_probe', args: { acknowledgement: 'ready' } } }]
        : [{ text: 'OK' }]
      return new Response(JSON.stringify({
        candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }],
        usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 }
      }), {
        status: 200,
        headers: { 'content-type': 'application/json' }
      })
    })

    try {
      const result = await testProviderConnection({
        ...provider('antigravity'),
        baseUrl: 'https://models.example.com/antigravity/v1beta',
        model: 'gemini-3.1-pro-high'
      })

      expect(result.toolCalling).toBe(true)
      expect(requestBodies).toHaveLength(2)
      expect(requestBodies[0]).toMatchObject({
        toolConfig: { functionCallingConfig: { mode: 'VALIDATED' } },
        tools: [{ functionDeclarations: [{ name: 'connection_probe' }] }]
      })
      expect(requestBodies[1]).toMatchObject({
        toolConfig: { functionCallingConfig: { mode: 'NONE' } }
      })
      const followUpContents = requestBodies[1].contents as Array<{
        parts?: Array<Record<string, unknown>>
      }>
      expect(followUpContents.some((content) =>
        content.parts?.some((part) => 'functionResponse' in part)
      )).toBe(true)
    } finally {
      fetchProvider.mockRestore()
    }
  })
})
