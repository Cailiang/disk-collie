import type {AgentProviderType} from '../../shared/agent-types'

export function providerTemperature(provider: {type: AgentProviderType; model: string}, value: number): number | undefined {
  return ['openai', 'openai-compatible'].includes(provider.type) && /(?:^|\/)(?:o\d+(?:[.-]|$)|gpt-[5-9](?:[.-]|$))/i.test(provider.model) ? undefined : value
}
