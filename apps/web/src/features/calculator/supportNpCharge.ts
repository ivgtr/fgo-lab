import type { ServantMaster } from '@fgo-lab/master-data';

const scopeLabels: Readonly<Record<string, string>> = {
  ptOne: '味方単体',
  ptAll: '味方全体',
  ptOther: '自身以外の味方',
};

/** Candidate discovery only: does not enable skills, sum charge or calculate refund. */
export function fixedAllyNpChargeSkillNames(
  servant: Pick<ServantMaster, 'skills'>,
  levels: Record<string, number> | undefined,
): string[] {
  return servant.skills.flatMap((skill) => {
    const details = new Set<string>();
    let matches = false;
    for (const effect of skill.effects) {
      if (
        effect.gameActivation !== 'skillUse' ||
        effect.atlasEvidence.unresolvedSemanticKeys.length !== 0 ||
        effect.requirement.expression.kind !== 'always' ||
        effect.proc.kind !== 'guaranteed' ||
        effect.triggerScope !== null ||
        effect.operationTrigger !== null ||
        effect.operationReference !== null ||
        effect.selection !== null
      )
        continue;
      for (const operation of effect.execution) {
        if (
          operation.kind !== 'resourceMutation' ||
          operation.resource !== 'npGauge' ||
          operation.direction !== 'gain' ||
          operation.unit !== 'fixed' ||
          (operation.recipient !== 'partyMember' && operation.recipient !== 'partyOther') ||
          operation.amount.kind !== 'fixed' ||
          !operation.amount.values.some((row) => row.some((value) => value !== null && value > 0))
        )
          continue;
        matches = true;
        const scope = scopeLabels[effect.atlasEvidence.target];
        const value = operation.amount.values[0][(levels?.[String(skill.slot)] ?? 10) - 1];
        if (scope && value !== undefined && value !== null && value > 0)
          details.add(`${scope} +${value / 100}%`);
      }
    }
    return matches
      ? [details.size ? `${skill.name}（${[...details].join('・')}）` : skill.name]
      : [];
  });
}
