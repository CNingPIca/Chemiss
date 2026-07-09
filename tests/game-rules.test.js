'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame, freshGame, clearBoard, put } = require('./harness.js');

const { internals } = loadGame();
const { Piece } = internals;
const P = (k, c = 'white') => new Piece(k, c, 1);

// A single shared game instance is fine for the read-only judge* helpers.
const judgeGame = internals.game;

test('_detRand is deterministic and stays within [0, 1)', () => {
  for (const seed of [0, 1, 42, 12345, 999999]) {
    const a = judgeGame._detRand(seed);
    const b = judgeGame._detRand(seed);
    assert.equal(a, b, 'same seed -> same value');
    assert.ok(a >= 0 && a < 1, 'value in [0,1)');
  }
  assert.notEqual(judgeGame._detRand(1), judgeGame._detRand(2));
});

test('judgeBondType: hard-coded exception table wins over theory', () => {
  assert.equal(judgeGame.judgeBondType(P('Na'), P('H')), 'ionic');
  assert.equal(judgeGame.judgeBondType(P('K'), P('H')), 'ionic');
  assert.equal(judgeGame.judgeBondType(P('Be'), P('H')), 'covalent');
  assert.equal(judgeGame.judgeBondType(P('Mg'), P('H')), 'covalent');
  assert.equal(judgeGame.judgeBondType(P('Al'), P('Cl')), 'covalent');
  assert.equal(judgeGame.judgeBondType(P('Fe'), P('Cl')), 'covalent');
});

test('judgeBondType: extreme electronegativity differences short-circuit', () => {
  assert.equal(judgeGame.judgeBondType(P('Na'), P('F')), 'ionic', 'enDiff > 2.0');
  assert.equal(judgeGame.judgeBondType(P('K'), P('Cl')), 'ionic', 'enDiff > 2.0');
  assert.equal(judgeGame.judgeBondType(P('Al'), P('Si')), 'covalent', 'enDiff < 0.8');
});

test('judgeBondType: Fajans polarising-power branches', () => {
  // strong polariser (Al pp=1.0) + soft anion (period >= 3) -> covalent
  assert.equal(judgeGame.judgeBondType(P('Al'), P('S')), 'covalent');
  // strong polariser + hard anion (period <= 2) -> ionic
  assert.equal(judgeGame.judgeBondType(P('Al'), P('N')), 'ionic');
  // weak polariser (Na pp=0.33) with moderate enDiff > 1.0 -> ionic
  assert.equal(judgeGame.judgeBondType(P('Na'), P('S')), 'ionic');
  // medium polariser falling through to the standard threshold -> covalent
  assert.equal(judgeGame.judgeBondType(P('In'), P('I')), 'covalent');
});

test('canCapture: same colour or noble gas can never capture', () => {
  assert.equal(judgeGame.canCapture(P('Na', 'white'), P('Cl', 'white')), false);
  assert.equal(judgeGame.canCapture(P('Ne', 'white'), P('Cl', 'black')), false);
  assert.equal(judgeGame.canCapture(P('Na', 'white'), P('Ar', 'black')), false);
});

test('canCapture: ionic metal/non-metal pair captures directly', () => {
  const na = P('Na', 'white');
  const cl = P('Cl', 'black');
  assert.equal(judgeGame.canCapture(na, cl), true);
});

test('canCapture: covalent metal/non-metal requires the target to be bonded', () => {
  const al = P('Al', 'white'); // Al-Cl is covalent per exceptions
  const cl = P('Cl', 'black');
  cl.bondedWith = null;
  assert.equal(judgeGame.canCapture(al, cl), false, 'unbonded target is safe');
  cl.bondedWith = [999]; // bonded to some other piece
  assert.equal(judgeGame.canCapture(al, cl), true, 'bonded target is capturable');
  cl.bondedWith = [al.id]; // attacker is the bond partner
  assert.equal(judgeGame.canCapture(al, cl), false, 'cannot capture own bond partner');
});

test('canCapture: non-metal/non-metal needs the defender bonded to someone else', () => {
  const o = P('O', 'white');
  const c = P('C', 'black');
  c.bondedWith = null;
  assert.equal(judgeGame.canCapture(o, c), false);
  c.bondedWith = [42];
  assert.equal(judgeGame.canCapture(o, c), true);
});

test('_covalentRank orders by enDiff desc, then col desc, then row desc', () => {
  assert.ok(judgeGame._covalentRank({ enDiff: 1, col: 0, row: 0 }, { enDiff: 2, col: 0, row: 0 }) > 0);
  assert.ok(judgeGame._covalentRank({ enDiff: 2, col: 0, row: 0 }, { enDiff: 1, col: 0, row: 0 }) < 0);
  assert.ok(judgeGame._covalentRank({ enDiff: 2, col: 1, row: 0 }, { enDiff: 2, col: 5, row: 0 }) > 0);
  assert.ok(judgeGame._covalentRank({ enDiff: 2, col: 5, row: 1 }, { enDiff: 2, col: 5, row: 4 }) > 0);
  assert.equal(judgeGame._covalentRank({ enDiff: 2, col: 5, row: 4 }, { enDiff: 2, col: 5, row: 4 }), 0);
});

test('getAdjacentPieces returns only occupied neighbouring cells', () => {
  const g = clearBoard(freshGame());
  const center = put(g, 'C', 'white', 4, 4);
  put(g, 'O', 'black', 3, 4); // N
  put(g, 'N', 'black', 5, 5); // SE
  // (4,4) has two occupied neighbours; corner test below checks bounds.
  const adj = g.getAdjacentPieces(4, 4);
  assert.equal(adj.length, 2);
  assert.ok(adj.every((p) => p !== center));

  const corner = g.getAdjacentPieces(0, 0);
  assert.ok(Array.isArray(corner));
});

test('serializeBoard / deserializeBoard round-trips element keys and colours', () => {
  const g = freshGame(); // default opening position
  const s = g.serializeBoard();
  assert.equal(s.length, 8 * 8 * 3);
  const board = g.deserializeBoard(s);
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const orig = g.board[r][c];
      const restored = board[r][c];
      if (orig) {
        assert.equal(restored.defKey, orig.defKey, `(${r},${c}) key`);
        assert.equal(restored.color, orig.color, `(${r},${c}) color`);
      } else {
        assert.equal(restored, null, `(${r},${c}) empty`);
      }
    }
  }
});

test('deserializeBoard rejects a too-short state string', () => {
  const board = judgeGame.deserializeBoard('abc');
  assert.equal(board.length, 8);
  assert.ok(board.every((row) => row.every((cell) => cell === null)));
});

test('initBoard lays out 32 pieces (16 per side) with H kings present', () => {
  const g = freshGame();
  assert.equal(g.pieces.length, 32);
  assert.equal(g.whitePieces.length, 16);
  assert.equal(g.blackPieces.length, 16);
  assert.equal(g.whitePieces.filter((p) => p.isHydrogenKing).length, 1);
  assert.equal(g.blackPieces.filter((p) => p.isHydrogenKing).length, 1);
  assert.equal(g.currentTurn, internals.COLOR_WHITE);
  assert.equal(g.roundNumber, 1);
  assert.equal(g.gameOver, false);
});

test('getLegalMoves: stunned or off-board pieces have no moves', () => {
  const g = clearBoard(freshGame());
  const p = put(g, 'C', 'white', 4, 4);
  p.stunned = true;
  assert.deepEqual(g.getLegalMoves(p), []);
  p.stunned = false;
  p.row = -1;
  assert.deepEqual(g.getLegalMoves(p), []);
});

test('getLegalMoves: a lone piece slides along its priority directions', () => {
  const g = clearBoard(freshGame());
  const na = put(g, 'Na', 'white', 4, 4); // valence 1 -> 1 direction, 1 step
  const moves = g.getLegalMoves(na);
  assert.ok(moves.length >= 1);
  assert.ok(moves.every((m) => !m.isAttack), 'no captures on an empty board');
  // Each move is a single step away from the origin (Na has 1 electron -> 1 step).
  for (const m of moves) {
    assert.ok(Math.abs(m.row - 4) <= 1 && Math.abs(m.col - 4) <= 1);
  }
});

test('getLegalMoves: movement is blocked by the first piece encountered', () => {
  const g = clearBoard(freshGame());
  const attacker = put(g, 'S', 'white', 4, 4); // valence 6 -> many steps
  // Place a same-colour blocker directly north.
  put(g, 'C', 'white', 3, 4);
  const moves = g.getLegalMoves(attacker);
  // No move should land on or jump past the friendly blocker at (3,4)/(2,4)...
  assert.ok(!moves.some((m) => m.row === 3 && m.col === 4), 'cannot land on friendly piece');
  assert.ok(!moves.some((m) => m.col === 4 && m.row < 3), 'cannot jump over the blocker');
});
