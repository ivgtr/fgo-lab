import {
  getNoblePhantasmVariants,
  type EffectExecutionOperation,
  type MasterEffect,
  type ServantMaster,
} from '@fgo-lab/master-data';

export const servantEffectOptions = {
  npCharge: '即時NPチャージ',
  attackBuff: '攻撃力アップ',
  npDamageBuff: '宝具威力アップ',
  buster: 'Buster性能アップ',
  arts: 'Arts性能アップ',
  quick: 'Quick性能アップ',
} as const;

export type ServantEffect = keyof typeof servantEffectOptions;
export type ServantEffectSource = 'all' | 'skill' | 'np';

export type ServantEffectMatch = {
  effect: ServantEffect;
  source: Exclude<ServantEffectSource, 'all'>;
  name: string;
  conditional: boolean;
};

function hasPositiveValue(values: readonly (readonly (number | null)[])[]): boolean {
  return values.some((row) => row.some((value) => value !== null && value > 0));
}

export function searchableServantEffect(operation: EffectExecutionOperation): ServantEffect | null {
  if (operation.kind === 'resourceMutation' && operation.resource === 'npGauge') {
    return operation.direction === 'gain' &&
      operation.unit === 'fixed' &&
      operation.amount.kind === 'fixed' &&
      (operation.recipient === 'sourceSelf' ||
        operation.recipient === 'partyMember' ||
        operation.recipient === 'partyOther') &&
      hasPositiveValue(operation.amount.values)
      ? 'npCharge'
      : null;
  }
  if (
    operation.kind !== 'damageModifier' ||
    operation.semanticSupport !== 'supported' ||
    operation.sign !== 1 ||
    !['sourceActor', 'sourceSelf', 'partyMember', 'partyOther', 'attackerNpCard'].includes(
      operation.route.target,
    ) ||
    // Only index fixed tables: input-dependent effects can be zero in the player's situation.
    operation.valueExpressions.some((row) => row.some((value) => value !== null)) ||
    !hasPositiveValue(operation.values)
  )
    return null;

  if (operation.modifier === 'attackBuff' || operation.modifier === 'npDamageBuff')
    return operation.modifier;
  return operation.modifier === 'cardBuff' ? operation.card : null;
}

export function findServantEffectMatches(
  servant: Pick<ServantMaster, 'skills' | 'noblePhantasmVariantGroups'>,
  selected: ReadonlySet<ServantEffect>,
  source: ServantEffectSource,
  matchAll: boolean,
): ServantEffectMatch[] {
  const matches = new Map<string, ServantEffectMatch>();
  function inspect(
    sourceKind: Exclude<ServantEffectSource, 'all'>,
    programs: readonly { name: string; effects: readonly MasterEffect[] }[],
  ) {
    if (source !== 'all' && source !== sourceKind) return;
    for (const program of programs) {
      for (const effect of program.effects) {
        if (
          effect.atlasEvidence.unresolvedSemanticKeys.length > 0 ||
          effect.triggerScope !== null ||
          effect.operationTrigger !== null ||
          effect.operationReference !== null ||
          !['skillUse', 'npBeforeDamage', 'derived'].includes(effect.gameActivation)
        )
          continue;
        for (const operation of effect.execution) {
          const kind = searchableServantEffect(operation);
          if (kind === null || !selected.has(kind)) continue;
          const conditional =
            effect.requirement.expression.kind !== 'always' ||
            effect.proc.kind !== 'guaranteed' ||
            effect.selection !== null;
          const key = JSON.stringify([kind, sourceKind, program.name, conditional]);
          matches.set(key, { effect: kind, source: sourceKind, name: program.name, conditional });
        }
      }
    }
  }
  inspect('skill', servant.skills);
  if (source !== 'skill') inspect('np', getNoblePhantasmVariants(servant));
  const result = [...matches.values()];
  if (matchAll && ![...selected].every((effect) => result.some((match) => match.effect === effect)))
    return [];
  return result;
}
