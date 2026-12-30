// From frontend, run npx playwright install chromium webkit once, then npm run test:mobile.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium, webkit } from 'playwright';

const cash = id => ({ id, type: 'MONEY', value: 5 });
const property = (id, color) => ({ id, type: 'PROPERTY', name: 'Boardwalk', color, value: 4, rentValues: [3, 8] });
const hand = [
  { id: 'sly', type: 'ACTION', actionType: 'SLY_DEAL', value: 3 },
  property('boardwalk', 'BLUE'), ...Array.from({ length: 5 }, (_, i) => cash('m' + i)),
];
const sets = ['BLUE', 'BLUE', 'BROWN'].map((color, i) => ({
  color, id: 'set' + i, properties: [property('p' + i, color), property('q' + i, color)],
  rentValue: 2, isComplete: true, maxSize: 2,
}));
const player = (id, name, propertySets) => ({
  id, name, position: id === 'a' ? 0 : 1, userId: id, gamesPlayed: 18, gamesWon: id === 'a' ? 10 : 8,
  bankCards: [cash('bank' + id)], bankValue: 5, connected: true, handCount: 7, propertySets,
});
const me = player('a', 'Sam', [{
  id: 'mine', color: 'RED', properties: [property('target', 'RED')], isComplete: false, maxSize: 3, rentValue: 2,
}]);
const alex = player('b', 'Alex', sets);
const game = {
  roomCode: 'ABCDEF', status: 'IN_PROGRESS', edition: 'US', currentPlayerId: 'b',
  turnNumber: 3, actionsLeft: 3, cardsDrawnThisTurn: true, players: [me, alex],
  myHand: hand, myBank: me.bankCards, myProperties: me.propertySets, discardPileTop: cash('discard'),
  pendingActions: [], log: ['Alex drew 2 cards'], finishedActions: [], wins: { a: 2, b: 3 },
};

// Serve the actual production build, with Socket.IO frames confined to this page.
async function openTable(page) {
  const events = [];
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/auth/config') {
      return route.fulfill({ json: { googleClientId: null }, headers: { 'access-control-allow-origin': '*' } });
    }
    if (url.hostname !== 'example.test') return route.abort();
    const path = url.pathname.startsWith('/assets/') ? 'dist' + url.pathname : 'dist/index.html';
    return route.fulfill({ path });
  });
  let connected;
  const connection = new Promise(resolve => { connected = resolve; });
  await page.routeWebSocket(/.*/, ws => {
    ws.onMessage(msg => {
      if (msg.startsWith('40')) {
        ws.send('40{"sid":"test"}');
        connected((...args) => ws.send('42' + JSON.stringify(args)));
      }
      if (msg.startsWith('42')) events.push(JSON.parse(msg.slice(2)));
    });
    ws.send('0{"sid":"test","upgrades":[],"pingInterval":50000,"pingTimeout":10000}');
  });
  await page.goto('http://example.test/');
  const send = await connection;
  send('room-created', { roomCode: game.roomCode, playerId: me.id });
  let remaining = 50;
  const update = async overrides => {
    send('game-state-update', { ...game, ...overrides, drawPileCount: --remaining });
    // A changing deck count lets the test wait for each React render.
    await page.locator('.mt-log-button').filter({ hasText: remaining + ' left' }).waitFor();
  };
  return { send, update, events };
}

async function checkTapTarget(button) {
  await button.waitFor();
  const hit = await button.evaluate(async el => {
    const dialog = el.closest('.ui-dialog');
    if (dialog) await Promise.all(dialog.getAnimations().map(a => a.finished));
    const rect = el.getBoundingClientRect();
    const target = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
    return rect.top >= 0 && rect.bottom <= innerHeight && rect.left >= 0 && rect.right <= innerWidth &&
      el.contains(target);
  });
  assert.ok(hit, 'Clipped or covered button: ' + await button.innerText());
}

for (const engine of [chromium, webkit]) {
  test(engine.name() + ' victory shows the winning sets and portrait once per game', { timeout: 20000 }, async t => {
    const browser = await engine.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 375, height: 720 }, isMobile: true });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const { update } = await openTable(page);
    const wild = { id: 'wild', type: 'PROPERTY_WILDCARD', colors: ['YELLOW', 'RED'], value: 3 };
    const red = { id: 'red', color: 'RED', maxSize: 3, isComplete: true, rentValue: 6, properties: [
      { ...property('kentucky', 'RED'), name: 'Kentucky Avenue' },
      { ...property('indiana', 'RED'), name: 'Indiana Avenue' }, wild,
    ] };
    const winner = { ...me, avatarUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>',
      propertySets: [...sets, ...me.propertySets, red] };
    const won = { winnerId: me.id, status: 'COMPLETED', players: [winner, alex], myProperties: winner.propertySets };
    await update({});
    await update(won);
    const scene = page.getByRole('dialog', { name: 'You win!' });
    await scene.locator('.victory-portrait img').waitFor();
    assert.equal(await scene.locator('.victory-set').count(), 3);
    assert.equal(await scene.locator('.victory-card').count(), 7);
    assert.match(await scene.textContent(), /Kentucky Avenue/);
    assert.match(await scene.textContent(), /✓ Red/i);
    await update({ ...won, playAgainReady: [alex.id] });
    await page.getByRole('button', { name: 'Play again' }).waitFor({ timeout: 8500 });
    assert.equal(await page.locator('.victory-results .card-shell').count(), 7);
    await update({ ...won, playAgainReady: [me.id] });
    assert.equal(await page.locator('dialog.victory').count(), 0);
    await update({});
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await update({ ...won, winnerId: alex.id });
    await page.getByText('Alex wins!', { exact: true }).waitFor();
    assert.equal(await page.locator('dialog.victory').count(), 0);
    assert.deepEqual(errors, []);
  });

  test(engine.name() + ' spoken taunts use the sender’s seat, never overlap and stop on mute', { timeout: 15000 }, async t => {
    const browser = await engine.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 375, height: 720 }, hasTouch: true, isMobile: true });
    // Observe actual playback of the decoded voice file, excluding short effects and unlock clicks.
    await page.addInitScript(() => {
      window.voices = [];
      const { start, stop } = AudioBufferSourceNode.prototype;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.duration > 10) window.voices.push(args.slice(1));
        return start.apply(this, args);
      };
      AudioBufferSourceNode.prototype.stop = function (...args) {
        if (this.buffer?.duration > 10) window.voices.push('stop');
        return stop.apply(this, args);
      };
    });
    const { send, update } = await openTable(page);
    await update({});
    const feed = page.getByRole('log', { name: 'Table talk' });
    const mute = () => page.getByRole('button', { name: 'Sound on', exact: true }).tap();
    const unmute = () => page.getByRole('button', { name: 'Sound off', exact: true }).tap();
    await mute();
    send('taunt', { playerId: 'b', id: 'business-day' });
    await feed.getByText('Alex Need another business day?').waitFor();
    assert.deepEqual(await page.evaluate(() => window.voices), []);
    await unmute();
    send('taunt', { playerId: 'b', id: 'awake' });
    send('taunt', { playerId: 'a', id: 'all-that-time' });
    await feed.getByText('Alex You still there?').waitFor();
    await feed.getByText('You All that time for THAT?').waitFor();
    await page.waitForFunction(() => window.voices.length > 0);
    await mute();
    assert.deepEqual(await page.evaluate(() => window.voices), [[3.95, 0.71], 'stop']);
    await unmute();
    send('taunt', { playerId: 'a', id: 'hurry' });
    await page.waitForFunction(() => window.voices.length === 3);
    assert.deepEqual(await page.evaluate(() => window.voices[2]), [0.0, 0.86]);
  });

  test(engine.name() + ' table taunts', { timeout: 20000 }, async t => {
    const browser = await engine.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true });
    page.setDefaultTimeout(5000);
    const { send, update, events } = await openTable(page);
    const button = name => page.getByRole('button', { name, exact: true });
    await update({});
    for (const [width, height] of [[320, 568], [568, 320], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await checkTapTarget(button('Taunts'));
      await checkTapTarget(page.getByText('Rules', { exact: true }));
      await button('Taunts').tap();
      await checkTapTarget(button('Hurry up already!'));
      if (height >= 568) {
        await checkTapTarget(button('You still there?'));
        await checkTapTarget(button('Need another business day?'));
        await checkTapTarget(button('All that time for THAT?'));
        await checkTapTarget(button('Rent’s due, sunshine.'));
      }
      await checkTapTarget(button('Nice play!'));
      await page.keyboard.press('Escape');
      await page.locator('.rt-taunts').waitFor({ state: 'hidden' });
    }
    await button('Taunts').tap();
    await button('Hurry up already!').tap();
    await page.locator('.rt-taunts').waitFor({ state: 'hidden' });
    send('taunt', { playerId: 'a', id: 'hurry' });
    send('taunt', { playerId: 'b', id: 'play' });
    const feed = page.getByRole('log', { name: 'Table talk' });
    await feed.getByText('Alex Nice play!').waitFor();
    assert.match(await feed.innerText(), /You.*Hurry up already!/);
    assert.deepEqual(events.filter(([name]) => name === 'send-taunt'), [['send-taunt', 'hurry']]);
    await button('Taunts').tap();
    assert.ok(await button('Nice play!').isDisabled());
    await page.setViewportSize({ width: 320, height: 568 });
    await update({ winnerId: alex.id, status: 'COMPLETED' });
    await button('Skip animation').tap();
    await page.locator('.rt-taunts').waitFor({ state: 'hidden' });
    await feed.locator('div').first().waitFor({ state: 'hidden' });
    await page.locator('.ui-dialog').getByText('Taunts').tap();
    await button('Good game, everyone!').tap();
    await page.locator('.rt-taunts').waitFor({ state: 'hidden' });
    assert.deepEqual(events.filter(([name]) => name === 'send-taunt').at(-1), ['send-taunt', 'gg']);
  });

  test(engine.name() + ' mobile turn and response controls', { timeout: 30000 }, async t => {
    const browser = await engine.launch();
    t.after(() => browser.close());
    const page = await browser.newPage({ viewport: { width: 320, height: 568 }, isMobile: true, hasTouch: true });
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const { send, update, events } = await openTable(page);
    const button = name => page.getByRole('button', { name, exact: true });
    const first = page.locator('.mt-hand button').first();
    const sheet = page.locator('.mt-sheet');

    await update({});
    assert.match(await page.locator('.mt-person').first().innerText(), /2\/3 sets/);
    await first.tap();
    await update({ players: [me, { ...alex, connected: false }] });
    await page.locator('.rt-alert').waitFor();
    await checkTapTarget(button('Close'));
    await button('Close').tap();
    await sheet.waitFor({ state: 'hidden' });
    assert.ok(!events.some(([name]) => name === 'skip-player'));

    await update({});
    await first.tap();
    const longName = { ...alex, name: 'W'.repeat(20) };
    await update({ players: [me, longName], pendingActions: [{
      type: 'sly-deal', actionId: 'act', cardName: 'Sly Deal', fromPlayerId: alex.id,
      targetPlayerId: me.id, targetCardId: 'target', awaitingPlayerId: me.id, justSayNoCount: 0,
    }] });
    const response = page.getByRole('dialog').filter({ hasText: longName.name });
    await response.waitFor();
    assert.ok(await response.evaluate(el => el.scrollWidth <= el.clientWidth), 'Clipped response');
    await button('See the table').tap();
    await checkTapTarget(button('Back to answer'));
    await sheet.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 568, height: 320 });
    await first.tap();
    await checkTapTarget(button('Close'));
    await button('Close').tap();
    await button('Back to answer').tap();
    await button('Allow it').tap();

    await page.setViewportSize({ width: 320, height: 454 });
    await update({});
    await first.tap();
    await update({ myHand: hand.slice(1) });
    await sheet.waitFor({ state: 'hidden' });
    await first.tap();
    await update({ winnerId: alex.id, status: 'COMPLETED' });
    await button('Skip animation').tap();
    await button('Play again').tap();
    send('game-started');
    const myTurn = { turnNumber: 1, currentPlayerId: me.id };
    await update({ ...myTurn, cardsDrawnThisTurn: false });
    await sheet.waitFor({ state: 'hidden' });
    await button('Draw 2 cards').tap();
    const myHand = [...hand, cash('draw1'), cash('draw2')];
    await update({ ...myTurn, myHand });
    await first.tap();
    const controls = await page.locator('.rt-controls button').all();
    assert.equal(controls.length, 3);
    for (const control of controls) await checkTapTarget(control);
    await button('End turn · discard 2').tap();
    await first.tap();
    await checkTapTarget(button('Discard'));
    assert.ok(!events.some(([name]) => name === 'discard-card'));
    await button('Discard').tap();
    await update({ ...myTurn, myHand: myHand.slice(1) });
    await first.tap();
    await update({ turnNumber: 2 });
    await update({ ...myTurn, turnNumber: 3 });
    assert.equal(await page.locator('.mt-hand [aria-pressed=true]').count(), 0);
    assert.deepEqual(events.filter(([name]) => name === 'discard-card'), [['discard-card', { cardId: 'sly' }]]);
    assert.ok(events.some(([name]) => name === 'draw-cards'));
    assert.ok(!events.some(([name]) => name === 'end-turn'));

    // A second tap near the right edge of Bank must not land on End turn.
    const end = button('End turn');
    await first.tap();
    const bank = await page.locator('.rt-controls button').filter({ hasText: /^Bank/ }).boundingBox();
    const point = [bank.x + bank.width * 0.75, bank.y + bank.height / 2];
    const before = await end.boundingBox();
    await page.touchscreen.tap(...point);
    await button('Play card').waitFor();
    await page.touchscreen.tap(...point);
    assert.equal((await end.boundingBox()).x, before.x);
    await update({ ...myTurn, turnNumber: 3, myHand: hand.slice(1), actionsLeft: 2 });
    assert.deepEqual(events.filter(([name]) => name === 'play-card'), [
      ['play-card', { cardId: 'sly', playAsMoney: true }],
    ]);
    assert.ok(!events.some(([name]) => name === 'end-turn'));

    // A slow final bank can be acknowledged after another confirmation has opened.
    const birthday = { id: 'birthday', type: 'ACTION', actionType: 'ITS_MY_BIRTHDAY', value: 2 };
    const delayed = [cash('last'), birthday, ...hand.slice(2)];
    await update({ ...myTurn, turnNumber: 3, actionsLeft: 1, myHand: delayed });
    await first.tap();
    await page.locator('.rt-controls button').filter({ hasText: /^Bank/ }).tap();
    await page.locator('.mt-hand button').nth(1).tap();
    await button('Play as action').tap();
    await page.locator('.cf-pri').waitFor();
    await update({ turnNumber: 4, myHand: delayed.slice(1) });
    await page.locator('.cf').waitFor({ state: 'hidden' });

    // The normal discard-to-seven flow must still end the current turn exactly once.
    const nextTurn = { ...myTurn, turnNumber: 5 };
    await update({ ...nextTurn, myHand: [...hand, cash('extra')] });
    await button('End turn · discard 1').tap();
    await first.tap();
    await button('Discard').tap();
    const afterDiscard = { ...nextTurn, myHand: [...hand.slice(1), cash('extra')] };
    await update(afterDiscard);
    await update(afterDiscard);
    await update({ turnNumber: 6 });
    assert.equal(events.filter(([name]) => name === 'end-turn').length, 1);
    assert.deepEqual(errors, []);
  });
}
