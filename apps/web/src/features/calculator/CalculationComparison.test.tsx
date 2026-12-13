// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import {
  createDefaultCalculatorPortableRequest,
  executePortableCalculation,
} from '@fgo-lab/calculation-application';
import { masterSnapshotSchema } from '@fgo-lab/master-data';
import fixture from '../../../../../packages/test-fixtures/master/fixture.json';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { CalculationComparison } from './CalculationComparison';
import {
  comparisonDifferenceBlock,
  comparisonSnapshot,
  type ComparisonSnapshot,
} from './comparisonModel';

afterEach(cleanup);

const master = masterSnapshotSchema.parse(fixture);
const request = createDefaultCalculatorPortableRequest(master, undefined);
const execution = executePortableCalculation(request, master);
if (execution.status !== 'executed' || execution.execution.status !== 'executable')
  throw new Error('executable fixture required');

const candidate: ComparisonSnapshot = {
  conditions: {
    attacker: 'アルトリア',
    build: 'Lv.90・フォウ+1000',
    np: '宝具Lv1・OC1',
    craftEssence: '礼装なし',
    support: '支援なし',
    target: 'アーチャー',
  },
  row: { npLevel: 1, minimum: 10_000, average: 11_001.4, maximum: 12_000 },
  precision: 'exact',
  enemyKey: 'archer',
  versionKey: 'version-1',
  policyKey: 'calculator',
  effectsKey: 'default',
  supportKey: 'support',
  attackerId: '2',
  relativeTarget: false,
  request,
  result: { ...execution.execution.result, evidence: [] },
};

describe('CalculationComparison', () => {
  it('keeps A fixed while B changes and clears the comparison on request', () => {
    const { rerender } = render(<CalculationComparison current={candidate} />);
    fireEvent.click(screen.getByRole('button', { name: '今の結果をAに固定' }));
    rerender(
      <CalculationComparison
        current={{
          ...candidate,
          conditions: { ...candidate.conditions, craftEssence: '黒の聖杯' },
          row: { npLevel: 1, minimum: 15_000, average: 16_001.6, maximum: 17_000 },
        }}
      />,
    );
    const table = screen.getByRole('table', { name: '宝具ダメージ比較' });
    expect(within(table).getByRole('row', { name: '最低 10,000 15,000 +5,000' })).toBeTruthy();
    expect(within(table).getByRole('row', { name: '平均 11,001 16,002 +5,001' })).toBeTruthy();
    expect(screen.getByText('A: 礼装なし → B: 黒の聖杯')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '固定を解除' }));
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('shows each value but no difference for a different enemy or tentative result', () => {
    const { rerender } = render(<CalculationComparison current={candidate} />);
    fireEvent.click(screen.getByRole('button', { name: '今の結果をAに固定' }));
    rerender(<CalculationComparison current={{ ...candidate, enemyKey: 'lancer' }} />);
    expect(screen.getByRole('status').textContent).toContain('敵条件が異なる');
    expect(screen.queryByRole('columnheader', { name: 'B − A' })).toBeNull();
    expect(screen.getByRole('row', { name: '最低 10,000 10,000' })).toBeTruthy();

    rerender(<CalculationComparison current={{ ...candidate, precision: 'approximate' }} />);
    expect(screen.getByRole('columnheader', { name: 'B 現在 暫定値' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: '暫定値の理由' })).toBeNull();
    expect(screen.queryByRole('columnheader', { name: 'B − A' })).toBeNull();
  });

  it('keeps the provisional evidence with its A/B result without listing validated items', () => {
    const evidence = (key: string, status: 'validated' | 'provisional') => ({
      key,
      subject: key,
      status,
      sources: [],
      goldenCaseIds: [],
      differentialCaseIds: [],
      reviewedAt: '2026-08-25',
      engineVersion: 'test',
    });
    const withEvidence = (key: string) => ({
      ...candidate,
      precision: 'approximate' as const,
      result: {
        ...candidate.result,
        evidence: [evidence(key, 'provisional'), evidence('kernel:np-damage-v1', 'validated')],
      },
    });
    const { rerender } = render(
      <CalculationComparison current={withEvidence('effect-operation:attackBuff')} />,
    );
    fireEvent.click(screen.getByRole('button', { name: '今の結果をAに固定' }));
    rerender(<CalculationComparison current={withEvidence('effect-operation:npDamageBuff')} />);

    const reasons = screen.getByRole('list', { name: '暫定値の理由' });
    expect(reasons.textContent).toContain('Aの検証途上の要素: 攻撃力アップの計算');
    expect(reasons.textContent).toContain('Bの検証途上の要素: 宝具威力アップの計算');
    expect(reasons.textContent).not.toContain('kernel:np-damage-v1');
    expect(screen.queryByRole('columnheader', { name: 'B − A' })).toBeNull();
  });

  it('rejects unavailable, old, or differently assumed values and relative enemies across attackers', () => {
    expect(comparisonDifferenceBlock(candidate, { ...candidate, row: undefined })).toContain(
      '計算できない',
    );
    expect(comparisonDifferenceBlock(candidate, { ...candidate, versionKey: 'old' })).toContain(
      '版が異なる',
    );
    expect(comparisonDifferenceBlock(candidate, { ...candidate, policyKey: 'ranking' })).toContain(
      '前提が異なる',
    );
    expect(
      comparisonDifferenceBlock(candidate, { ...candidate, attackerId: '3', relativeTarget: true }),
    ).toContain('同じ敵のクラスと属性');
    expect(comparisonDifferenceBlock(candidate, { ...candidate, attackerId: '3' })).toBeNull();
  });

  it('treats explicitly specified target rarity and battle points as enemy conditions', () => {
    const master = masterSnapshotSchema.parse(fixture);
    const request = createDefaultCalculatorPortableRequest(master, undefined);
    if (request.scenario.mode !== 'resolved' || request.executionIntent.kind !== 'calculator')
      throw new Error('resolved fixture required');
    const execution = executePortableCalculation(request, master);
    if (execution.status !== 'executed' || execution.execution.status !== 'executable')
      throw new Error('executable fixture required');
    const input = execution.execution.input;
    const params = {
      input,
      scenarioInput: execution.execution.scenarioInput,
      result: execution.execution.result,
      conditions: candidate.conditions,
    };
    const baseline = comparisonSnapshot({ ...params, request });
    for (const quantity of ['targetRarity', 'battlePointPhase'] as const) {
      const other = comparisonSnapshot({
        ...params,
        request: {
          ...request,
          executionIntent: request.executionIntent,
          scenario: {
            ...request.scenario,
            worldFactAssertions: [
              { decisionKey: 'fixture', fact: { kind: 'quantity', quantity, value: 2 } },
            ],
          },
        },
      });
      expect(baseline.enemyKey).not.toBe(other.enemyKey);
    }
  });
});
