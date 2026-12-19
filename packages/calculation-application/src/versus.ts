import { compileRankingExecutionPlan } from './rankingPolicyScenario';
import { evaluateRankingCandidateBatch } from './rankingCandidateBatch';
import {
  DEFAULT_RANKING_POLICY_CONDITIONS,
  type RankingPolicyConditions,
  type RankingProfileInput,
} from './rankingContracts';
import type { FixedOpponent } from './rankingCandidateSpace';
import { currentCalculationVersionContext } from './portableCalculation';
import {
  APP_VERSION,
  damageResolutionInputSchema,
  type DamageResolutionInput,
  type TargetContext,
} from '@fgo-lab/schema';
import { type MasterDataSnapshot, type ServantMaster } from '@fgo-lab/master-data';
import { calculateDamageResolutionValue } from './damageResolution';

export type { FixedOpponent };
export function servantOpponent(master: MasterDataSnapshot, enemy: ServantMaster): FixedOpponent {
  const cls = enemy.predicates.find((p) => p.kind === 'classIdentity');
  const attr = enemy.predicates.find((p) => p.kind === 'attributeIdentity');
  if (!cls || !attr) throw new TypeError('missing_enemy_identity');
  const families = enemy.predicates.flatMap((p) =>
    p.kind === 'familyMembership' ? [{ familyId: p.familyId }] : [],
  );
  const context: TargetContext = {
    class: { kind: 'concrete', classId: cls.classId },
    attribute: { kind: 'concrete', attribute: attr.attribute },
    families,
    absentFamilies: master.targetSemantics.execution.families
      .filter((f) => !families.some((e) => e.familyId === f.familyId))
      .map(({ familyId }) => ({ familyId })),
  };
  return { context, traits: enemy.traits, rarity: enemy.rarity, skills: [1, 2, 3] };
}
export type VersusOptions = { opponent: FixedOpponent; saved: boolean; oc: 1 | 2 | 3 | 4 | 5 };
export interface VersusRow {
  id: string;
  name: string;
  np: string;
  form: string | null;
  scope: 'single' | 'all';
  input: DamageResolutionInput;
  special: string[];
  skills: number[];
  approximate: boolean;
}
export interface VersusResult {
  rows: VersusRow[];
  excluded: string[];
}
export function compareAttacker(
  master: MasterDataSnapshot,
  attacker: ServantMaster,
  profile: RankingProfileInput,
  { opponent, saved, oc }: VersusOptions,
): VersusResult {
  const rows: VersusRow[] = [];
  const excluded: string[] = [];
  const common = {
    ...DEFAULT_RANKING_POLICY_CONDITIONS,
    conditionalEffects: 'satisfied' as const,
  };
  const conditions: RankingPolicyConditions = saved
    ? {
        ...common,
        population: 'owned',
        growthBasis: 'saved',
        levelBasis: 'ownedLevel',
        npLevelBasis: { kind: 'owned' },
      }
    : common;
  const plan = compileRankingExecutionPlan(attacker, master, profile, conditions, opponent);
  // A fixed 100% gauge keeps all five NP levels legal. External OC affects only the attack.
  if (oc > 1) plan.externalStages = oc - 1;
  const batch = evaluateRankingCandidateBatch(plan, master, {
    ...currentCalculationVersionContext(master),
    appVersion: APP_VERSION,
    gameRegion: 'JP',
    masterDataLocale: 'ja-JP',
  });
  for (const [key, acc] of batch.accumulators) {
    const winner = batch.selected.get(key);
    const exec = winner?.execution;
    const variant = exec?.noblePhantasmVariant;
    if (
      !winner ||
      acc.blocking ||
      exec?.status !== 'executable' ||
      exec.result.status !== 'calculated' ||
      exec.scenario.mode !== 'resolved' ||
      variant?.kind !== 'attack'
    ) {
      excluded.push(
        attacker.name + (acc.blocking ? '（条件不足・未対応）' : '（実行可能な手順なし）'),
      );
      continue;
    }
    const specialIds = new Set(
      exec.effectiveContributions.contributions
        .filter(
          (c) =>
            c.effective &&
            c.presentationCounted &&
            (c.modifier === 'powerMod' || c.modifier === 'npSpecial'),
        )
        .map((c) => c.contributionId),
    );
    const special = [
      ...new Set(
        exec.effects
          .filter((e) => e.contributionId !== null && specialIds.has(e.contributionId))
          .map((e) => e.label),
      ),
    ];
    if (specialIds.size && !special.length) special.push('特攻');
    rows.push({
      id: attacker.id,
      name: attacker.name,
      np: variant.name,
      form: winner.descriptor.attackProfile.terminalFormLabel,
      scope: variant.targetScope,
      input: exec.input,
      special,
      skills: exec.scenario.preNoblePhantasmPlan.flatMap((c) =>
        c.kind === 'useSkillSlot' ? [c.slot] : [],
      ),
      approximate: exec.result.precision !== 'exact',
    });
  }
  return { rows, excluded };
}
export const emptyBuffs = { attack: 0, buster: 0, arts: 0, quick: 0, np: 0, power: 0, ce: 0 };
export type VersusBuffs = typeof emptyBuffs;
// Keep the selected preparation fixed when previewing changes to external modifiers.
export function applyVersusBuffs(
  base: DamageResolutionInput,
  buffs: VersusBuffs,
  rules: MasterDataSnapshot['combatRules'],
) {
  const adjusted = damageResolutionInputSchema.safeParse({
    ...base,
    attackBuff: base.attackBuff + buffs.attack / 100,
    cardBuff: base.cardBuff + buffs[base.cardType] / 100,
    npDamageBuff: base.npDamageBuff + buffs.np / 100,
    powerMod: base.powerMod + buffs.power / 100,
    craftEssenceAtk: base.craftEssenceAtk + buffs.ce,
  });
  if (!adjusted.success) return null;
  const result = calculateDamageResolutionValue(adjusted.data, rules);
  return result.status === 'calculated' ? { input: adjusted.data, damage: result.rows } : null;
}
