import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const downloadsDir = path.resolve('test-results/downloads');
const impedanceCsvPath = path.join(downloadsDir, 'impedance-simulation.csv');

test.describe('阻抗测试模式端到端验收', () => {
    test('首屏选择模式且正式协议缺失时保持 fail-closed', async ({ page }) => {
        await page.addInitScript(() => {
            window.__SERIAL_REQUEST_COUNT__ = 0;
            Object.defineProperty(navigator, 'serial', {
                configurable: true,
                value: {
                    requestPort: async () => {
                        window.__SERIAL_REQUEST_COUNT__ += 1;
                        throw new Error('测试不应触发串口选择');
                    }
                }
            });
        });

        await page.goto('/');
        await expect(page.getByTestId('mode-selection')).toBeVisible();
        await expect(page.getByTestId('select-thermal-mode')).toBeVisible();
        await expect(page.getByTestId('select-impedance-mode')).toBeVisible();

        await page.getByTestId('select-impedance-mode').click();
        await expect(page.getByTestId('impedance-protocol-notice')).toBeVisible();
        await expect(page.getByTestId('impedance-simulation-banner')).toBeHidden();
        await expect(page.getByTestId('impedance-start')).toBeDisabled();

        await page.getByTestId('impedance-connect').click();
        await expect(page.locator('#impedanceStateStatus')).toHaveText('未连接');
        await expect(page.locator('#impedanceAlarmStatus')).toHaveText('协议待接入');
        await expect.poll(() => page.evaluate(() => window.__SERIAL_REQUEST_COUNT__)).toBe(0);
    });

    test('模拟扫频保留无效点、绘制有效点并导出带标记的 CSV', async ({ page }) => {
        fs.mkdirSync(downloadsDir, { recursive: true });
        await page.goto('/?mode=impedance&impedanceDebug=1');

        await expect(page.getByTestId('impedance-simulation-banner')).toBeVisible();
        await page.getByTestId('impedance-connect').click();
        await expect(page.locator('#impedanceStateStatus')).toHaveText('就绪');
        await expect(page.getByTestId('impedance-start')).toBeDisabled();
        await page.locator('#impedanceOperator').fill('自动化测试员');
        await page.locator('#impedanceReportCode').fill('Z-E2E-001');
        await expect(page.getByTestId('impedance-start')).toBeEnabled();
        await page.getByText('查看完整冻结点列').click();
        await expect(page.getByTestId('impedance-sweep-point-list')).toContainText('50.0 kHz');
        await expect(page.getByTestId('impedance-sweep-point-list')).toContainText('500.0 kHz');

        await page.getByText('高级设置 / 联调').click();
        await page.getByRole('checkbox', { name: '模拟第 4 点采样无效' }).check();
        await page.getByTestId('impedance-start').click();

        await expect(page.locator('#impedanceStateStatus')).toHaveText('已完成');
        await expect(page.locator('#impedanceProgressStatus')).toHaveText('10 / 10');
        const rows = page.getByTestId('impedance-results-body').locator('tr');
        await expect(rows).toHaveCount(10);
        await expect(rows.nth(3)).toContainText('无效');
        await expect(rows.nth(3).locator('td').nth(5)).toHaveText('--');
        await expect(rows.nth(3).locator('td').nth(7)).toContainText('SIM_SAMPLE_INVALID');
        await expect(rows.nth(3).locator('td').nth(7)).toContainText('模拟采样异常');
        await expect(page.locator('#impedanceChart circle.impedance-chart-point')).toHaveCount(9);
        await expect(page.locator('#impedanceChart polyline.impedance-chart-line')).toHaveCount(2);
        const actualFrequencyPoint = await page.evaluate(() => window.__NE_IMPEDANCE_DEBUG__
            .getResults()
            .find((point) => point.valid && point.actualFrequencyHz !== point.configuredFrequencyHz));
        expect(actualFrequencyPoint).toBeTruthy();
        await expect(page.locator(
            `#impedanceChart circle[data-frequency-hz="${actualFrequencyPoint.actualFrequencyHz}"]`
        )).toHaveCount(1);
        await page.getByTestId('impedance-method-single').click();

        const [download] = await Promise.all([
            page.waitForEvent('download'),
            page.getByTestId('impedance-export').click()
        ]);
        expect(download.suggestedFilename()).toContain('-SIM-');
        await download.saveAs(impedanceCsvPath);
        const csv = fs.readFileSync(impedanceCsvPath, 'utf8');
        expect(csv).toContain('模拟联调（非硬件测量）');
        expect(csv).toContain('会话,测试方式,自动扫频');
        expect(csv).toContain('设备,设备名称,IMP-SIM-01');
        expect(csv).toContain('设备,固件版本,sim-1.0');
        expect(csv).toContain('设备,协议版本,mock-v1');
        expect(csv).toContain('SIM_SAMPLE_INVALID');
        expect(csv).toMatch(/4,200000,\d+,[-\d.]+,200,,2048,否,否/);

        await page.locator('#impedanceDisconnectBtn').click();
        await expect(page.locator('#impedanceStateStatus')).toHaveText('未连接');
        await expect(page.locator('#impedanceProgressStatus')).toHaveText('样本 0');
        await expect(page.locator('#impedanceMetricValue')).toHaveText('-- Ω');
        await expect(page.locator('#impedanceMetricValidity')).toContainText('设备离线');
        await expect(rows).toHaveCount(10);
        await expect(page.getByTestId('impedance-export')).toBeEnabled();
    });

    test('单点运行锁定切换、停止后不再采样且窄屏曲线不被长表拉伸', async ({ page }) => {
        await page.goto('/?mode=impedance&impedanceDebug=1');
        await page.getByTestId('impedance-connect').click();
        await page.locator('#impedanceOperator').fill('自动化测试员');
        await page.locator('#impedanceReportCode').fill('Z-E2E-SINGLE');
        await page.getByTestId('impedance-method-single').click();
        await page.getByTestId('impedance-start').click();

        await expect.poll(() => page.evaluate(() => window.__NE_IMPEDANCE_DEBUG__.getResults().length)).toBeGreaterThanOrEqual(3);
        await expect(page.getByTestId('impedance-stop')).toBeEnabled();
        await expect(page.getByTestId('impedance-method-sweep')).toBeDisabled();
        await expect(page.locator('#impedanceReturnModeBtn')).toBeDisabled();

        await page.getByTestId('impedance-stop').click();
        await expect(page.locator('#impedanceStateStatus')).toHaveText('就绪');
        const stoppedCount = await page.evaluate(() => window.__NE_IMPEDANCE_DEBUG__.getResults().length);
        await page.waitForTimeout(700);
        await expect.poll(() => page.evaluate(() => window.__NE_IMPEDANCE_DEBUG__.getResults().length)).toBe(stoppedCount);
        await expect(page.locator('#impedanceReturnModeBtn')).toBeEnabled();
        await expect(page.locator('#impedanceMetricValidity')).toContainText('当前输出已停止');

        await page.locator('#impedanceReturnModeBtn').click();
        await expect(page.getByTestId('mode-selection')).toBeVisible();
        await expect(page.locator('#impedanceWorkspace')).toBeHidden();

        await page.goto('/?mode=impedance&impedanceDebug=1');
        await page.getByTestId('impedance-connect').click();
        await page.locator('#impedanceOperator').fill('自动化测试员');
        await page.locator('#impedanceReportCode').fill('Z-E2E-LAYOUT');
        await page.getByTestId('impedance-method-single').click();
        await page.getByTestId('impedance-start').click();
        await expect.poll(() => page.evaluate(() => window.__NE_IMPEDANCE_DEBUG__.getResults().length)).toBeGreaterThanOrEqual(1);
        await page.getByTestId('impedance-stop').click();
        await expect(page.locator('#impedanceStateStatus')).toHaveText('就绪');

        await page.setViewportSize({ width: 900, height: 800 });
        await page.evaluate(() => {
            const body = document.querySelector('#impedanceResultsBody');
            const template = body?.querySelector('tr');
            if (!body || !template) throw new Error('缺少阻抗结果行');
            for (let index = 0; index < 60; index += 1) {
                body.appendChild(template.cloneNode(true));
            }
        });
        const chartPanelHeight = await page.locator('.impedance-chart-panel').evaluate((element) => element.getBoundingClientRect().height);
        expect(chartPanelHeight).toBeLessThan(600);
        await expect(page.getByTestId('impedance-stop')).toBeVisible();
        await expect(page.locator('#impedanceReturnModeBtn')).toBeVisible();
    });
});
