import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  applyVersusBuffs,
  emptyBuffs,
  servantOpponent,
  type FixedOpponent,
  type VersusBuffs,
  type VersusOptions,
  type RankingProfileInput,
} from '@fgo-lab/calculation-application';
import { isOwned } from '@fgo-lab/profile-domain';
import type { MasterDataSnapshot } from '@fgo-lab/master-data';
import type { DamageResolutionInput, DamageRow } from '@fgo-lab/schema';
import { MasterImage } from '../../ui/MasterImage';
import { numberFormatter } from '../../ui/i18n';
import { EnemyPicker } from './EnemyPicker';
import type { Progress, Job } from './versus.worker';
import './versus.css';

const levels = [1, 2, 3, 4, 5] as const;
const fields: readonly [keyof VersusBuffs, string][] = [
  ['attack', '攻撃力'],
  ['np', '宝具威力'],
  ['power', '特攻状態'],
  ['buster', 'Buster'],
  ['arts', 'Arts'],
  ['quick', 'Quick'],
  ['ce', '礼装ATK'],
];
const fmt = (n: number) => numberFormatter.format(n);
type Metric = 'minimum' | 'average' | 'maximum';
type Props = {
  master: MasterDataSnapshot;
  builds: RankingProfileInput['servantBuilds'];
  onCalculate: (input: DamageResolutionInput) => Promise<void>;
};
function useComparison(job: Job | null) {
  const [state, setState] = useState<{ job: Job; result: Progress | null } | null>(null);
  useEffect(() => {
    if (!job) return;
    const worker = new Worker(new URL('./versus.worker.ts', import.meta.url), { type: 'module' });
    let active = true;
    worker.onmessage = ({ data }: MessageEvent<Progress>) => {
      if (active) setState({ job, result: data });
    };
    worker.onerror = () => {
      if (active) setState({ job, result: null });
    };
    const timer = setTimeout(() => worker.postMessage(job), 200);
    return () => {
      active = false;
      clearTimeout(timer);
      worker.terminate();
    };
  }, [job]);
  return state?.job === job ? state.result : undefined;
}

function deficit(input: DamageResolutionInput, hp: number, master: MasterDataSnapshot) {
  const reaches = (attack: number, ce: number) =>
    (applyVersusBuffs(input, { ...emptyBuffs, attack, ce }, master.combatRules)?.damage[
      input.npLevel - 1
    ]?.minimum ?? -1) >= hp;
  function required(limit: number, check: (v: number) => boolean) {
    let low = 0,
      high = limit;
    if (high < 0 || !check(high)) return '範囲外';
    while (low < high) {
      const mid = Math.floor((low + high) / 2);
      if (check(mid)) high = mid;
      else low = mid + 1;
    }
    return '+' + fmt(low);
  }
  const unit = master.servants.find((s) => s.id === input.attackerId);
  const level = Object.entries(unit?.atkByLevel ?? {})
    .map(([lv, atk]) => ({ lv: Number(lv), atk }))
    .filter((x) => x.lv > input.attackerLevel)
    .sort((a, b) => a.lv - b.lv)
    .find(
      ({ atk }) =>
        (applyVersusBuffs({ ...input, attackerAtk: atk }, emptyBuffs, master.combatRules)?.damage[
          input.npLevel - 1
        ]?.minimum ?? -1) >= hp,
    );
  return (
    '最低乱数で届く追加量の目安（各条件を単独で変更）　攻撃力 ' +
    required(Math.floor((5 - input.attackBuff) * 100), (v) => reaches(v, 0)) +
    ' % ／ 礼装ATK ' +
    required(10000 - input.craftEssenceAtk, (v) => reaches(0, v)) +
    ' ／ ATK成長のみ ' +
    (level ? 'Lv' + String(level.lv) : '範囲外')
  );
}

export function Versus({ master, builds, onCalculate }: Props) {
  const [enemyId, setEnemyId] = useState<string>();
  const [opponent, setOpponent] = useState<FixedOpponent>();
  const [hp, setHp] = useState('');
  const [buffs, setBuffs] = useState(emptyBuffs);
  const [oc, setOc] = useState<VersusOptions['oc']>(1);
  const [skills, setSkills] = useState([1, 2, 3]);
  const owns = Object.values(builds).some(isOwned);
  const [basis, setBasis] = useState(owns ? 'saved' : 'all');
  const [sort, setSort] = useState(owns ? 'owned' : '1');
  const [metric, setMetric] = useState<Metric>('minimum');
  const [only, setOnly] = useState(false);
  const [scope, setScope] = useState('');
  const [card, setCard] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<{ key: string; level: number }>();
  const [limit, setLimit] = useState(40);
  const [error, setError] = useState('');
  const hpValid = !hp || (Number.isSafeInteger(+hp) && +hp > 0 && +hp <= 99999999);
  const goal = hpValid ? Number(hp) : 0;
  const saved = basis === 'saved';
  const job = useMemo<Job | null>(
    () =>
      opponent
        ? {
            master,
            profile: { servantBuilds: builds },
            options: { opponent: { ...opponent, skills }, oc, saved },
          }
        : null,
    [master, opponent, skills, builds, oc, saved],
  );
  const result = useComparison(job);
  const done = result && result.done === result.total;
  const lookup = useMemo(() => new Map(master.servants.map((s) => [s.id, s])), [master]);
  const { entries, invalid } = useMemo(() => {
    const invalid: string[] = [];
    const entries = (result?.rows ?? []).flatMap((r, i) => {
      const value = applyVersusBuffs(r.input, buffs, master.combatRules);
      if (!value) {
        invalid.push(r.name + '（補正値が計算範囲外）');
        return [];
      }
      const owned = builds[r.id]?.npLevel ?? 0;
      const cells = value.damage;
      return [{ ...r, ...value, owned, cells, key: r.id + '-' + String(i) }];
    });
    return { entries, invalid };
  }, [result, master, builds, buffs]);
  const sortLevel = (owned: number) =>
    sort === 'owned' ? owned : sort === 'threshold' ? 1 : Number(sort);
  const rows = entries.filter(
    (r) =>
      (basis !== 'owned' || r.owned) &&
      (!only || r.special.length) &&
      (!scope || scope === r.scope) &&
      (!card || card === r.input.cardType) &&
      r.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  function score(r: (typeof rows)[number]) {
    if (sort === 'threshold' && goal) {
      const level = r.cells.find((d) => d.minimum >= goal)?.npLevel;
      return level ? 6 - level : 0;
    }
    return r.cells[sortLevel(r.owned) - 1]?.[metric] ?? -1;
  }
  rows.sort((a, b) => score(b) - score(a) || a.name.localeCompare(b.name, 'ja'));
  const failures = [...(result?.excluded ?? []), ...invalid];
  const outcome = (d: DamageRow) =>
    !goal ? '' : d.minimum >= goal ? '最低で到達' : d.maximum >= goal ? '乱数次第' : '不足';
  function update(key: keyof VersusBuffs, n: number) {
    setBuffs({ ...buffs, [key]: Math.max(0, Math.min(key === 'ce' ? 10000 : 500, Math.trunc(n))) });
  }
  return (
    <div className="versus">
      <EnemyPicker
        master={master}
        enemyId={enemyId}
        opponent={opponent}
        onOpponent={setOpponent}
        hp={hp}
        onHp={setHp}
        onSelect={(id) => {
          setEnemyId(id);
          setSelected(undefined);
          setHp('');
          const enemy = id ? lookup.get(id) : undefined;
          setOpponent(enemy ? servantOpponent(master, enemy) : undefined);
        }}
      />
      {!hpValid && <p role="alert">残りHPは1〜99,999,999の整数か空欄にしてください。</p>}
      <section className="vs-panel">
        <div className="vs-line">
          <strong>外部バフ・礼装</strong>
          <small>自己バフを除いた合計値。特攻状態は全員に加算</small>
          <button type="button" onClick={() => setBuffs(emptyBuffs)}>
            補正をクリア
          </button>
        </div>
        <div className="vs-fields">
          {fields.map(([key, label]) => (
            <div key={key}>
              <label>
                {label}
                {key === 'ce' ? '' : ' (%)'}
                <input
                  type="number"
                  min="0"
                  max={key === 'ce' ? 10000 : 500}
                  value={buffs[key] || ''}
                  placeholder="0"
                  onChange={(e) => update(key, Number(e.target.value))}
                />
              </label>
              <div>
                {(key === 'ce'
                  ? [1000, 2000, 2400]
                  : key === 'power'
                    ? [30, 50, 100]
                    : [10, 20, 50]
                ).map((n) => (
                  <button
                    key={n}
                    type="button"
                    aria-label={label + (key === 'ce' ? ' ' : ' +') + String(n)}
                    onClick={() => update(key, key === 'ce' ? n : buffs[key] + n)}
                  >
                    {key === 'ce' ? '' : '+'}
                    {n}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="vs-line">
          <label>
            育成
            <select
              value={basis}
              onChange={(e) => {
                setBasis(e.target.value);
                setSort(e.target.value === 'all' ? '1' : 'owned');
              }}
            >
              <option value="all">全騎・共通育成</option>
              <option value="owned">保有のみ・共通育成</option>
              <option value="saved">保有のみ・保存育成</option>
            </select>
          </label>
          <label>
            外部OC込み
            <select
              value={oc}
              onChange={(e) => {
                const n = Number(e.target.value);
                setOc(levels.find((level) => level === n) ?? 1);
              }}
            >
              {levels.map((n) => (
                <option key={n} value={n}>
                  OC{n}（+{n - 1}）
                </option>
              ))}
            </select>
          </label>
          <div>
            <strong>使用可能なスキル</strong>
            <div className="vs-group">
              <button aria-pressed={!skills.length} onClick={() => setSkills([])}>
                なし
              </button>
              <button aria-pressed={skills.length === 3} onClick={() => setSkills([1, 2, 3])}>
                全て
              </button>
              {[1, 2, 3].map((n) => (
                <button
                  key={n}
                  aria-pressed={skills.includes(n)}
                  onClick={() =>
                    setSkills(skills.includes(n) ? skills.filter((k) => k !== n) : [...skills, n])
                  }
                >
                  S{n}
                </button>
              ))}
            </div>
          </div>
        </div>
        <small>
          {saved ? '保存したLv・フォウ・スキルを使用' : '自然上限・フォウ1,000・スキルLv10'}
          。パッシブと宝具前効果は常に判定。変身宝具を使う手順は除外します。
        </small>
      </section>
      {opponent && (
        <section className="vs-panel">
          <div className="vs-line">
            <strong>アタッカー候補</strong>
            <span role="status">
              {result === null
                ? '計算に失敗しました'
                : done
                  ? String(rows.length) + '件表示 ／ ' + String(entries.length) + '件計算'
                  : result
                    ? '計算中 ' + String(result.done) + ' / ' + String(result.total)
                    : '計算準備中…'}
            </span>
          </div>
          <div className="vs-line">
            <label>
              名前
              <input
                type="search"
                placeholder="アタッカー"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <label>
              対象
              <select value={scope} onChange={(e) => setScope(e.target.value)}>
                <option value="">全宝具</option>
                <option value="all">全体</option>
                <option value="single">単体</option>
              </select>
            </label>
            <label>
              カード
              <select value={card} onChange={(e) => setCard(e.target.value)}>
                <option value="">全色</option>
                <option value="buster">Buster</option>
                <option value="arts">Arts</option>
                <option value="quick">Quick</option>
              </select>
            </label>
            <label>
              火力
              <select value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
                <option value="minimum">最低</option>
                <option value="average">平均</option>
                <option value="maximum">最大</option>
              </select>
            </label>
            <label>
              並び順
              <select
                value={sort === 'threshold' && !goal ? '1' : sort}
                onChange={(e) => setSort(e.target.value)}
              >
                <option value="owned">所持Lvの火力順</option>
                {levels.map((n) => (
                  <option key={n} value={n}>
                    宝具{n}火力順
                  </option>
                ))}
                <option value="threshold" disabled={!goal}>
                  到達する最低宝具Lv
                </option>
              </select>
            </label>
            <button aria-pressed={only} onClick={() => setOnly(!only)}>
              特攻ありのみ
            </button>
          </div>
          <small>
            セルを押すと内訳と不足分を表示。太枠は所持宝具Lv。各列は同一手順での試算です。※は暫定値。確率効果の成功を含む場合があります。
            {goal ? '判定はHP ' + fmt(goal) + ' と最低・最大乱数の比較です。' : ''}
            開始NP100%に外部OCを加算し、自己効果は別途判定。
          </small>
          {done && !rows.length && (
            <p>
              {basis !== 'all' && !owns
                ? '所持登録がありません。「全騎・共通育成」で試せます。'
                : '一致する候補がありません。絞り込みやスキルを確認してください。'}
            </p>
          )}
          {rows.length > 0 && (
            <div className="vs-scroll">
              <table>
                <thead>
                  <tr>
                    <th>サーヴァント</th>
                    {levels.map((n) => (
                      <th key={n}>
                        <button onClick={() => setSort(String(n))}>
                          宝具{n}
                          {sort === String(n) ? ' ↓' : ''}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, limit).map((r) => {
                    const unit = lookup.get(r.id);
                    const cell = r.key === selected?.key ? r.cells[selected.level - 1] : null;
                    return (
                      <Fragment key={r.key}>
                        <tr>
                          <th scope="row">
                            <div className="vs-unit">
                              <MasterImage src={unit?.imageKey ?? null} alt="" fallback={r.name} />
                              <div>
                                {r.name}
                                {r.approximate ? '※' : ''}
                                <small>
                                  {r.form} {r.scope === 'all' ? '全体' : '単体'}・
                                  {r.input.cardType.toUpperCase()}・Lv{r.input.attackerLevel}
                                </small>
                                {r.special.length > 0 && <em>特攻適用</em>}
                              </div>
                            </div>
                          </th>
                          {r.cells.map((d, i) => (
                            <td key={i}>
                              <button
                                className={r.owned === d.npLevel ? 'owned' : ''}
                                data-result={outcome(d)}
                                aria-expanded={d === cell}
                                onClick={() => {
                                  setError('');
                                  setSelected(
                                    cell === d ? undefined : { key: r.key, level: d.npLevel },
                                  );
                                }}
                              >
                                {fmt(d[metric])}
                                <small>{outcome(d)}</small>
                              </button>
                            </td>
                          ))}
                        </tr>
                        {cell && (
                          <tr>
                            <td colSpan={6}>
                              <div className="vs-detail">
                                <strong>
                                  {r.np} ・ 宝具{cell.npLevel} ・ 発動時OC{r.input.overcharge}
                                </strong>
                                <p>
                                  最低 {fmt(cell.minimum)} ／ 平均 {fmt(cell.average)} ／ 最大{' '}
                                  {fmt(cell.maximum)}{' '}
                                  {goal
                                    ? '（最低で' +
                                      (cell.minimum >= goal ? '+' : '−') +
                                      fmt(Math.abs(cell.minimum - goal)) +
                                      '）'
                                    : ''}
                                </p>
                                <p>
                                  クラス ×{r.input.classAffinity} ・ 属性 ×
                                  {r.input.attributeAffinity} ・{' '}
                                  {r.skills.length
                                    ? r.skills.map((n) => 'S' + String(n)).join(' → ')
                                    : 'スキルなし'}{' '}
                                  ・ {r.special.join('、') || '自己特攻なし'}
                                </p>
                                <p>
                                  攻撃力 {Math.round(r.input.attackBuff * 100)}% ・ カード{' '}
                                  {Math.round(r.input.cardBuff * 100)}% ・ 宝具威力{' '}
                                  {Math.round(r.input.npDamageBuff * 100)}% ・ 特攻状態{' '}
                                  {Math.round(r.input.powerMod * 100)}% ・ 宝具特攻 ×
                                  {r.input.npSpecialMultipliers[cell.npLevel - 1]}
                                </p>
                                {goal > cell.minimum && (
                                  <p>
                                    {deficit({ ...r.input, npLevel: cell.npLevel }, goal, master)}
                                  </p>
                                )}
                                <button
                                  onClick={() =>
                                    void onCalculate({ ...r.input, npLevel: cell.npLevel }).catch(
                                      () => setError('計算機に引き継げませんでした。'),
                                    )
                                  }
                                >
                                  合計値を手動計算で開く
                                </button>
                                {error && <p role="alert">{error}</p>}
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {rows.length > limit && (
            <button onClick={() => setLimit(limit + 40)}>
              さらに表示（残り{rows.length - limit}件）
            </button>
          )}
          {failures.length > 0 && (
            <details>
              <summary>計算対象外 {failures.length}件</summary>
              {failures.join('、')}
            </details>
          )}
        </section>
      )}
    </div>
  );
}
