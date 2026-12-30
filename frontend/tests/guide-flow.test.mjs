import assert from 'node:assert/strict';
import test from 'node:test';
import { chromium, webkit } from 'playwright';

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' rent guide to private game', { timeout: 20000 }, async t => {
    const browser = await engine.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 375, height: 760 }, isMobile: true });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const entries = [];
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/auth/config') {
        entries.push(url.searchParams.get('entry'));
        return route.fulfill({ json: { googleClientId: null }, headers: { 'access-control-allow-origin': '*' } });
      }
      if (url.hostname !== 'example.test') return route.abort();
      if (url.pathname.startsWith('/assets/')) return route.fulfill({ path: 'dist' + url.pathname });
      if (url.pathname === '/rent-calculator') return route.fulfill({ path: 'dist/rent-calculator.html' });
      if (url.pathname === '/') return route.fulfill({ path: 'dist/index.html' });
      return route.abort();
    });
    let started;
    const start = new Promise(resolve => { started = resolve; });
    await page.routeWebSocket(/.*/, ws => {
      const send = (...args) => ws.send('42' + JSON.stringify(args));
      ws.onMessage(message => {
        if (message.startsWith('40')) ws.send('40{"sid":"test"}');
        if (!message.startsWith('42')) return;
        const [event, data] = JSON.parse(message.slice(2));
        if (event === 'create-room') {
          send('room-created', { roomCode: 'ABCDEF', playerId: 'a' });
          send('game-state-update', {
            roomCode: 'ABCDEF', status: 'WAITING', edition: 'US',
            players: [{ id: 'a', name: 'Sam', isHost: true }, { id: 'b', name: 'Kim' }],
          });
        }
        if (event === 'start-game') started(data);
      });
      ws.send('0{"sid":"test","upgrades":[],"pingInterval":50000,"pingTimeout":10000}');
    });

    await page.goto('http://example.test/rent-calculator', { referer: 'https://www.google.com/' });
    const result = page.locator('output strong');
    const buildings = page.getByRole('combobox', { name: 'Buildings' });
    const colour = page.getByRole('combobox', { name: 'Property set' });
    assert.equal(await result.innerText(), '5M per opponent charged');
    await buildings.selectOption('hotel');
    await page.getByLabel('Double The Rent').check();
    assert.equal(await result.innerText(), '24M per opponent charged');
    await page.getByLabel('Cards in this set').selectOption('2');
    assert.equal(await buildings.isDisabled(), true);
    assert.equal(await result.innerText(), '6M per opponent charged');
    for (const [set, amount] of [['RAILROAD', 8], ['UTILITY', 4], ['BLUE', 16]]) {
      await colour.selectOption(set);
      assert.equal(await buildings.isDisabled(), set !== 'BLUE');
      assert.equal(await result.innerText(), amount + 'M per opponent charged');
    }
    await page.getByRole('link', { name: 'Play free with friends' }).click();
    await page.waitForURL('http://example.test/#play');
    await page.getByLabel('Your name').fill('Sam');
    await page.getByRole('button', { name: 'Create a room' }).click();
    await page.getByRole('button', { name: 'Start Game' }).click();
    assert.equal(await start, 'rent-calculator.google');
    assert.deepEqual(entries, ['rent-calculator.google', null]);
    assert.deepEqual(errors, []);
  });
}
