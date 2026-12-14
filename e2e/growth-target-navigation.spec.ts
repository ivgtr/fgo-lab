import { expect, test } from './observedTest';
import { openTestHome } from './setup';

test('[E2E-073] opens the growth goal from its material usage @desktop @mobile @journey', async ({
  page,
}, testInfo) => {
  await page.setViewportSize(
    testInfo.project.name.includes('mobile')
      ? { width: 390, height: 844 }
      : { width: 1440, height: 900 },
  );
  await openTestHome(page);
  await page.getByRole('button', { name: /^(所持・育成|所持)$/ }).click();
  await page.getByRole('searchbox', { name: '名前で検索' }).fill('アルトリア・キャスター');
  await page
    .getByRole('list', { name: 'サーヴァント一覧' })
    .getByRole('listitem')
    .filter({ hasText: /caster・/ })
    .first()
    .click();
  const targetTab = page.getByRole('tab', { name: '育成目標' });
  const editor = page.locator('.detail-editor');
  const skill = editor.getByRole('spinbutton', { name: /希望のカリスマ/ });
  await targetTab.click();
  await skill.fill('6');

  const growth = page.getByRole('button', { name: /^(育成|育成計画)$/ });
  await growth.click();
  const pages = page
    .getByRole('table', { name: '必要素材台帳' })
    .getByRole('row')
    .filter({ hasText: '禁断の頁' });
  await expect(pages.getByRole('cell')).toHaveText('15');
  await pages.getByRole('button').click();
  const usage = page.getByRole('complementary', { name: '素材の使用先' });
  await usage.getByRole('button', { name: 'アルトリア・キャスターの育成目標を開く' }).click();
  await expect(page).toHaveURL(/\/servants$/);
  await expect(targetTab).toHaveAttribute('aria-selected', 'true');
  await expect(editor.locator('.detail-hero')).toContainText('アルトリア・キャスター');
  await expect(skill).toHaveValue('6');

  await skill.fill('5');
  await page.getByRole('tab', { name: '現在値' }).click();
  await expect(skill).toHaveValue('1');
  await growth.click();
  await expect(pages.getByRole('cell')).toHaveText('5');
});
