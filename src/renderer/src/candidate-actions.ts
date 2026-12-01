import { translate } from '../../shared/localization'
import type { AppLanguage } from '../../shared/app-settings'
import type { CandidateOperation, ScanCandidate } from '../../shared/types'

export interface SelectedCandidateOperation {
  id: string
  candidate: ScanCandidate
  action: CandidateOperation
}

export function candidateOperations(candidate: ScanCandidate): CandidateOperation[] {
  if (candidate.operations?.length) return candidate.operations
  return candidate.action ? [{ ...candidate.action, id: candidate.id }] : []
}

export function selectedCandidateOperations(
  candidates: ScanCandidate[],
  selected: ReadonlySet<string>
): SelectedCandidateOperation[] {
  const unique = new Map<string, SelectedCandidateOperation>()
  for (const candidate of candidates) {
    for (const action of candidateOperations(candidate)) {
      if (selected.has(action.id) && !unique.has(action.id)) {
        unique.set(action.id, { id: action.id, candidate, action })
      }
    }
  }
  return [...unique.values()]
}

export function applyCompletedCandidateActions(
  candidates: ScanCandidate[],
  completedIds: ReadonlySet<string>,
  language: AppLanguage
): ScanCandidate[] {
  return candidates.flatMap((candidate) => {
    const operations = candidateOperations(candidate)
    const completed = operations.filter((operation) => completedIds.has(operation.id))
    if (!completed.length) return [candidate]

    const removedSoftwareOrDirectory = completed.some(
      (operation) =>
        operation.kind === 'trash-service-software' ||
        operation.kind === 'trash-service-directory' ||
        operation.kind === 'delete-storage' ||
        operation.kind === 'delete-storage-group' ||
        operation.kind === 'trash-home-artifact' ||
        operation.kind === 'trash-project-artifact' ||
        operation.kind === 'trash'
    )
    if (removedSoftwareOrDirectory) return []

    const startupItemRemoved = completed.some(
      (operation) => operation.kind === 'trash-launch-agent-config'
    )
    const remaining = operations.filter(
      (operation) =>
        !completedIds.has(operation.id) &&
        (!startupItemRemoved || !operation.kind.startsWith('stop-'))
    )
    if (startupItemRemoved && !remaining.length) return []

    const evidence = startupItemRemoved
      ? translate(language, "runtime.the_startup_item_was_removed_in_this_session_the.5c2be0")
      : translate(language, "runtime.stopped_in_this_session_the_software_and_its_dat.89a4b7")
    return [{
      ...candidate,
      status: startupItemRemoved
        ? translate(language, "runtime.startup_item_removed.9d1b9a")
        : translate(language, "runtime.stopped.2dbfa0"),
      description: startupItemRemoved
        ? translate(language, "runtime.the_startup_item_is_gone_but_the_program_directo.9fa5ad")
        : translate(language, "runtime.the_service_is_stopped_you_can_still_remove_the_.ec55e7"),
      evidence: candidate.evidence.includes(evidence)
        ? candidate.evidence
        : [...candidate.evidence, evidence],
      action: undefined,
      operations: remaining
    }]
  })
}
