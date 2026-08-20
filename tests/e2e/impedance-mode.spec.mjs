import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const downloadsDir = path.resolve('test-results/downloads');
const impedanceCsvPath = path.join(downloadsDir, 'impedance-simulation.csv');

test.describe('阻抗测试模式端到端验收', () => {
    test('正式协议缺失时保持 fail-closed，但允许预生成测试点位', async ({ page }) => {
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
        await page.getByTestId('select-impedance-mode').click();

        await expect(page.getByTestId('impedance-protocol-notice')).toBeVisible();
        await expect(page.getByTestId('impedance-simulation-banner')).toBeHidden();
        await expect(page.locator('#impedanceGain')).toBeDisabled();
        await expect(page.locator('#impedanceGain')).toHaveValue('');
        await expect(page.locator('#impedanceGain')).toHaveAttribute('placeholder', '协议待定');
        await expect(page.getByTestId('impedance-start')).toBeDisabled();

        await expect(page.getByTestId('impedance-generate-list')).toBeEnabled();
        await page.getByTestId('impedance-generate-list').click();
        const rows = page.getByTestId('impedance-results-body').locator('tr');
        await expect(rows).toHaveCount(10);
        await expect(rows.first()).toContainText('待测试');
        await expect(rows.first().locator('td')).toHaveCount(6);
        await expect(rows.first().locator('td').nth(1)).toHaveText('—');

        await page.getByTestId('impedance-connect').click();
        await expect(page.locator('#impedanceStateStatus')).toHaveText('未连接');
        await expect(page.locator('#impedanceAlarmStatus')).toHaveText('协议待接入');
        await expect.poll(() => page.evaluate(() => window.__SERIAL_REQUEST_COUNT__)).toBe(0);
    });

    test('自动扫频必须显式生成列表，逐点完成并保留无效点诊断与 CSV', async ({ page }) => {
        fs.mkdirSync(downloadsDir, { recursive: true });
        await page.goto('/?mode=impedance&impedanceDebug=1');

        await expect(page.getByTestId('impedance-simulation-banner')).toBeVisible();
        await expect(page.locator('#impedanceGain')).toHaveValue('2048');
        await page.getByTestId('impedance-connect').click();
        await expect(page.locator('#impedanceStateStatus')).toHaveText('就绪');
        await expect(page.locator('#impedanceDeviceName')).toHaveText('IMP-SIM-01');
        await expect(page.locator('#impedanceFirmwareVersion')).toHaveText('sim-1.0');
        await expect(page.getByTestId('impedance-start')).toBeDisabled();

        await page.locator('#impedanceOperator').fill('自动化测试员');
        await page.locator('#impedanceReportCode').fill('Z-E2E-001');
        await expect(page.getByTestId('impedance-start')).toBeDisabled();

        await page.getByTestId('impedance-generate-list').click();
        let rows = page.getByTestId('impedance-results-body').locator('tr');
        await expect(rows).toHaveCount(10);
        await expect(rows.locator('.point-status.pending')).toHaveCount(10);
        await expect(page.getByTestId('impedance-start')).toBeEnabled();

        await page.locator('#impedanceSweepEnd').fill('0.550');
        await expect(rows).toHaveCount(1);
        await expect(rows.first()).toContainText('生成测试列表');
        await expect(page.getByTestId('impedance-start')).toBeDisabled();
        await page.locator('#impedanceSweepEnd').fill('0.500');
        await page.getByTestId('impedance-generate-list').click();
        rows = page.getByTestId('impedance-results-body').locator('tr');
        await expect(rows).toHaveCount(10);

        await page.getByText('高级设置 / 联调').click();
        await page.getByRole('checkbox', { name: '模拟第 4 点采样无效' }).check();
        await page.getByTestId('impedance-start').click();

        await expect(page.locator('#impedanceStateStatus')).toHaveText('已完成');
        await expect(page.locator('#impedanceProgressStatus')).toContainText('10 / 10 点');
        await expect(rows).toHaveCount(10);
        await expect(rows.locator('.point-status.completed')).toHaveCount(10);
        for (let index = 0; index < 10; index += 1) {
            await expect(rows.nth(index).locator('td')).toHaveCount(6);
        }
        await expect(rows.nth(3).locator('td').nth(4)).toHaveText('--');
        await expect(rows.nth(3).locator('td').nth(5)).toHaveText('已完成');
        await expect(rows.nth(3)).toHaveAttribute('title', /SIM_SAMPLE_INVALID/);
        await expect(rows.nth(3)).toHaveAttribute('title', /模拟采样异常/);
        await expect(page.locator('#impedanceChart circle.impedance-chart-point')).toHaveCount(9);
        await expect(page.locator('#impedanceChart polyline.impedance-chart-line')).toHaveCount(2);
        await expect(page.locator('#impedanceUnexportedIndicator')).toBeVisible();
        await expect(page.locator('#impedanceSessionExportStatus')).toHaveText('未导出');

        const actualFrequencyPoint = await page.evaluate(() => window.__NE_IMPEDANCE_DEBUG__
            .getResults()
            .find((point) => point.valid && point.actualFrequencyHz !== point.configuredFrequencyHz));
        expect(actualFrequencyPoint).toBeTruthy();
        await expect(page.locator(
            `#impedanceChart circle[data-frequency-hz="${actualFrequencyPoint.actualFrequencyHz}"]`
        )).toHaveCount(1);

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
        expect(csv).toContain('SIM_SAMPLE_INVALID');
        expect(csv).toContain('模拟采样异常');
        await expect(page.locator('#impedanceUnexportedIndicator')).toBeHidden();
        await expect(page.locator('#impedanceSessionExportStatus')).toHaveText('已导出');

        await page.getByTestId('impedance-new-test').click();
        await expect(page.locator('#impedanceReportCode')).toHaveValue('');
        await expect(page.locator('#impedanceOperator')).toHaveValue('自动化测试员');
        await expect(rows).toHaveCount(10);
        await expect(rows.locator('.point-status.pending')).toHaveCount(10);
        await expect(page.getByTestId('impedance-start')).toBeDisabled();
    });

    test('单点模式不写自动列表，未导出保护覆盖返回、断开和新建测试', async ({ page }) => {
        await page.goto('/?mode=impedance&impedanceDebug=1');
        await page.getByTestId('impedance-connect').click();
        await page.locator('#impedanceOperator').fill('单点测试员');
        await page.locator('#impedanceReportCode').fill('Z-E2E-SINGLE-1');
        await page.getByTestId('impedance-method-single').click();
        await expect(page.locator('#impedanceTablePanel')).toBeHidden();
        await expect(page.locator('#impedanceDataGrid')).toHaveClass(/single-point-mode/);

        await page.getByTestId('impedance-start').click();
        await expect.poll(() => page.evaluate(() => window.__NE_IMPEDANCE_DEBUG__.getResults().length)).toBeGreaterThanOrEqual(2);
        await page.getByTestId('impedance-stop').click();
        await expect(page.locator('#impedanceStateStatus')).toHaveText('就绪');
        await expect(page.getByTestId('impedance-results-body').locator('tr')).toHaveCount(1);

        await page.locator('#impedanceReturnModeBtn').click();
        let protection = page.getByTestId('impedance-result-protection');
        await expect(protection).toBeVisible();
        await protection.locator('[data-protection-action="cancel"]').click();
        await expect(page.locator('#impedanceWorkspace')).toBeVisible();
        await expect(page.locator('.modal')).toHaveCount(0);

        await page.locator('#impedanceDisconnectBtn').click();
        protection = page.getByTestId('impedance-result-protection');
        await expect(protection).toBeVisible();
        await protection.locator('[data-protection-action="cancel"]').click();
        await expect(page.locator('#impedanceConnectionStatus')).toContainText('已连接');

        await page.getByTestId('impedance-new-test').click();
        protection = page.getByTestId('impedance-result-protection');
        await protection.locator('[data-protection-action="discard"]').click();
        await expect(page.locator('#impedanceReportCode')).toHaveValue('');
        await expect(page.locator('#impedanceOperator')).toHaveValue('单点测试员');
        await expect.poll(() => page.evaluate(() => window.__NE_IMPEDANCE_DEBUG__.getResults().length)).toBe(0);

        await page.locator('#impedanceReportCode').fill('Z-E2E-SINGLE-2');
        await page.getByTestId('impedance-start').click();
        await expect.poll(() => page.evaluate(() => window.__NE_IMPEDANCE_DEBUG__.getResults().length)).toBeGreaterThanOrEqual(1);
        await page.getByTestId('impedance-stop').click();

        const [download] = await Promise.all([
            page.waitForEvent('download'),
            (async () => {
                await page.getByTestId('impedance-new-test').click();
                const dialog = page.getByTestId('impedance-result-protection');
                await dialog.locator('[data-protection-action="export"]').click();
            })()
        ]);
        expect(download.suggestedFilename()).toContain('Z-E2E-SINGLE-2');
        await expect(page.locator('#impedanceReportCode')).toHaveValue('');
        await expect.poll(() => page.evaluate(() => window.__NE_IMPEDANCE_DEBUG__.getResults().length)).toBe(0);

        await page.locator('#impedanceReturnModeBtn').click();
        await expect(page.getByTestId('mode-selection')).toBeVisible();
        await expect(page.locator('#impedanceWorkspace')).toBeHidden();
    });

    test('桌面比例、900 px 堆叠与 390 px 六列表均无横向溢出', async ({ page }) => {
        await page.goto('/?mode=impedance&impedanceDebug=1');
        await page.getByTestId('impedance-generate-list').click();
        const rows = page.getByTestId('impedance-results-body').locator('tr');
        await expect(rows).toHaveCount(10);

        await page.setViewportSize({ width: 1440, height: 900 });
        let sizes = await panelSizes(page);
        expect(sizes.chartWidth / sizes.tableWidth).toBeGreaterThan(1.5);
        expect(sizes.scrollWidth).toBeLessThanOrEqual(1440);

        await page.setViewportSize({ width: 1280, height: 800 });
        sizes = await panelSizes(page);
        expect(sizes.chartWidth / sizes.tableWidth).toBeGreaterThan(1.3);
        expect(sizes.scrollWidth).toBeLessThanOrEqual(1280);
        const controlOverflow = await page.locator('.impedance-control-panel').evaluate((element) => ({
            scrollHeight: element.scrollHeight,
            clientHeight: element.clientHeight
        }));
        expect(controlOverflow.scrollHeight).toBeLessThanOrEqual(controlOverflow.clientHeight + 1);

        await page.setViewportSize({ width: 900, height: 800 });
        sizes = await panelSizes(page);
        expect(sizes.tableTop).toBeGreaterThan(sizes.chartTop);
        expect(sizes.scrollWidth).toBeLessThanOrEqual(900);

        await page.setViewportSize({ width: 390, height: 844 });
        sizes = await panelSizes(page);
        expect(sizes.tableRight).toBeLessThanOrEqual(390);
        expect(sizes.scrollWidth).toBeLessThanOrEqual(390);
        await expect(rows.first().locator('td')).toHaveCount(6);
        await expect(page.getByTestId('impedance-stop')).toBeVisible();
    });
});

async function panelSizes(page) {
    return page.evaluate(() => {
        const chart = document.querySelector('.impedance-chart-panel').getBoundingClientRect();
        const table = document.querySelector('.impedance-table-panel').getBoundingClientRect();
        return {
            chartWidth: chart.width,
            tableWidth: table.width,
            chartTop: chart.top,
            tableTop: table.top,
            tableRight: table.right,
            scrollWidth: document.documentElement.scrollWidth
        };
    });
}
