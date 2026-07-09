'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, freshGame, clearBoard, put } = require('./harness.js');

const { internals } = loadGame();
const { ChemissAI } = internals;

test('WEIGHTS/W expose the evaluation tuning table', () => {
  assert.equal(typeof ChemissAI.WEIGHTS, 'object');
  assert.deepEqual(ChemissAI.W, ChemissAI.WEIGHTS);
  assert.equal(ChemissAI.WEIGHTS.MATERIAL_SCALE, 1.0);
});

test('_pieceValue scores material with the documented modifiers', () => {
  const g = clearBoard(freshGame());
  const ai = new ChemissAI(g, 'white', 2);

  const c = put(g, 'C', 'white', 4, 4);
  assert.equal(ai._pieceValue(c), 12, 'Z*2');

  const king = put(g, 'H', 'white', 5, 5);
  assert.equal(ai._pieceValue(king), 1200, 'hydrogen king flat value');

  const noble = put(g, 'Ne', 'white', 0, 0);
  assert.equal(ai._pieceValue(noble), 25, 'noble gas flat value');

  const k = put(g, 'K', 'black', 1, 1); // Z=19 -> 38, radioactive -10
  assert.equal(ai._pieceValue(k), 28);

  const la = put(g, 'La', 'white', 2, 2); // Z=57 -> 114, lanthanide -2
  assert.equal(ai._pieceValue(la), 112);

  c.stunned = true; // halves value
  assert.equal(ai._pieceValue(c), 3);

  c.stunned = false;
  c.row = -1; // off board
  assert.equal(ai._pieceValue(c), 0);
});

test('_isLineClear detects clear paths, blockers and out-of-bounds', () => {
  const g = clearBoard(freshGame());
  const ai = new ChemissAI(g, 'white', 2);
  assert.equal(ai._isLineClear(0, 0, 0, 0), true, 'degenerate same-square');
  assert.equal(ai._isLineClear(0, 0, 0, 5), true, 'empty row is clear');
  put(g, 'C', 'white', 0, 3); // blocker mid-path
  assert.equal(ai._isLineClear(0, 0, 0, 5), false, 'blocked by a piece');
  // The destination square itself is not treated as a blocker.
  assert.equal(ai._isLineClear(0, 0, 0, 3), true);
});

test('_boardHash is stable for a position and changes when pieces move', () => {
  const g = clearBoard(freshGame());
  const ai = new ChemissAI(g, 'white', 2);
  const p = put(g, 'C', 'white', 4, 4);
  const h1 = ai._boardHash();
  assert.equal(h1, ai._boardHash(), 'same position -> same hash');
  g.board[4][4] = null;
  g.board[3][4] = p;
  p.row = 3;
  assert.notEqual(h1, ai._boardHash(), 'moving a piece changes the hash');
});

test('evaluate: the opening position is symmetric (score 0) for either side', () => {
  const g = freshGame();
  assert.equal(new ChemissAI(g, 'white', 2).evaluate(), 0);
  assert.equal(new ChemissAI(g, 'black', 2).evaluate(), 0);
});

test('evaluate: extra material favours the side that has it', () => {
  const g = clearBoard(freshGame());
  // Symmetric kings so the game is not treated as over.
  put(g, 'H', 'white', 7, 4);
  put(g, 'H', 'black', 0, 4);
  // White gets a heavy extra piece.
  put(g, 'Fe', 'white', 4, 4);
  const whiteScore = new ChemissAI(g, 'white', 2).evaluate();
  const blackScore = new ChemissAI(g, 'black', 2).evaluate();
  assert.ok(whiteScore > 0, 'white is ahead');
  assert.ok(blackScore < 0, 'black is behind');
});

test('evaluate: a decisive result returns the terminal score', () => {
  const g = clearBoard(freshGame());
  put(g, 'H', 'white', 7, 4);
  g.gameOver = true;
  g.winner = 'white';
  assert.equal(new ChemissAI(g, 'white', 2).evaluate(), 100000000);
  assert.equal(new ChemissAI(g, 'black', 2).evaluate(), -100000000);
  g.winner = 'draw';
  assert.equal(new ChemissAI(g, 'white', 2).evaluate(), 0);
});

test('generateMoves only produces moves for the AI colour', () => {
  const g = clearBoard(freshGame());
  put(g, 'H', 'white', 7, 4);
  put(g, 'H', 'black', 0, 4);
  const na = put(g, 'Na', 'white', 4, 4);
  const ai = new ChemissAI(g, 'white', 2);
  const moves = ai.generateMoves();
  assert.ok(moves.length > 0);
  assert.ok(moves.every((m) => m.piece.color === 'white'));
  assert.ok(moves.some((m) => m.piece === na || m.piece.isHydrogenKing));
});
