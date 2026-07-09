'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./harness.js');

const { internals } = loadGame();
const { PIECE_DEFS, Z_TO_KEY, ISOTOPES, DEFAULT_ISOTOPE, NUCLEAR_TARGETS, PT_POS } = internals;

test('PIECE_DEFS: every entry is internally consistent', () => {
  for (const [key, def] of Object.entries(PIECE_DEFS)) {
    assert.equal(def.symbol, key, `symbol should equal key for ${key}`);
    assert.equal(typeof def.Z, 'number', `${key} has numeric Z`);
    assert.ok(def.Z >= 1, `${key} has positive Z`);
    assert.equal(typeof def.valence, 'number', `${key} has numeric valence`);
    assert.ok(def.period >= 1 && def.period <= 7, `${key} period in 1..7`);
    assert.ok([internals.METAL, internals.NONMETAL].includes(def.group), `${key} has a valid group`);
  }
});

test('PIECE_DEFS: exactly one hydrogen king (H)', () => {
  const kings = Object.entries(PIECE_DEFS).filter(([, d]) => d.isHK);
  assert.equal(kings.length, 1);
  assert.equal(kings[0][0], 'H');
});

test('PIECE_DEFS: atomic numbers are unique', () => {
  const zs = Object.values(PIECE_DEFS).map((d) => d.Z);
  assert.equal(new Set(zs).size, zs.length, 'no duplicate atomic numbers');
});

test('Z_TO_KEY maps atomic number back to its element key', () => {
  assert.equal(Z_TO_KEY[1], 'H');
  assert.equal(Z_TO_KEY[6], 'C');
  assert.equal(Z_TO_KEY[26], 'Fe');
  assert.equal(Z_TO_KEY[92], 'U');
  for (const [key, def] of Object.entries(PIECE_DEFS)) {
    assert.equal(Z_TO_KEY[def.Z], key);
  }
});

test('NUCLEAR_TARGETS excludes the hydrogen king but keeps everything else', () => {
  assert.ok(!NUCLEAR_TARGETS.includes('H'));
  assert.ok(NUCLEAR_TARGETS.includes('Fe'));
  assert.equal(NUCLEAR_TARGETS.length, Object.keys(PIECE_DEFS).length - 1);
});

test('ISOTOPES: masses are positive and radioactive isotopes declare a decay mode', () => {
  for (const [key, list] of Object.entries(ISOTOPES)) {
    assert.ok(Array.isArray(list) && list.length > 0, `${key} has an isotope list`);
    for (const iso of list) {
      assert.ok(iso.mass > 0, `${key} isotope has positive mass`);
      if (iso.radio) {
        assert.ok(['alpha', 'beta', 'gamma'].includes(iso.decay), `${key} radio isotope has decay`);
        assert.ok(iso.halfLife > 0, `${key} radio isotope has positive halfLife`);
      }
    }
  }
});

test('DEFAULT_ISOTOPE picks the stable isotope mass (or the first entry)', () => {
  for (const [key, list] of Object.entries(ISOTOPES)) {
    const stable = list.find((i) => i.stable) || list[0];
    assert.equal(DEFAULT_ISOTOPE[key], stable.mass, `default isotope for ${key}`);
  }
});

test('PT_POS: every periodic-table position is a [period, group] pair', () => {
  for (const [key, pos] of Object.entries(PT_POS)) {
    assert.ok(Array.isArray(pos) && pos.length === 2, `${key} position is a pair`);
    const [row, col] = pos;
    assert.ok(row >= 1 && row <= 9, `${key} row in range`);
    assert.ok(col >= 1 && col <= 18, `${key} col in range`);
  }
});
