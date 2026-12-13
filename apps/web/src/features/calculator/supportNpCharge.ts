import type { ServantMaster } from '@fgo-lab/master-data';

/** Candidate discovery only: does not enable skills or simulate a rotation. */
export function fixedAllyNpChargeSkillNames(servant: Pick<ServantMaster, 'skills'>): string[] {
  return servant.skills
    .filter((skill) =>
      skill.effects.some(
        (effect) =>
          effect.gameActivation === 'skillUse' &&
          effect.atlasEvidence.unresolvedSemanticKeys.length === 0 &&
          effect.requirement.expression.kind === 'always' &&
          effect.proc.kind === 'guaranteed' &&
          effect.triggerScope === null &&
          effect.operationTrigger === null &&
          effect.operationReference === null &&
          effect.selection === null &&
          effect.execution.some(
            (operation) =>
              operation.kind === 'resourceMutation' &&
              operation.resource === 'npGauge' &&
              operation.direction === 'gain' &&
              operation.unit === 'fixed' &&
              (operation.recipient === 'partyMember' || operation.recipient === 'partyOther') &&
              operation.amount.kind === 'fixed' &&
              operation.amount.values.some((row) =>
                row.some((value) => value !== null && value > 0),
              ),
          ),
      ),
    )
    .map(({ name }) => name);
}
