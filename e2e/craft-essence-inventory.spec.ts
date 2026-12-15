import { randomUUID } from 'node:crypto';
import { editCurrentStoredProfiles } from './currentProfileFixture';
import { expect, test } from './observedTest';
import { openTestHome } from './setup';

test('[E2E-076] find and edit a registered craft essence without losing other copies @desktop @mobile @journey', async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes('mobile'))
    await page.setViewportSize({ width: 390, height: 844 });
  await openTestHome(page);
  await editCurrentStoredProfiles(page, ({ profiles }) => {
    const profile = profiles[0]!;
    profile.craftEssences = ['9400480', '9400480', '9400340'].map((craftEssenceId) => ({
      copyId: randomUUID(),
      craftEssenceId,
      level: 20,
      limitBreak: 0,
      updatedAt: profile.updatedAt,
    }));
  });
  await page.goto('/craft-essences');
  const inventory = page.getByRole('list', { name: '登録済み概念礼装' });
  await expect(inventory.getByRole('listitem')).toHaveCount(3);
  const search = page.getByRole('searchbox', { name: '登録済み礼装を名前で検索' });
  await search.fill(' 聖杯 ', { timeout: 3500 });
  await expect(inventory.getByRole('listitem')).toHaveCount(2);
  await expect(inventory.getByText('カレイドスコープ')).toHaveCount(0);
  await inventory.getByRole('spinbutton', { name: '黒の聖杯のレベル' }).first().fill('19');
  await expect(inventory.getByRole('spinbutton', { name: '黒の聖杯のレベル' }).first()).toHaveValue(
    '19',
  );
  await search.fill('存在しない語句');
  await expect(page.getByText('名前に一致する登録済み礼装はありません。')).toBeVisible();
  await search.clear();
  await expect(inventory.getByRole('listitem')).toHaveCount(3);
  await expect(inventory.getByRole('spinbutton', { name: 'カレイドスコープのレベル' })).toHaveValue(
    '20',
  );
});
