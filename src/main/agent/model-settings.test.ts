import {describe, expect, it} from 'vitest'
import {providerTemperature} from './model-settings'

describe('reasoning model settings', () => {
  it('omits temperature for reasoning models on native and compatible endpoints', () => {
    for (const type of ['openai', 'openai-compatible'] as const) for (const model of ['o1', 'o3-mini', 'openai/gpt-5.4', 'gpt-6']) expect(providerTemperature({type, model}, 0.1)).toBeUndefined()
    expect(providerTemperature({type: 'openai', model: 'gpt-4o'}, 0)).toBe(0)
    expect(providerTemperature({type: 'anthropic', model: 'claude-sonnet-4'}, 0.1)).toBe(0.1)
  })
})
