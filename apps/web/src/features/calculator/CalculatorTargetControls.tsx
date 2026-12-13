import { applyTargetContextCommand } from '@fgo-lab/calculation-application';
import {
  attributeRelationFromMultiplier,
  availableTargetClassRelations,
  classRelationFromMultiplier,
} from '@fgo-lab/calc-core';
import type { MasterDataSnapshot, ServantMaster } from '@fgo-lab/master-data';
import { canonicalTargetClassIdSchema, canonicalTargetAttributeSchema } from '@fgo-lab/schema';
import type {
  CalculationScenario,
  CanonicalTargetClassId,
  CanonicalTargetFamilyId,
  DamageResolutionInput,
} from '@fgo-lab/schema';
import { servantClassLabels } from '../../ui/servantFilterOptions';

type ResolvedScenario = Extract<CalculationScenario, { mode: 'resolved' }>;

const targetFamilyLabels: Record<CanonicalTargetFamilyId, string> = {
  beast: 'ビースト',
  demonGodPillar: '魔神柱',
};

function targetClassName(classId: CanonicalTargetClassId): string {
  const label = servantClassLabels.get(classId) ?? classId;
  return classId === 'beastEresh' || classId === 'unBeastOlgaMarie'
    ? `${label}（${classId}）`
    : label;
}

export function describeConcreteTarget(resolvedScenario: ResolvedScenario | null) {
  return resolvedScenario === null
    ? []
    : [
        ...(resolvedScenario.targetContext.class.kind === 'concrete'
          ? [`対象クラス ${targetClassName(resolvedScenario.targetContext.class.classId)}`]
          : []),
        ...(resolvedScenario.targetContext.attribute.kind === 'concrete'
          ? [`対象属性 ${resolvedScenario.targetContext.attribute.attribute}`]
          : []),
        ...resolvedScenario.targetContext.families.map(({ familyId }) => `対象特性 ${familyId}`),
        ...resolvedScenario.targetContext.absentFamilies.map(
          ({ familyId }) => `対象特性 ${familyId}ではない`,
        ),
      ];
}

export function CalculatorTargetControls({
  master,
  input,
  attackerClass,
  scenario,
  onScenarioChange,
}: {
  master: Pick<MasterDataSnapshot, 'combatRules' | 'targetSemantics'>;
  input: Pick<DamageResolutionInput, 'classAffinity' | 'attributeAffinity'>;
  attackerClass: ServantMaster['classId'] | undefined;
  scenario: CalculationScenario;
  onScenarioChange: (scenario: CalculationScenario) => Promise<void>;
}) {
  const resolvedScenario = scenario.mode === 'resolved' ? scenario : null;
  const availableClassRelations = new Set(
    attackerClass === undefined
      ? []
      : availableTargetClassRelations(attackerClass, master.combatRules),
  );
  function changeAffinitySituation(key: 'classAffinity' | 'attributeAffinity', value: number) {
    if (scenario.mode === 'manual') {
      void onScenarioChange({ ...scenario, manual: { ...scenario.manual, [key]: value } });
      return;
    }
    void onScenarioChange({
      ...scenario,
      targetContext: applyTargetContextCommand(
        scenario.targetContext,
        key === 'classAffinity'
          ? { kind: 'setClassRelation', relation: classRelationFromMultiplier(value) }
          : { kind: 'setAttributeRelation', relation: attributeRelationFromMultiplier(value) },
      ),
    });
  }
  function changeTargetIdentity(kind: 'class' | 'attribute', value: string) {
    if (scenario.mode !== 'resolved') return;
    const command =
      kind === 'class'
        ? {
            kind: 'setConcreteClass' as const,
            classId: canonicalTargetClassIdSchema.parse(value),
          }
        : {
            kind: 'setConcreteAttribute' as const,
            attribute: canonicalTargetAttributeSchema.parse(value),
          };
    void onScenarioChange({
      ...scenario,
      targetContext: applyTargetContextCommand(scenario.targetContext, command),
    });
  }
  function changeTargetFamily(familyId: CanonicalTargetFamilyId, value: string) {
    if (scenario.mode !== 'resolved') return;
    let targetContext = scenario.targetContext;
    if (value === 'present')
      targetContext = applyTargetContextCommand(targetContext, {
        kind: 'setFamily',
        familyId,
        enabled: true,
      });
    else if (value === 'absent')
      targetContext = applyTargetContextCommand(targetContext, {
        kind: 'setFamilyAbsent',
        familyId,
        absent: true,
      });
    else if (value === 'unspecified') {
      targetContext = applyTargetContextCommand(targetContext, {
        kind: 'setFamily',
        familyId,
        enabled: false,
      });
      targetContext = applyTargetContextCommand(targetContext, {
        kind: 'setFamilyAbsent',
        familyId,
        absent: false,
      });
    } else throw new TypeError(`unknown_target_family_selection:${value}`);
    void onScenarioChange({ ...scenario, targetContext });
  }
  return (
    <>
      <label>
        クラス相性の状況
        <select
          value={
            resolvedScenario?.targetContext.class.kind === 'concrete'
              ? `class:${resolvedScenario.targetContext.class.classId}`
              : String(input.classAffinity)
          }
          onChange={(event) => {
            const selected = event.target.value;
            if (selected.startsWith('class:'))
              changeTargetIdentity('class', selected.slice('class:'.length));
            else changeAffinitySituation('classAffinity', Number(selected));
          }}
        >
          <option
            value="2"
            disabled={resolvedScenario !== null && !availableClassRelations.has('advantage2')}
          >
            有利（2.0倍）
          </option>
          <option
            value="1.5"
            disabled={resolvedScenario !== null && !availableClassRelations.has('advantage15')}
          >
            攻撃有利（1.5倍）
          </option>
          <option
            value="1"
            disabled={resolvedScenario !== null && !availableClassRelations.has('neutral')}
          >
            等倍（1.0倍）
          </option>
          <option
            value="0.5"
            disabled={resolvedScenario !== null && !availableClassRelations.has('disadvantage')}
          >
            不利（0.5倍）
          </option>
          {![0.5, 1, 1.5, 2].includes(input.classAffinity) ? (
            <option value={String(input.classAffinity)}>直接入力（{input.classAffinity}倍）</option>
          ) : null}
          {resolvedScenario ? (
            <optgroup label="対象クラスを指定">
              {master.targetSemantics.execution.classIdentities.map((classId) => (
                <option key={classId} value={`class:${classId}`}>
                  {targetClassName(classId)}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </label>
      <label>
        属性相性の状況
        <select
          value={
            resolvedScenario?.targetContext.attribute.kind === 'concrete'
              ? `attribute:${resolvedScenario.targetContext.attribute.attribute}`
              : String(input.attributeAffinity)
          }
          onChange={(event) => {
            const selected = event.target.value;
            if (selected.startsWith('attribute:'))
              changeTargetIdentity('attribute', selected.slice('attribute:'.length));
            else changeAffinitySituation('attributeAffinity', Number(selected));
          }}
        >
          <option value="1.1">有利（1.1倍）</option>
          <option value="1">等倍（1.0倍）</option>
          <option value="0.9">不利（0.9倍）</option>
          {![0.9, 1, 1.1].includes(input.attributeAffinity) ? (
            <option value={String(input.attributeAffinity)}>
              直接入力（{input.attributeAffinity}倍）
            </option>
          ) : null}
          {resolvedScenario ? (
            <optgroup label="対象属性を指定">
              {master.targetSemantics.execution.attributeIdentities.map((attribute) => (
                <option key={attribute} value={`attribute:${attribute}`}>
                  {attribute}
                </option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </label>
      {resolvedScenario
        ? master.targetSemantics.execution.families.map(({ familyId }) => (
            <label key={`target-family:${familyId}`}>
              対象特性 {targetFamilyLabels[familyId]}
              <select
                value={
                  resolvedScenario.targetContext.families.some(
                    (family) => family.familyId === familyId,
                  )
                    ? 'present'
                    : resolvedScenario.targetContext.absentFamilies.some(
                          (family) => family.familyId === familyId,
                        )
                      ? 'absent'
                      : 'unspecified'
                }
                onChange={(event) => changeTargetFamily(familyId, event.target.value)}
              >
                <option value="unspecified">未指定</option>
                <option value="present">該当する</option>
                <option value="absent">該当しない</option>
              </select>
            </label>
          ))
        : null}
    </>
  );
}
