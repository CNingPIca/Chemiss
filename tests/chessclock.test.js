'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./harness.js');

const { internals } = loadGame();
const { ChessClock } = internals;

function stubGame(currentTurn = 'white') {
  return { currentTurn, updateClockDisplay() {}, updateUI() {} };
}

/** Run `fn` with Date.now pinned to a controllable clock. */
function withFakeNow(fn) {
  const realNow = Date.now;
  let t = 1_000_000;
  Date.now = () => t;
  try {
    fn((delta) => { t += delta; });
  } finally {
    Date.now = realNow;
  }
}

test('constructor initialises both clocks from minutes/increment', () => {
  const clock = new ChessClock(stubGame(), 5, 3, () => {});
  assert.equal(clock.initialMs, 5 * 60 * 1000);
  assert.equal(clock.incrementMs, 3 * 1000);
  assert.equal(clock.whiteMs, 5 * 60 * 1000);
  assert.equal(clock.blackMs, 5 * 60 * 1000);
  assert.equal(clock.active, false);
  assert.equal(clock.running, false);
});

test('reset recomputes the clocks and clears state', () => {
  const clock = new ChessClock(stubGame(), 5, 3, () => {});
  clock.active = true;
  clock.running = true;
  clock.whiteMs = 123;
  clock.reset(10, 5);
  assert.equal(clock.initialMs, 10 * 60 * 1000);
  assert.equal(clock.incrementMs, 5 * 1000);
  assert.equal(clock.whiteMs, 10 * 60 * 1000);
  assert.equal(clock.blackMs, 10 * 60 * 1000);
  assert.equal(clock.active, false);
  assert.equal(clock.running, false);
});

test('pause deducts elapsed time from the side on move', () => {
  withFakeNow((advance) => {
    const clock = new ChessClock(stubGame('white'), 5, 0, () => {});
    clock.active = true;
    clock.running = true;
    clock.lastTick = Date.now();
    advance(2000); // 2 seconds pass
    clock.pause();
    assert.equal(clock.running, false);
    assert.equal(clock.whiteMs, 5 * 60 * 1000 - 2000);
    assert.equal(clock.blackMs, 5 * 60 * 1000, 'idle side untouched');
  });
});

test('pause is a no-op when the clock is not running', () => {
  const clock = new ChessClock(stubGame(), 5, 0, () => {});
  clock.whiteMs = 42;
  clock.pause();
  assert.equal(clock.whiteMs, 42);
});

test('switch grants the increment and resets the tick baseline', () => {
  withFakeNow((advance) => {
    const game = stubGame('white');
    const clock = new ChessClock(game, 5, 3, () => {});
    clock.active = true;
    clock.running = true;
    advance(500);
    const before = clock.blackMs;
    clock.switch();
    assert.equal(clock.blackMs, before + 3000, 'increment applied');
    assert.equal(clock.lastTick, Date.now());
  });
});

test('switch does nothing while paused/inactive', () => {
  const clock = new ChessClock(stubGame('white'), 5, 3, () => {});
  const before = clock.blackMs;
  clock.switch(); // active=false
  assert.equal(clock.blackMs, before);
});

test('_checkTimeout fires onTimeout for the opponent when a clock hits zero', () => {
  let timedOutWinner = null;
  const clock = new ChessClock(stubGame('white'), 5, 0, (winner) => { timedOutWinner = winner; });
  clock.active = true;
  clock.running = true;
  clock.whiteMs = 0;
  clock._checkTimeout();
  assert.equal(timedOutWinner, 'black', 'white flag fell -> black wins');
});

test('destroy stops the clock and clears the timeout callback', () => {
  const clock = new ChessClock(stubGame(), 5, 0, () => {});
  clock.active = true;
  clock.running = true;
  clock.destroy();
  assert.equal(clock.running, false);
  assert.equal(clock.active, false);
  assert.equal(clock.onTimeout, null);
});
