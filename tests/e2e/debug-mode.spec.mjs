import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const fixturePath = path.resolve('tests/fixtures/debug-sample-temperature-sequence-center-hotspot.json');
const screenshotsDir = path.resolve('test-results/screenshots');
const downloadsDir = path.resolve('test-results/downloads');
const debug2dPath = path.join(screenshotsDir, 'debug-2d.png');
const debug3dPath = path.join(screenshotsDir, 'debug-3d.png');
const reportPath = path.join(downloadsDir, 'debug-report.pdf');
const dataPath = path.join(downloadsDir, 'debug-data.csv');

test.describe('调试模式端到端验收', () => {
    test('不连接设备也能显示 2D、3D、结果面板并导出报告', async ({ page }) => {
        const consoleErrors = [];
        const pageErrors = [];

        fs.mkdirSync(screenshotsDir, { recursive: true });
        fs.mkdirSync(downloadsDir, { recursive: true });

        page.on('console', (msg) => {
            if (msg.type() === 'error') {
                consoleErrors.push(`console.error: ${msg.text()}`);
            }
        });

        page.on('pageerror', (error) => {
            pageErrors.push(`pageerror: ${error.message}`);
        });

        await page.goto('/?debug=1');
        await expect(page.locator('body')).toContainText(/调试/);
        await expect(page.locator('#statusDevice')).toContainText(/模拟在线|调试模式/);
        await expect(page.locator('#statusMode')).toContainText('调试');
        await expect.poll(() => page.evaluate(() => Boolean(window.__NE_DEBUG__))).toBe(true);

        await page.getByTestId('debug-import-input').setInputFiles(fixturePath);
        await expect(page.locator('#debugValidationSummary')).toContainText('通过');

        for (let index = 0; index < 6; index++) {
            await page.getByTestId('debug-next-frame').click();
        }

        await expect(page.getByTestId('result-current-max-rise')).not.toContainText('--');
        await expect(page.getByTestId('result-session-max-rise')).not.toContainText('--');
        await expect(page.getByTestId('result-top-rise-list').locator('li')).toHaveCount(5);

        const resultState = await page.evaluate(() => window.__NE_DEBUG__.getResultState());
        expect(resultState.currentMaxRise).toBeGreaterThan(0);
        expect(resultState.sessionMaxRise).toBeGreaterThan(0);
        expect(resultState.sessionMaxRise).toBeGreaterThanOrEqual(resultState.currentMaxRise);
        expect(resultState.topRisePointsCount).toBeGreaterThanOrEqual(5);
        expectValidPointId(resultState.currentMaxRisePointId);
        expectValidPointId(resultState.sessionMaxRisePointId);
        expect(resultState.thresholdConfigured).toBeTruthy();
        expect(resultState.threshold).toBe(6);
        expect(['合格', '不合格']).toContain(resultState.passFailStatus);

        await page.getByTestId('tab-2d').click();
        await expect(page.getByTestId('heatmap-2d-panel')).toBeVisible();
        await expect(page.locator('body')).toContainText('温升（℃）');

        await expect.poll(() =>
            page.evaluate(() => window.__NE_DEBUG__.get2DState())
        ).toMatchObject({
            active: true,
            visible: true,
            hasData: true
        });
        const state2d = await page.evaluate(() => window.__NE_DEBUG__.get2DState());
        expect(state2d.panelWidth).toBeGreaterThan(500);
        expect(state2d.panelHeight).toBeGreaterThan(300);
        expect(state2d.canvasWidth).toBeGreaterThan(500);
        expect(state2d.canvasHeight).toBeGreaterThan(300);

        await page.getByTestId('heatmap-2d-panel').screenshot({ path: debug2dPath });

        const pixelCheck = await page.locator('[data-testid="heatmap-2d-panel"] canvas').evaluate((canvas) => {
            const ctx = canvas.getContext('2d');
            const { width, height } = canvas;
            const data = ctx.getImageData(0, 0, width, height).data;
            let nonDarkPixels = 0;

            for (let i = 0; i < data.length; i += 16) {
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
                const a = data[i + 3];
                if (a > 0 && (r + g + b) > 80) nonDarkPixels++;
            }

            return { nonDarkPixels, width, height };
        });
        expect(pixelCheck.nonDarkPixels).toBeGreaterThan(1000);

        await page.getByTestId('tab-3d').click();
        await expect(page.getByTestId('heatmap-3d-panel')).toBeVisible();

        await expect.poll(() =>
            page.evaluate(() => window.__NE_DEBUG__.get3DState())
        ).toMatchObject({
            active: true,
            visible: true,
            hasMesh: true,
            hasAutoFitted: true,
            hasData: true
        });
        const state3d = await page.evaluate(() => window.__NE_DEBUG__.get3DState());
        expect(state3d.panelWidth).toBeGreaterThan(500);
        expect(state3d.panelHeight).toBeGreaterThan(300);
        expect(state3d.canvasWidth).toBeGreaterThan(500);
        expect(state3d.canvasHeight).toBeGreaterThan(300);
        expect(state3d.radius).toBeGreaterThan(0);
        expect(state3d.radius).toBeLessThan(50);

        const canvas3d = page.locator('[data-testid="heatmap-3d-panel"] canvas');
        await canvas3d.hover();
        await page.mouse.wheel(0, -220);
        await page.waitForTimeout(150);
        const afterWheel = await page.evaluate(() => window.__NE_DEBUG__.get3DState());
        expect(afterWheel.radius).toBeLessThan(state3d.radius);

        const box = await canvas3d.boundingBox();
        expect(box).not.toBeNull();
        if (!box) throw new Error('3D canvas bounding box missing');
        await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
        await page.mouse.down();
        await page.mouse.move(box.x + box.width * 0.82, box.y + box.height * 0.76, { steps: 12 });
        await page.mouse.up();
        await page.waitForTimeout(150);
        const afterRotate = await page.evaluate(() => window.__NE_DEBUG__.get3DState());
        expect(afterRotate.rotationX !== afterWheel.rotationX || afterRotate.rotationY !== afterWheel.rotationY).toBeTruthy();

        await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5);
        await page.mouse.down({ button: 'right' });
        await page.mouse.move(box.x + box.width * 0.68, box.y + box.height * 0.34, { steps: 10 });
        await page.mouse.up({ button: 'right' });
        await page.waitForTimeout(150);
        const afterPan = await page.evaluate(() => window.__NE_DEBUG__.get3DState());
        expect(JSON.stringify(afterPan.target)).not.toBe(JSON.stringify(afterRotate.target));

        await page.getByTestId('view-zoom-in').click();
        await page.waitForTimeout(150);
        const afterZoomIn = await page.evaluate(() => window.__NE_DEBUG__.get3DState());
        expect(afterZoomIn.radius).toBeLessThanOrEqual(afterPan.radius);

        await page.getByTestId('view-zoom-out').click();
        await page.waitForTimeout(150);
        const afterZoomOut = await page.evaluate(() => window.__NE_DEBUG__.get3DState());
        expect(afterZoomOut.radius).toBeGreaterThanOrEqual(afterZoomIn.radius);

        await page.getByTestId('view-fit').click();
        await page.waitForTimeout(150);
        const afterFit = await page.evaluate(() => window.__NE_DEBUG__.get3DState());
        expect(afterFit.hasMesh).toBeTruthy();
        expect(afterFit.radius).toBeGreaterThan(0);
        expect(afterFit.radius).toBeLessThan(50);

        await page.getByTestId('view-reset').click();
        await page.waitForTimeout(150);
        const state3dAfterReset = await page.evaluate(() => window.__NE_DEBUG__.get3DState());
        expect(state3dAfterReset.hasMesh).toBeTruthy();
        expect(state3dAfterReset.canvasWidth).toBeGreaterThan(500);
        expect(state3dAfterReset.radius).toBeGreaterThan(0);
        expect(state3dAfterReset.radius).toBeLessThan(50);

        await page.getByTestId('heatmap-3d-panel').screenshot({ path: debug3dPath });

        const [reportDownload] = await Promise.all([
            page.waitForEvent('download'),
            page.getByTestId('export-report').click()
        ]);
        await reportDownload.saveAs(reportPath);
        expect(fs.existsSync(reportPath)).toBeTruthy();
        expect(fs.statSync(reportPath).size).toBeGreaterThan(50 * 1024);

        const pdfText = readPdfTextIfAvailable(reportPath);
        if (pdfText) {
            for (const text of ['中性电极质量检测报告', '测试人员', '测试电流', '组织厚度', '最高温升', '温升（℃）']) {
                expect(pdfText).toContain(text);
            }
        }

        const [dataDownload] = await Promise.all([
            page.waitForEvent('download'),
            page.getByTestId('export-data').click()
        ]);
        await dataDownload.saveAs(dataPath);
        expect(fs.existsSync(dataPath)).toBeTruthy();
        expect(fs.statSync(dataPath).size).toBeGreaterThan(10 * 1024);
        const csvContent = fs.readFileSync(dataPath, 'utf8');
        expect(/温升|temperatureRise/.test(csvContent)).toBeTruthy();
        expect(csvContent).not.toContain('最高温度');
        expect(csvContent).not.toContain('最大温差');

        const browserConsoleState = await page.evaluate(() => window.__NE_DEBUG__.getConsoleState());
        expect(consoleErrors).toEqual([]);
        expect(pageErrors).toEqual([]);
        expect(browserConsoleState.errors).toEqual([]);
        expect(browserConsoleState.pageErrors).toEqual([]);

        console.log('E2E_ACCEPTANCE_SUMMARY ' + JSON.stringify({
            url: 'http://127.0.0.1:8000/?debug=1',
            fixturePath,
            screenshot2dPath: debug2dPath,
            screenshot3dPath: debug3dPath,
            reportPath,
            dataPath,
            consoleErrors,
            pageErrors,
            state2d,
            state3d: state3dAfterReset,
            resultState,
            pixelCheck,
            browserConsoleState
        }, null, 2));
    });

    test('返回模式选择后暂停调试回放', async ({ page }) => {
        await page.goto('/?debug=1');
        await page.getByTestId('debug-import-input').setInputFiles(fixturePath);
        await page.getByTestId('debug-play').click();
        await expect(page.getByTestId('debug-pause')).toBeEnabled();

        await page.locator('#thermalReturnModeBtn').click();
        await expect(page.getByTestId('mode-selection')).toBeVisible();
        const frameAtExit = await page.locator('#debugCurrentFrame').textContent();

        await page.waitForTimeout(1200);
        await expect(page.locator('#debugCurrentFrame')).toHaveText(frameAtExit);
    });
});

function expectValidPointId(pointId) {
    expect(pointId).toMatch(/^P\d{3}$/);
    const pointIndex = Number(pointId.slice(1));
    expect(pointIndex).toBeGreaterThanOrEqual(1);
    expect(pointIndex).toBeLessThanOrEqual(768);
}

function readPdfTextIfAvailable(pdfPath) {
    try {
        execFileSync('pdftotext', ['-v'], { stdio: 'ignore' });
        return execFileSync('pdftotext', [pdfPath, '-'], {
            encoding: 'utf8',
            maxBuffer: 10 * 1024 * 1024
        });
    } catch (error) {
        test.info().annotations.push({
            type: 'pdf-text-check-skipped',
            description: error.message
        });
        return '';
    }
}
