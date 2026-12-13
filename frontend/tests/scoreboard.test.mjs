import assert from 'node:assert/strict';
import test from 'node:test';
import { scoreboard } from '../src/utils/scoreboard.ts';

const account = { id: 'a', name: 'Sam', userId: '1', gamesWon: 9 };
const guest = { id: 'b', name: 'Alex' };

test('renaming and playing against a guest keeps lifetime wins separate from a fresh group', () => {
  const renamed = { ...account, name: 'New name', id: 'c' };
  const start = scoreboard([guest, renamed], { b: 0, c: 0 });
  assert.deepEqual(start.accounts.map(p => p.value), ['Guest', 9]);
  assert.deepEqual(start.group.map(p => p.value), [0, 0]);
  const end = scoreboard([guest, { ...renamed, gamesWon: 10 }], { b: 0, c: 1 });
  assert.deepEqual(end.accounts.map(p => p.value), ['Guest', 10]);
  assert.deepEqual(end.group.map(p => p.value), [0, 1]);
});

test('a missing group score does not hide accounts or turn unknown wins into zero', () => {
  const result = scoreboard([account, { ...guest, userId: '2', gamesWon: 0 }]);
  assert.equal(result.group, null);
  assert.deepEqual(result.accounts.map(p => p.value), [9, 0]);
  assert.equal(scoreboard([{ ...account, gamesWon: undefined }]).accounts[0].value, '—');
});

test('guests keep their group scoreboard without an account comparison', () => {
  const seats = [guest, { id: 'c', name: 'Kim' }];
  const result = scoreboard(seats, { b: 2, c: 3 });
  assert.equal(result.accounts, null);
  assert.deepEqual(result.group.map(p => p.value), [2, 3]);
});
