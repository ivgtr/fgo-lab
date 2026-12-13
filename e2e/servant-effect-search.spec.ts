import { resolve } from 'node:path';
import { expect, test } from './observedTest';
import { openTestHome } from './setup';

test('[E2E-071] find a servant by activated skill or NP effects @desktop @mobile @journey', async ({
  page,
}) => {
  await page.route('https://static.atlasacademy.io/**', (route) =>
    route.fulfill({
      path: resolve(process.cwd(), 'apps/web/public/filter-icons/class/saber.png'),
      contentType: 'image/png',
    }),
  );
  await openTestHome(page);
  await page.getByRole('button', { name: '所持を登録する' }).click();
  await expect(page).toHaveURL(/\/servants$/);
  await page.getByRole('searchbox', { name: '名前で検索' }).fill('アルトリア・キャスター');
  const list = page.getByRole('list', { name: 'サーヴァント一覧' });
  await expect(list.getByRole('listitem')).toHaveCount(2);
  const filterButton = page.getByRole('button', { name: /^絞り込み(?:\s*\d+)?$/ });
  await filterButton.click();
  const filters = page.getByRole('dialog', { name: '詳細な絞り込み' });
  await filters.getByRole('button', { name: '即時NPチャージ' }).click();
  await filters.getByRole('button', { name: '攻撃力アップ', exact: true }).click();
  await filters.getByLabel('効果の出所').selectOption('skill');
  await filters.getByRole('button', { name: '1騎を表示' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list.getByText(/スキル「希望のカリスマ/).first()).toBeVisible();

  await filterButton.click();
  await filters.getByLabel('一致条件').selectOption('any');
  await filters.getByRole('button', { name: '2騎を表示' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);

  await filterButton.click();
  await filters.getByLabel('効果の出所').selectOption('np');
  await filters.getByRole('button', { name: '1騎を表示' }).click();
  await expect(list.getByText(/宝具「きみをいだく希望の星」/)).toBeVisible();

  await page.getByRole('button', { name: '所持のみ', exact: true }).click();
  await expect(list.getByRole('listitem')).toHaveCount(0);
  await page.getByRole('button', { name: '全件' }).click();
  await page.getByRole('button', { name: 'スキル・宝具の効果 2件' }).click();
  await expect(list.getByRole('listitem')).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    await page.evaluate(() => document.documentElement.clientWidth),
  );
});
