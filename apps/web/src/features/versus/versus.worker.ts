import {
  compareAttacker,
  RankingBasisFailure,
  type RankingProfileInput,
  type VersusOptions,
  type VersusResult,
} from '@fgo-lab/calculation-application';
import { isOwned } from '@fgo-lab/profile-domain';
import type { MasterDataSnapshot } from '@fgo-lab/master-data';
export interface Job {
  master: MasterDataSnapshot;
  profile: RankingProfileInput;
  options: VersusOptions;
}
export type Progress = VersusResult & { done: number; total: number };
self.onmessage = ({ data: { master, profile, options } }: MessageEvent<Job>) => {
  const attackers = master.servants.filter(
    (s) =>
      (!options.saved || isOwned(profile.servantBuilds[s.id])) &&
      s.noblePhantasmVariantGroups.some((g) => g.variants.some((v) => v.kind === 'attack')),
  );
  const result: Progress = { rows: [], excluded: [], total: attackers.length, done: 0 };
  for (const attacker of attackers) {
    try {
      const item = compareAttacker(master, attacker, profile, options);
      result.rows.push(...item.rows);
      result.excluded.push(...item.excluded);
    } catch (error) {
      if (!(error instanceof RankingBasisFailure)) throw error;
      result.excluded.push(attacker.name + '（保存育成を確認）');
    }
    result.done++;
    if (result.done % 20 === 0 && result.done !== result.total)
      self.postMessage({ ...result, rows: [], excluded: [] });
  }
  self.postMessage(result);
};
