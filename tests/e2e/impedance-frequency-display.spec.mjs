import { test, expect } from '@playwright/test';

test('实时频率卡与扫频参数统一使用 MHz', async ({ page }) => {
    await page.goto('/?mode=impedance&impedanceDebug=1');
    await page.locator('#impedanceSweepEnd').fill('0.050');
    await page.getByTestId('impedance-generate-list').click();
    await page.getByTestId('impedance-connect').click();
    await page.locator('#impedanceOperator').fill('频率显示测试员');
    await page.locator('#impedanceReportCode').fill('FREQ-DISPLAY');

    await page.getByTestId('impedance-start').click();

    await expect(page.locator('#impedanceStateStatus')).toHaveText('已完成');
    await expect(page.locator('#impedanceMetricFrequency')).toHaveText('0.050 MHz');
    await expect(page.locator('#impedanceMetricConfigured')).toHaveText('设定频率 0.050 MHz');
});
