// Local smoke: start npm start separately; this exercise creates an isolated room.
// VTT_URL and CHROMIUM_BIN are optional. Requires Playwright + Chromium.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const origin = process.env.VTT_URL || 'http://127.0.0.1:3000';
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(new URL(origin).hostname), 'Use apenas um servidor local de teste.');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_BIN, headless: true, args: ['--no-sandbox'] });
  const pageProblems = [];
  try {
    async function newPage(opts = {}) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', ...opts });
      await context.addInitScript(() => {
        const animate = Element.prototype.animate;
        window.qaTurnAnimations = 0;
        Element.prototype.animate = function (...args) {
          if (this.id === 'combat-bar') window.qaTurnAnimations++;
          return animate.apply(this, args);
        };
      });
      const page = await context.newPage();
      page.setDefaultTimeout(6500);
      page.on('pageerror', err => pageProblems.push(err.stack));
      return page;
    }
    const master = await newPage();
    const mobile = await newPage({ viewport: { width: 320, height: 700 }, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
    await master.goto(origin);
    await master.locator('[data-toggle=create]').click();
    await master.locator('#form-create [name=player]').fill('Mestre da revisão');
    await master.locator('#form-create [name=room]').fill('QA Polimento');
    await master.locator('#form-create [type=submit]').click();
    await master.locator('#created-enter').click();
    await master.locator('#empty-token').waitFor();
    await mobile.goto(master.url());
    await mobile.locator('#form-gate [name=player]').fill('Jogadora no celular');
    await mobile.locator('#form-gate [type=submit]').click();
    await mobile.locator('#stage').waitFor();
    assert.equal(await master.locator('#nav-initiative').getAttribute('aria-expanded'), 'false');

    const display = 'Guardião das Montanhas Nebulosas do Outro Lado do Reino';
    await master.evaluate(name => App.act('initiative.add', { name, sides: 20, modifier: 99 }), display);
    await mobile.waitForFunction(name => App.state().initiative.entries.some(e => e.name === name), display);
    await mobile.evaluate(() => App.act('initiative.add', { name: 'Arqueira do Norte', sides: 20, modifier: -99 }));
    await master.waitForFunction(() => App.state().initiative.entries.length === 2);
    await master.locator('#nav-initiative').focus();
    await master.keyboard.press('Enter');
    await master.waitForFunction(() => document.activeElement.matches('#drawer-initiative h2'));
    assert.equal(await master.locator('#nav-initiative').getAttribute('aria-controls'), 'drawer-initiative');
    assert.equal(await master.locator('#nav-initiative').getAttribute('aria-expanded'), 'true');
    await master.keyboard.press('Escape');
    await master.waitForFunction(() => document.activeElement.id === 'nav-initiative');
    assert.equal(await master.locator('#nav-initiative').getAttribute('aria-expanded'), 'false');

    // First real transition from no turn (server may already start one on add).
    if (!await master.locator('#combat-bar').isVisible()) await master.evaluate(() => App.act('initiative.next', {}));
    await master.locator('#combat-bar').waitFor();
    await mobile.locator('#combat-bar').waitFor();
    assert.match(await master.locator('.combat-current').innerText(), /Seu turno.*Guardião/);
    assert.match(await mobile.locator('.combat-current').innerText(), /Vez de Guardião/);
    assert.match(await mobile.locator('.combat-next').innerText(), /Depois: Arqueira/);
    const fit = await mobile.locator('#combat-bar').evaluate(el => {
      const bounds = el.getBoundingClientRect();
      const cur = el.querySelector('.combat-current');
      return bounds.left >= 0 && bounds.right <= innerWidth &&
        cur.scrollWidth > cur.clientWidth && el.clientWidth === el.scrollWidth;
    });
    assert.equal(fit, true, 'status de combate cabe numa tela de 320 px e trunca nome longo');

    await master.locator('#combat-bar').focus();
    await master.keyboard.press('Enter');
    await master.waitForFunction(() => document.activeElement.matches('#drawer-initiative h2'));
    assert.equal(await master.locator('#combat-bar').getAttribute('aria-expanded'), 'true');
    await master.keyboard.press('Escape');
    await master.waitForFunction(() => document.activeElement.id === 'combat-bar');

    const baseline = await master.evaluate(() => window.qaTurnAnimations);
    await master.evaluate(() => App.act('initiative.next', {}));
    await mobile.locator('.combat-current').getByText('Seu turno · Arqueira do Norte').waitFor();
    await master.waitForFunction(n => window.qaTurnAnimations === n + 1, baseline);
    assert.equal(await mobile.evaluate(() => window.qaTurnAnimations), 0, 'preferência de movimento reduzido');
    assert.match(await mobile.locator('#turn-announcement').textContent(), /Seu turno: Arqueira do Norte/);
    await master.locator('#combat-bar').evaluate(el => { el.firstElementChild.dataset.qaIdentity = 'retained'; });
    await mobile.evaluate(() => App.act('chat', { text: 'Atualização sem troca de turno.' }));
    await master.waitForFunction(() => App.state().chat.some(msg => JSON.stringify(msg).includes('Atualização sem troca')));
    await master.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.equal(await master.evaluate(() => window.qaTurnAnimations), baseline + 1, 'evento SSE não repete transição');
    assert.equal(await master.locator('#combat-bar > :first-child').getAttribute('data-qa-identity'), 'retained', 'barra não recria nós sem mudança de conteúdo');
    await master.reload();
    await master.locator('#combat-bar').waitFor();
    assert.equal(await master.evaluate(() => window.qaTurnAnimations), 0, 'sem reanimar na abertura de combate em curso');
    assert.equal(await master.locator('#turn-announcement').textContent(), '', 'sem anúncio histórico');
    assert.deepEqual(pageProblems, []);
    console.log('PASS: iniciativa ao vivo (2 clientes), celular 320px, troca única, foco via teclado e movimento reduzido.');
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
