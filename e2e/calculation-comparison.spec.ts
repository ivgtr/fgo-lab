import { resolve } from 'node:path';
import { expect, test } from './observedTest';
import { openTestHome } from './setup';

test('[E2E-070] keeps the pinned build while changing the current CE @desktop @mobile @journey', async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes('mobile'))
    await page.setViewportSize({ width: 390, height: 844 });
  await page.route('https://static.atlasacademy.io/**', (route) =>
    route.fulfill({
      path: resolve(process.cwd(), 'apps/web/public/filter-icons/class/saber.png'),
      contentType: 'image/png',
    }),
  );
  await openTestHome(page);
  await page
    .getByRole('button', { name: /^(ダメージ計算|計算)$/ })
    .first()
    .click();
  const comparison = page.getByRole('region', { name: '編成比較' });
  await comparison.getByRole('button', { name: '今の結果をAに固定' }).click();
  const table = comparison.getByRole('table', { name: '宝具ダメージ比較' });
  const minimum = table.getByRole('row').filter({ hasText: '最低' });
  const before = await minimum.getByRole('cell').first().innerText();

  const np = page.getByRole('combobox', { name: '宝具Lv', exact: true });
  await np.selectOption('2');
  await expect(minimum.getByRole('cell').first()).toHaveText(before);
  await expect(minimum.getByRole('cell').nth(2)).toHaveText(/^\+/);
  await np.selectOption('1');
  await expect(minimum.getByRole('cell').nth(1)).toHaveText(before);

  await page.getByRole('button', { name: '礼装なし・選択する' }).click();
  const picker = page.getByRole('dialog', { name: '概念礼装を選択' });
  await picker.getByRole('tab', { name: '全DB' }).click();
  await picker.getByRole('searchbox', { name: '礼装名' }).fill('黒の聖杯');
  await picker.getByRole('button', { name: /^黒の聖杯 / }).click();
  await expect(comparison.getByText(/A: 礼装なし.*→ B: 黒の聖杯/)).toBeVisible();
  await expect(minimum.getByRole('cell').first()).toHaveText(before);
  await expect(minimum.getByRole('cell').nth(1)).not.toHaveText(before);
  await expect(table.getByRole('columnheader', { name: 'B 現在 暫定値' })).toBeVisible();
  await expect(comparison.getByRole('list', { name: '暫定値の理由' })).toContainText(
    'Bの検証途上の要素: 宝具威力アップの計算',
  );
  await expect(table.getByRole('columnheader', { name: 'B − A' })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => document.documentElement.clientWidth),
  );

  await page.getByRole('combobox', { name: '属性相性の状況' }).selectOption('1.1');
  await expect(comparison.getByRole('status')).toContainText('敵条件が異なる');
  await expect(table.getByRole('columnheader', { name: 'B − A' })).toHaveCount(0);
  await comparison.getByRole('button', { name: '固定を解除' }).click();
  await expect(table).toHaveCount(0);
});
