import { translate } from '../../shared/localization'
import type {
  AgentPlanItem,
  AgentRunRecord,
  ExecuteAgentPlanInput
} from '../../shared/agent-types'
import type { AppLanguage } from '../../shared/app-settings'

export function selectExecutablePlanItems(
  run: AgentRunRecord | null,
  input: ExecuteAgentPlanInput | null | undefined,
  language: AppLanguage = 'zh-CN'
): { run: AgentRunRecord; items: AgentPlanItem[] } {
  language = run?.language ?? language
  if (!run || run.status !== 'awaiting-confirmation') {
    throw new Error(translate(language, "runtime.the_action_plan_is_no_longer_valid_run_the_analy.07f5c7"))
  }
  if (
    !input ||
    input.runId !== run.id ||
    !Array.isArray(input.itemIds) ||
    input.itemIds.length > 100 ||
    input.itemIds.some((id) => typeof id !== 'string' || !id || id.length > 100)
  ) {
    throw new Error(translate(language, "runtime.the_action_plan_contains_invalid_operations.253398"))
  }
  const requestedIds = [...new Set(input.itemIds)]
  const allowedIds = new Set(run.plan.map((item) => item.id))
  if (!requestedIds.length || requestedIds.some((id) => !allowedIds.has(id))) {
    throw new Error(translate(language, "runtime.the_action_plan_contains_invalid_operations.253398"))
  }
  const completedIds = new Set(run.results.filter((result) => result.ok).map((result) => result.id))
  if (requestedIds.some((id) => completedIds.has(id))) {
    throw new Error(translate(language, "runtime.a_completed_operation_cannot_be_run_again.db12dd"))
  }
  return {
    run,
    items: run.plan.filter((item) => requestedIds.includes(item.id))
  }
}
