import { useId, useState } from 'react';
import { numberFormatter } from '../../ui/i18n';
import { comparisonDifferenceBlock, type ComparisonSnapshot } from './comparisonModel';

const conditionRows = [
  ['attacker', '攻撃役'],
  ['build', '育成'],
  ['np', '宝具・OC'],
  ['craftEssence', '礼装'],
  ['support', '支援'],
  ['target', '対象・相性'],
] as const;
const damageRows = [
  ['minimum', '最低'],
  ['average', '平均'],
  ['maximum', '最大'],
] as const;
const signedNumberFormatter = new Intl.NumberFormat('ja-JP', {
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
});

export function CalculationComparison({ current }: { current: ComparisonSnapshot }) {
  const [baseline, setBaseline] = useState<ComparisonSnapshot | null>(null);
  const heading = useId();
  const block = baseline ? comparisonDifferenceBlock(baseline, current) : null;

  return (
    <section className="calculation-comparison" aria-labelledby={heading}>
      <div className="comparison-heading">
        <h3 id={heading}>編成比較</h3>
        <button
          type="button"
          disabled={!baseline && !current.row}
          onClick={() => setBaseline(baseline ? null : structuredClone(current))}
        >
          {baseline ? '固定を解除' : '今の結果をAに固定'}
        </button>
      </div>
      {baseline ? (
        <>
          <p>今の条件を編集すると、Bだけが変わります。この画面を離れると固定は解除されます。</p>
          <p role="status">{block}</p>
          <table>
            <caption>宝具ダメージ比較</caption>
            <thead>
              <tr>
                <th scope="col">指標</th>
                <th scope="col">
                  A 固定{baseline.precision === 'approximate' && <small>暫定値</small>}
                </th>
                <th scope="col">
                  B 現在{current.precision === 'approximate' && <small>暫定値</small>}
                </th>
                {!block && <th scope="col">B − A</th>}
              </tr>
            </thead>
            <tbody>
              {damageRows.map(([key, label]) => {
                const a = baseline.row?.[key];
                const b = current.row?.[key];
                const delta =
                  a !== undefined && b !== undefined ? Math.round(b) - Math.round(a) : undefined;
                return (
                  <tr key={key}>
                    <th scope="row">{label}</th>
                    <td>{a === undefined ? '計算不可' : numberFormatter.format(a)}</td>
                    <td>{b === undefined ? '計算不可' : numberFormatter.format(b)}</td>
                    {!block && (
                      <td>{delta === undefined ? '—' : signedNumberFormatter.format(delta)}</td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <dl className="comparison-conditions">
            {conditionRows.map(([key, label]) => {
              const a = baseline.conditions[key];
              const b = current.conditions[key];
              if (a === b && !(key === 'support' && baseline.supportKey !== current.supportKey))
                return null;
              return (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>{a === b ? `${b}（構成・スキル変更あり）` : `A: ${a} → B: ${b}`}</dd>
                </div>
              );
            })}
            {baseline.effectsKey !== current.effectsKey && (
              <div>
                <dt>適用効果・補正</dt>
                <dd>変更あり。Bの詳細は計算内訳で確認できます。</dd>
              </div>
            )}
          </dl>
        </>
      ) : (
        <p>同じ敵に対して、礼装や育成を変えた結果を元の編成と比べます。</p>
      )}
    </section>
  );
}
