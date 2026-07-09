'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./harness.js');

const { internals } = loadGame();
const { Piece, PRIORITY_EVEN, PRIORITY_ODD, COLOR_WHITE, COLOR_BLACK } = internals;

function mk(defKey, color = COLOR_WHITE, isotope) {
  return new Piece(defKey, color, 1, isotope);
}

test('constructor copies static properties from PIECE_DEFS', () => {
  const c = mk('C');
  assert.equal(c.symbol, 'C');
  assert.equal(c.Z, 6);
  assert.equal(c.valence, 4);
  assert.equal(c.baseValence, 4);
  assert.equal(c.electroneg, 2.55);
  assert.equal(c.period, 2);
  assert.equal(c.group, internals.NONMETAL);
  assert.equal(c.isHydrogenKing, false);
  assert.equal(c.row, -1);
  assert.equal(c.col, -1);
});

test('constructor throws on an unknown element key', () => {
  assert.throws(() => mk('Xx'), /Unknown piece defKey/);
});

test('hydrogen king flag is set for H', () => {
  assert.equal(mk('H').isHydrogenKing, true);
  assert.equal(mk('He').noble, true);
});

test('default mass falls back to the stable isotope table', () => {
  // Ge default isotope mass in ISOTOPES is 74, def.mass is 73 -> def.mass wins.
  assert.equal(mk('Ge').mass, internals.PIECE_DEFS['Ge'].mass);
  // Radioactive default carried from PIECE_DEFS (K is beta emitter).
  const k = mk('K');
  assert.equal(k.radioactive, true);
  assert.equal(k.decayMode, 'beta');
  assert.equal(k.halfLifeRounds, 8);
});

test('explicit isotope spec overrides element defaults', () => {
  const tritium = mk('H', COLOR_WHITE, { mass: 3, radio: true, halfLife: 3, decay: 'beta', name: 'T' });
  assert.equal(tritium.mass, 3);
  assert.equal(tritium.radioactive, true);
  assert.equal(tritium.halfLifeRounds, 3);
  assert.equal(tritium.decayMode, 'beta');
  assert.equal(tritium.isotopeName, 'T');
});

test('totalElectrons / charge / move getters', () => {
  const p = mk('O'); // valence 6
  assert.equal(p.totalElectrons, 6);
  assert.equal(p.charge, 0);
  p.sharedElectrons = 2;
  p.bonusElectrons = 1;
  assert.equal(p.totalElectrons, 9);
  assert.equal(p.effectiveMoveDirs, 8, 'move dirs capped at 8');
  assert.equal(p.effectiveMoveSteps, 9, 'steps not capped');
  p.electronsGiven = 3;
  assert.equal(p.charge, 3 - 1);
});

test('isEvenPeriod reflects the element period parity', () => {
  assert.equal(mk('Li').isEvenPeriod, true); // period 2
  assert.equal(mk('Na').isEvenPeriod, false); // period 3
});

test('getPriorityDirections: white even-period piece uses PRIORITY_EVEN, capped by electrons', () => {
  const be = mk('Be', COLOR_WHITE); // period 2, valence 2 -> 2 dirs
  be._spawnCol = 0; // left half -> no column mirror
  const dirs = be.getPriorityDirections();
  assert.equal(dirs.length, 2, 'capped to effectiveMoveDirs (valence 2)');
  assert.deepEqual(dirs, PRIORITY_EVEN.slice(0, 2));
});

test('getPriorityDirections: black flips row direction', () => {
  const beW = mk('Be', COLOR_WHITE);
  const beB = mk('Be', COLOR_BLACK);
  beW._spawnCol = 0;
  beB._spawnCol = 0;
  const w = beW.getPriorityDirections();
  const b = beB.getPriorityDirections();
  for (let i = 0; i < w.length; i++) {
    assert.equal(b[i][0], -w[i][0], 'row component negated for black');
    assert.equal(b[i][1], w[i][1], 'col component unchanged by color');
  }
});

test('getPriorityDirections: right-half spawn mirrors the column component', () => {
  const left = mk('C', COLOR_WHITE); // valence 4
  const right = mk('C', COLOR_WHITE);
  left._spawnCol = 1; // < 4
  right._spawnCol = 6; // >= 4 -> mirror
  const l = left.getPriorityDirections();
  const r = right.getPriorityDirections();
  for (let i = 0; i < l.length; i++) {
    assert.equal(r[i][1], -l[i][1], 'col mirrored');
    assert.equal(r[i][0], l[i][0], 'row unchanged');
  }
});

test('getPriorityDirections: odd-period piece uses PRIORITY_ODD ordering', () => {
  const na = mk('Na', COLOR_WHITE); // period 3, valence 1 -> 1 dir
  na._spawnCol = 0;
  const dirs = na.getPriorityDirections();
  assert.deepEqual(dirs, PRIORITY_ODD.slice(0, 1));
});
