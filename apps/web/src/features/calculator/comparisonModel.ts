import type {
  CalculationResult,
  DamageResolutionInput,
  DamageRow,
  PortableCalculationRequest,
} from '@fgo-lab/schema';

type Conditions = {
  attacker: string;
  build: string;
  np: string;
  craftEssence: string;
  support: string;
  target: string;
};

export type ComparisonSnapshot = {
  row: DamageRow | undefined;
  precision: 'exact' | 'approximate' | undefined;
  request: PortableCalculationRequest;
  result: CalculationResult;
  conditions: Conditions;
  effectsKey: string;
  supportKey: string;
  enemyKey: string;
  versionKey: string;
  policyKey: string;
  attackerId: string;
  relativeTarget: boolean;
};

export function comparisonSnapshot({
  input,
  scenarioInput,
  request,
  result,
  conditions,
}: {
  input: DamageResolutionInput;
  scenarioInput: DamageResolutionInput;
  request: PortableCalculationRequest;
  result: CalculationResult;
  conditions: Omit<Conditions, 'build' | 'np'>;
}): ComparisonSnapshot {
  const { scenario, executionIntent } = request;
  const target = scenario.mode === 'resolved' ? scenario.targetContext : null;
  // Compare the specified enemy, not buffs/debuffs produced by either candidate's attack.
  const enemyKey = JSON.stringify([
    target && [
      target.class.kind === 'concrete' ? target.class.classId : target.class.relation,
      target.attribute.kind === 'concrete' ? target.attribute.attribute : target.attribute.relation,
      target.families.map(({ familyId }) => familyId).sort(),
      target.absentFamilies.map(({ familyId }) => familyId).sort(),
    ],
    scenarioInput.target.classId,
    scenarioInput.target.attribute,
    [...scenarioInput.target.traits].sort(),
    [...scenarioInput.targetStateTraits].sort(),
    Object.entries(scenarioInput.stackStateCounts?.targetState ?? {}).sort(),
    [...scenarioInput.fieldTraits].sort(),
    Object.entries(scenarioInput.stackStateCounts?.field ?? {}).sort(),
    scenarioInput.targetRarity,
    scenarioInput.battlePointPhase,
    scenario.mode === 'resolved' ? scenario.enemyDefenseBuff : scenarioInput.defenseBuff,
    scenario.mode === 'resolved' && Object.entries(scenario.initialBattlePointPoints ?? {}).sort(),
    ...(target?.class.kind === 'concrete' ? [] : [scenarioInput.classAffinity]),
    ...(target?.attribute.kind === 'concrete' ? [] : [scenarioInput.attributeAffinity]),
    ...(scenario.mode === 'manual'
      ? [
          scenarioInput.cardResistance,
          scenarioInput.npResistance,
          scenarioInput.specialResistance,
          scenarioInput.damageCut,
        ]
      : scenario.worldFactAssertions
          .filter(({ fact }) =>
            fact.kind === 'quantity'
              ? fact.quantity === 'targetRarity' || fact.quantity === 'battlePointPhase'
              : fact.scope === 'target' || fact.scope === 'targetState' || fact.scope === 'field',
          )
          .map(({ fact }) => JSON.stringify(fact))
          .sort()),
  ]);
  const v = result.versions;
  return {
    row:
      result.status === 'calculated'
        ? result.rows.find((row) => row.npLevel === input.npLevel)
        : undefined,
    request,
    result,
    precision: result.status === 'calculated' ? result.precision : undefined,
    conditions: {
      ...conditions,
      build: `Lv.${input.attackerLevel}・フォウ+${input.fouAtk}・ATK ${input.attackerAtk}`,
      np: `宝具Lv${input.npLevel}・OC${input.overcharge}${
        executionIntent.kind === 'manual' ? '' : `・開始NP ${executionIntent.initialNpGauge / 100}%`
      }`,
    },
    effectsKey: JSON.stringify([
      result.effects
        .filter(({ outcome }) => outcome === 'applied')
        .map(({ projectionKey }) => projectionKey)
        .sort(),
      input.attackBuff,
      input.defenseBuff,
      input.cardBuff,
      input.cardResistance,
      input.npDamageBuff,
      input.npResistance,
      input.powerMod,
      input.eventDamageBuff,
      input.npSpecialMultipliers,
      input.specialDamageBuff,
      input.specialResistance,
      input.flatDamage,
      input.damageCut,
      input.ignoreDamageCut,
    ]),
    supportKey: JSON.stringify(
      scenario.mode === 'resolved' && (scenario.support?.composition ?? null),
    ),
    enemyKey,
    versionKey: JSON.stringify([
      v.schemaVersion,
      v.masterDataVersion,
      v.engineVersion,
      v.gameRegion,
      v.masterDataLocale,
    ]),
    policyKey: JSON.stringify([
      executionIntent.kind,
      executionIntent.kind === 'ranking' ? executionIntent.policy : null,
      [...result.assumptions].sort(),
    ]),
    attackerId: input.attackerId,
    relativeTarget: target
      ? target.class.kind === 'relative' || target.attribute.kind === 'relative'
      : true,
  };
}

export function comparisonDifferenceBlock(a: ComparisonSnapshot, b: ComparisonSnapshot) {
  if (!a.row || !b.row) return '計算できない候補があるため、差分を表示していません。';
  if (a.versionKey !== b.versionKey) return '計算データの版が異なるため、差分を表示していません。';
  if (a.enemyKey !== b.enemyKey) return '敵条件が異なるため、差分を表示していません。';
  if (a.attackerId !== b.attackerId && (a.relativeTarget || b.relativeTarget))
    return '攻撃役が異なります。同じ敵のクラスと属性を指定すると差分を比較できます。';
  if (a.policyKey !== b.policyKey) return '計算の前提が異なるため、差分を表示していません。';
  if (a.precision !== 'exact' || b.precision !== 'exact')
    return '暫定値を含むため、差分を表示していません。';
  return null;
}
