import { test, expect } from '@playwright/test';

test('开始测试会收起联调项并保持设置卡从顶部完整显示', async ({ page }) => {
    await page.goto('/?mode=impedance&impedanceDebug=1');
    await page.getByTestId('impedance-connect').click();
    await page.locator('#impedanceOperator').fill('视觉回归测试员');
    await page.locator('#impedanceReportCode').fill('VISUAL-REGRESSION');
    await page.getByTestId('impedance-generate-list').click();
    await page.getByText('高级设置 / 联调').click();
    await page.getByRole('checkbox', { name: '模拟第 4 点采样无效' }).check();

    await page.getByTestId('impedance-start').click();

    await expect(page.locator('#impedanceAdvancedSettings')).not.toHaveAttribute('open', '');
    await expect.poll(() => page.locator('.impedance-control-panel').evaluate((element) => element.scrollTop)).toBe(0);
    await expect(page.locator('.impedance-control-panel .panel-title')).toBeInViewport();
    await expect(page.locator('#impedanceOperator')).toBeInViewport();
    await page.getByTestId('impedance-stop').click();
});
