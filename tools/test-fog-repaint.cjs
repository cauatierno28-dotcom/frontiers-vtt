// In Chromium real, snapshot e delta fecham a névoa mesmo sem próximo RAF.
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_BIN || undefined,
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage();
    await page.setContent('<main id="table"><div id="stage" style="width:500px;height:500px"><canvas id="fog-canvas"></canvas></div></main>');
    await page.evaluate(() => {
      window.testState = { code: 'QA', fog: { on: true, cells: [[256, 256]] }, map: { grid: { size: 64 } }, vision: false };
      window.App = { state: () => window.testState, isMaster: () => false };
      // Simula a aba sem quadros; o mapa não precisa redesenhar por completo.
      window.requestAnimationFrame = () => 123;
    });
    const src = fs.readFileSync(path.join(__dirname, '../public/js/mesa.js'), 'utf8');
    await page.addScriptTag({ content: src.replace('  window.Mesa =', '  window.FogDebug = { render: render }; window.Mesa =') });
    const data = await page.evaluate(() => {
      const alpha = () => document.querySelector('canvas').getContext('2d').getImageData(154, 154, 1, 1).data[3];
      FogDebug.render(testState, 'fog');
      const cut = alpha();
      testState = { ...testState, fog: { on: true, cells: [] } };
      FogDebug.render(testState, 'sse');
      const snapshot = alpha();
      FogDebug.render(testState, 'fog');
      return { cut, snapshot, delta: alpha() };
    });
    assert.deepEqual(data, { cut: 0, snapshot: 255, delta: 255 });
    console.log('PASS névoa recomposta sem RAF por snapshot e SSE incremental');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
