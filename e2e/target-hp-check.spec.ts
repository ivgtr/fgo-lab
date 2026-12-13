import { expect, test } from './observedTest';
import { resolve } from 'node:path';
import { openTestHome } from './setup';

test('[E2E-069] compare a single enemy HP with the selected NP damage @desktop @mobile @journey', async ({
  page,
}) => {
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
  const card = page.getByRole('article', { name: '共有対象の計算結果' });
  const npLevel = page.getByRole('combobox', { name: '宝具Lv', exact: true });
  await npLevel.selectOption('1');
  const row = card.getByRole('row').filter({ hasText: 'NP1' });
  const minimum = Number((await row.getByRole('cell').nth(1).innerText()).replaceAll(',', ''));
  const maximum = Number((await row.getByRole('cell').nth(2).innerText()).replaceAll(',', ''));
  expect(minimum).toBeGreaterThan(0);
  await page.getByText('敵HPと比べる', { exact: true }).click();
  const input = page.getByRole('textbox', { name: '敵1体の残りHP' });
  await input.fill(minimum.toLocaleString('ja-JP'));
  await expect(page.getByText(/宝具Lv1：.*最低ダメージで届く/)).toBeVisible();
  await input.fill(String(maximum + 1));
  await expect(page.getByText(/宝具Lv1：.*最大ダメージでも届かない/)).toBeVisible();
  await npLevel.selectOption('2');
  await expect(page.getByText(/宝具Lv2：/)).toBeVisible();
  await expect(input).toHaveValue(String(maximum + 1));
  await expect(card.getByText('敵1体の残りHP')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => document.documentElement.clientWidth),
  );
});
