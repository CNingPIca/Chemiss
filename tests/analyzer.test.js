'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./harness.js');

const { internals } = loadGame();
const { PostGameAnalyzer } = internals;

function analyzer(moves) {
  return new PostGameAnalyzer(internals.game, { moves, initialBoardState: null }, 5);
}

test('_rawToCentipawns scales the raw evaluation by 4', () => {
  const a = analyzer([]);
  assert.equal(a._rawToCentipawns(0), 0);
  assert.equal(a._rawToCentipawns(10), 40);
  assert.equal(a._rawToCentipawns(-25), -100);
});

test('_winProbability maps centipawns onto a 0..100 sigmoid', () => {
  const a = analyzer([]);
  assert.equal(a._winProbability(0), 50, 'even position');
  assert.ok(a._winProbability(2000) > 95, 'winning');
  assert.ok(a._winProbability(-2000) < 5, 'losing');
  // Symmetric around 50.
  assert.ok(Math.abs(a._winProbability(500) + a._winProbability(-500) - 100) < 1e-9);
  // Clamped beyond +/-2000.
  assert.equal(a._winProbability(999999), a._winProbability(2000));
});

test('_classifyAllMoves labels swings relative to the previous evaluation', () => {
  const moves = [
    { color: 'white', evalCentipawns: 300 }, // +300 -> brilliant
    { color: 'black', evalCentipawns: 300 }, // black: diff 0 -> none
    { color: 'white', evalCentipawns: 0 }, // -300 -> blunder
    { color: 'black', evalCentipawns: 200 }, // black diff = -(200-0) = -200 -> mistake
  ];
  const a = analyzer(moves);
  a._classifyAllMoves(moves);
  assert.equal(moves[0].classification, 'brilliant');
  assert.equal(moves[0].classificationIcon, '!!');
  assert.equal(moves[1].classification, undefined, 'no swing -> unclassified');
  assert.equal(moves[2].classification, 'blunder');
  assert.equal(moves[3].classification, 'mistake');
});

test('_classifyAllMoves distinguishes inaccuracy / mistake / great bands', () => {
  const moves = [
    { color: 'white', evalCentipawns: -60 }, // -60 -> inaccuracy
    { color: 'white', evalCentipawns: -260 }, // -200 -> mistake
    { color: 'white', evalCentipawns: 100 }, // +360 -> brilliant
    { color: 'white', evalCentipawns: 250 }, // +150 -> great
  ];
  const a = analyzer(moves);
  a._classifyAllMoves(moves);
  assert.equal(moves[0].classification, 'inaccuracy');
  assert.equal(moves[1].classification, 'mistake');
  assert.equal(moves[2].classification, 'brilliant');
  assert.equal(moves[3].classification, 'great');
});

test('_computeAccuracy returns 100 when a colour made no moves', () => {
  const a = analyzer([{ color: 'white', classification: 'blunder', evalDiff: -300 }]);
  assert.equal(a._computeAccuracy(a.record.moves, 'black'), 100);
});

test('_computeAccuracy averages per-move accuracy weights', () => {
  const moves = [
    { color: 'white', classification: 'brilliant', evalDiff: 300 }, // 100
    { color: 'white', classification: 'blunder', evalDiff: -300 }, // 0
  ];
  const a = analyzer(moves);
  assert.equal(a._computeAccuracy(moves, 'white'), 50);

  const good = [{ color: 'black', classification: undefined, evalDiff: 10 }]; // >=0 -> 85
  assert.equal(analyzer(good)._computeAccuracy(good, 'black'), 85);
});

test('_buildResult aggregates counts, accuracies and win-probability history', () => {
  const moves = [
    { color: 'white', classification: 'brilliant', evalDiff: 300, winProbability: 60 },
    { color: 'black', classification: 'blunder', evalDiff: -300, winProbability: 30 },
    { color: 'white', classification: 'great', evalDiff: 150, winProbability: 70 },
  ];
  const res = analyzer(moves)._buildResult();
  assert.equal(res.totalMoves, 3);
  assert.equal(res.classificationCounts.brilliant, 1);
  assert.equal(res.classificationCounts.blunder, 1);
  assert.equal(res.classificationCounts.great, 1);
  assert.deepEqual(res.winProbabilityHistory, [60, 30, 70]);
  assert.equal(typeof res.whiteAccuracy, 'number');
  assert.equal(typeof res.blackAccuracy, 'number');
});

test('analyze short-circuits to onComplete for an empty game record', () => {
  let result = null;
  analyzer([]).analyze(null, (r) => { result = r; });
  assert.ok(result, 'onComplete invoked synchronously');
  assert.equal(result.totalMoves, 0);
});

test('cancel sets the internal canceled flag', () => {
  const a = analyzer([]);
  assert.equal(a._canceled, false);
  a.cancel();
  assert.equal(a._canceled, true);
});
