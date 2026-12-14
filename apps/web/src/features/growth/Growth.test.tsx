// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { masterSnapshotSchema } from '@fgo-lab/master-data';
import { createProfileCollection } from '@fgo-lab/profile-domain';
import { afterEach, expect, it, vi } from 'vitest';
import fixture from '../../../../../packages/test-fixtures/master/fixture.json';
import { Growth } from './Growth';

afterEach(cleanup);

it('shows a visible material’s usage and hides the detail when no material matches', () => {
  const master = masterSnapshotSchema.parse(fixture);
  const profile = createProfileCollection(
    'test',
    { now: () => new Date('2026-09-25T00:00:00.000Z') },
    { next: () => '00000000-0000-4000-8000-000000000001' },
  ).profiles[0]!;
  const servantId = 'fixture-saber';
  profile.servantTargets[servantId] = {
    servantId,
    level: 1,
    ascension: 0,
    fouAtk: 0,
    skills: { '1': 2 },
    appends: {},
    planned: true,
    updatedAt: profile.updatedAt,
  };
  render(<Growth master={master} profile={profile} onOpenTargets={vi.fn()} />);

  const ledger = within(screen.getByRole('table', { name: '必要素材台帳' }));
  const search = screen.getByRole('textbox', { name: '素材名検索' });
  const category = screen.getByRole('combobox', { name: 'カテゴリ' });
  const detail = () => within(screen.getByRole('complementary', { name: '素材の使用先' }));
  fireEvent.click(ledger.getByRole('button', { name: /検証の証/ }));
  expect(detail().getByRole('heading').textContent).toBe('検証の証');

  fireEvent.change(search, { target: { value: 'QP' } });
  expect(ledger.queryByRole('button', { name: /検証の証/ })).toBeNull();
  expect(detail().getByRole('heading').textContent).toBe('QP');

  fireEvent.change(search, { target: { value: '該当なし' } });
  expect(ledger.getByText('条件に一致する素材はありません。')).toBeTruthy();
  expect(screen.queryByRole('complementary', { name: '素材の使用先' })).toBeNull();

  fireEvent.change(search, { target: { value: '' } });
  expect(detail().getByRole('heading').textContent).toBe('検証の証');
  fireEvent.change(category, { target: { value: 'currency' } });
  expect(detail().getByRole('heading').textContent).toBe('QP');
});
