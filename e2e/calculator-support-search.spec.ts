import { expect, test } from './observedTest';
import { openTestHome } from './setup';

test('[E2E-072] find ally NP support without losing the pinned build @desktop @mobile @journey', async ({
  page,
}, testInfo) => {
  if (testInfo.project.name.includes('mobile'))
    await page.setViewportSize({ width: 390, height: 844 });
  await openTestHome(page);
  await page
    .getByRole('button', { name: /^(ダメージ計算|計算)$/ })
    .first()
    .click();
  const comparison = page.getByRole('region', { name: '編成比較' });
  await comparison.getByRole('button', { name: '今の結果をAに固定' }).click();
  const minimum = comparison.getByRole('row').filter({ hasText: '最低' });
  const pinned = await minimum.getByRole('cell').first().innerText();
  const url = page.url();

  await page.getByRole('button', { name: /支援役を追加/ }).click();
  const picker = page.getByRole('dialog', { name: '支援サーヴァントを追加' });
  await expect(picker.getByRole('tab', { name: '全DB' })).toHaveAttribute('aria-selected', 'true');
  const search = picker.getByRole('searchbox', { name: '名前で検索' });
  const filter = picker.getByRole('button', { name: '味方に即時NPを配るスキル' });
  await search.fill('アルトリア・ペンドラゴン');
  const selfOnly = picker.getByRole('button', { name: /^アルトリア・ペンドラゴン ★5・セイバー/ });
  await expect(selfOnly).toBeVisible();
  await filter.click();
  await expect(selfOnly).toHaveCount(0);
  await search.clear();
  const castoria = picker.getByRole('button', {
    name: /^アルトリア・キャスター .*NP配布: 希望のカリスマ/,
  });
  await expect(castoria).toBeVisible();
  await expect(castoria).toContainText('希望のカリスマ B（味方全体 +30%）');
  await expect(castoria).toContainText('湖の加護 A（味方単体 +20%）');
  await castoria.click();

  await expect(picker).toBeHidden();
  await expect(page).toHaveURL(url);
  await expect(page.getByLabel('現在の支援構成')).toContainText('1騎');
  await expect(minimum.getByRole('cell').first()).toHaveText(pinned);
  await expect(comparison.getByRole('button', { name: '固定を解除' })).toBeVisible();
});
