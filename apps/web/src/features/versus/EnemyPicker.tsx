import type { FixedOpponent } from '@fgo-lab/calculation-application';
import { canonicalTargetClassIdSchema, canonicalTargetAttributeSchema } from '@fgo-lab/schema';
import { useMemo, useState } from 'react';
import type { MasterDataSnapshot, ServantMaster } from '@fgo-lab/master-data';
import { MasterImage } from '../../ui/MasterImage';
import { ServantFilterIcon } from '../../ui/ServantFilterIcon';
import {
  allServantClasses,
  servantClassIconUrl,
  servantClassLabels,
} from '../../ui/servantFilterOptions';
import { traitLabel } from '../calculator/traitPresentation';

const editable = [
  'dragon',
  'divine',
  'demonic',
  'undead',
  'king',
  'humanoid',
  'servant',
  'genderMale',
  'genderFemale',
  'wildbeast',
  'mechanical',
  'superGiant',
  'oni',
  'demon',
  'fae',
  'riding',
  'weakToEnumaElish',
  'saberface',
  'arthur',
  'alignmentEvil',
  'alignmentGood',
  'alignmentChaotic',
  'alignmentLawful',
  'threatToHumanity',
];
function labels(enemy: ServantMaster) {
  return enemy.traits.map(traitLabel).filter((t) => t !== '未登録条件');
}
export function EnemyPicker({
  master,
  enemyId,
  onSelect,
  hp,
  onHp,
  opponent,
  onOpponent,
}: {
  master: MasterDataSnapshot;
  enemyId: string | undefined;
  onSelect: (id: string | undefined) => void;
  hp: string;
  onHp: (value: string) => void;
  opponent: FixedOpponent | undefined;
  onOpponent: (o: FixedOpponent) => void;
}) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const enemy = master.servants.find((s) => s.id === enemyId);
  const matches = useMemo(() => {
    const cls = allServantClasses.find((o) => o.id === group);
    const words = query.trim().toLowerCase().split(/\s+/);
    return master.servants.filter((s) => {
      if (cls && !cls.values.includes(s.classId)) return false;
      const text = [s.name, servantClassLabels.get(s.classId), ...labels(s)]
        .join(' ')
        .toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [group, master, query]);
  return (
    <section className="enemy" aria-label="仮想敵">
      <div className="enemy-head">
        {enemy ? (
          <MasterImage
            key={enemy.id}
            src={enemy.imageKey}
            alt=""
            fallback={enemy.name}
            className="enemy-face"
          />
        ) : null}
        <strong>
          {enemy
            ? 'VS ' +
              enemy.name +
              '（' +
              (servantClassLabels.get(enemy.classId) ?? enemy.classId) +
              '）'
            : enemyId
              ? 'この敵は現在のデータにありません'
              : opponent?.context.class.kind === 'concrete'
                ? 'VS ' +
                  (servantClassLabels.get(opponent.context.class.classId) ??
                    opponent.context.class.classId)
                : '仮想敵を選択'}
        </strong>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '一覧を閉じる' : enemy ? '敵を変更' : '仮想敵を選ぶ'}
        </button>
        {opponent ? (
          <button
            type="button"
            onClick={() => {
              onSelect(undefined);
              setOpen(true);
            }}
          >
            解除
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="enemy-picker">
          <input
            type="search"
            aria-label="敵の名前・特性"
            placeholder="名前・特性で検索（例：竜 女性）"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="enemy-classes">
            <button type="button" aria-pressed={!group} onClick={() => setGroup('')}>
              全て
            </button>
            {allServantClasses.map((o) => (
              <button
                type="button"
                key={o.id}
                title={o.label}
                aria-label={o.label}
                aria-pressed={group === o.id}
                onClick={() => setGroup(group === o.id ? '' : o.id)}
              >
                <ServantFilterIcon
                  src={servantClassIconUrl(o)}
                  fallback={o.label[0]!}
                  className="enemy-icon"
                />
              </button>
            ))}
          </div>
          {group && (
            <button
              type="button"
              onClick={() => {
                const classId = canonicalTargetClassIdSchema.parse(group);
                onSelect(undefined);
                onOpponent({
                  context: {
                    class: { kind: 'concrete', classId },
                    attribute: { kind: 'relative', relation: 'neutral' },
                    families: [],
                    absentFamilies: [],
                  },
                  traits: [],
                  skills: [1, 2, 3],
                });
                setOpen(false);
              }}
            >
              このクラスだけ指定（属性等倍・特性なし）
            </button>
          )}
          <small>敵候補 {matches.length}騎 ・ サーヴァントの基本特性を使用</small>
          <div key={group + ':' + query} className="enemy-grid">
            {matches.map((s) => {
              const cls = allServantClasses.find((o) => o.values.includes(s.classId));
              return (
                <button
                  type="button"
                  title={s.name}
                  aria-label={s.name + '（' + (cls?.label ?? s.classId) + '）'}
                  aria-pressed={s.id === enemyId}
                  key={s.id}
                  onClick={() => {
                    onSelect(s.id);
                    setOpen(false);
                  }}
                >
                  <MasterImage src={s.imageKey} alt="" fallback={s.name} className="enemy-face" />
                  {cls ? (
                    <ServantFilterIcon
                      src={servantClassIconUrl(cls)}
                      fallback={cls.label[0]!}
                      className="enemy-corner"
                    />
                  ) : null}
                  <span>{s.name}</span>
                </button>
              );
            })}
          </div>
          {!matches.length ? (
            <button
              type="button"
              onClick={() => {
                setGroup('');
                setQuery('');
              }}
            >
              絞り込みをクリア
            </button>
          ) : null}
        </div>
      ) : null}
      {opponent && !open ? (
        <>
          {!enemy && (
            <label>
              敵の属性
              <select
                value={
                  opponent.context.attribute.kind === 'concrete'
                    ? opponent.context.attribute.attribute
                    : ''
                }
                onChange={(e) => {
                  const attr = e.target.value;
                  onOpponent({
                    ...opponent,
                    context: {
                      ...opponent.context,
                      attribute: attr
                        ? {
                            kind: 'concrete',
                            attribute: canonicalTargetAttributeSchema.parse(attr),
                          }
                        : { kind: 'relative', relation: 'neutral' },
                    },
                  });
                }}
              >
                <option value="">等倍</option>
                <option value="man">人</option>
                <option value="earth">地</option>
                <option value="sky">天</option>
                <option value="star">星</option>
                <option value="beast">獣</option>
              </select>
            </label>
          )}
          <div className="enemy-tags">
            {opponent.traits
              .map(traitLabel)
              .filter((t) => t !== '未登録条件')
              .map((t, i) => (
                <span key={i}>{t}</span>
              ))}
          </div>
          <div className="enemy-head">
            <label>
              残りHP
              <input
                type="number"
                min="1"
                max="99999999"
                placeholder="任意"
                value={hp}
                onChange={(e) => onHp(e.target.value)}
              />
            </label>
            <details>
              <summary>特性を調整</summary>
              <div className="enemy-classes">
                {editable.map((t) => (
                  <button
                    type="button"
                    key={t}
                    aria-pressed={opponent.traits.includes(t)}
                    onClick={() =>
                      onOpponent({
                        ...opponent,
                        traits: opponent.traits.includes(t)
                          ? opponent.traits.filter((x) => x !== t)
                          : [...opponent.traits, t],
                      })
                    }
                  >
                    {traitLabel(t)}
                  </button>
                ))}
              </div>
              <small>変更は選んだ特性だけに適用します。再選択で初期値に戻ります。</small>
            </details>
          </div>
          <small>敵1体の基本特性で比較。クエスト固有の耐性・再臨差は未反映です。</small>
        </>
      ) : null}
    </section>
  );
}
