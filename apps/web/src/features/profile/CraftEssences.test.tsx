// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { CraftEssences } from './CraftEssences';

afterEach(cleanup);

it('filters only the registered rows and keeps each copy independently editable', () => {
  const date = '2026-12-14T00:00:00.000Z';
  const update = vi.fn(async () => {});
  render(
    <CraftEssences
      masters={[]}
      copies={[
        { copyId: 'a', craftEssenceId: 'CE-A', level: 1, limitBreak: 0, updatedAt: date },
        { copyId: 'b', craftEssenceId: 'CE-A', level: 1, limitBreak: 0, updatedAt: date },
        { copyId: 'c', craftEssenceId: 'CE-B', level: 1, limitBreak: 0, updatedAt: date },
      ]}
      onAdd={vi.fn()}
      onRemove={vi.fn()}
      onUpdate={update}
    />,
  );
  const inventory = within(screen.getByRole('list', { name: '登録済み概念礼装' }));
  expect(inventory.getAllByRole('listitem')).toHaveLength(3);
  const search = screen.getByRole('searchbox', { name: '登録済み礼装を名前で検索' });
  fireEvent.change(search, { target: { value: ' ce-a ' } });
  expect(inventory.getAllByRole('listitem')).toHaveLength(2);
  fireEvent.change(inventory.getAllByRole('spinbutton')[1]!, { target: { value: '2' } });
  expect(update).toHaveBeenCalledWith('b', { level: 2 });
  fireEvent.change(search, { target: { value: 'missing' } });
  expect(screen.getByRole('status').textContent).toContain('一致する登録済み礼装はありません');
  fireEvent.change(search, { target: { value: '' } });
  expect(inventory.getAllByRole('listitem')).toHaveLength(3);
});
