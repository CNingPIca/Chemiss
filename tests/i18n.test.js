'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadGame } = require('./harness.js');

const { internals } = loadGame();
const { I18N } = internals;

test('t() returns the string for the active language', () => {
  const prev = I18N.lang;
  try {
    I18N.lang = 'zh';
    assert.equal(I18N.t('reset'), I18N.data.zh.reset);
    I18N.lang = 'en';
    assert.equal(I18N.t('reset'), I18N.data.en.reset);
    assert.notEqual(I18N.data.zh.reset, I18N.data.en.reset);
  } finally {
    I18N.lang = prev;
  }
});

test('t() falls back to an unknown key by echoing the key itself', () => {
  const prev = I18N.lang;
  try {
    I18N.lang = 'en';
    assert.equal(I18N.t('__no_such_key__'), '__no_such_key__');
  } finally {
    I18N.lang = prev;
  }
});

test('t() falls back to Chinese when the active language lacks a key', () => {
  const prev = I18N.lang;
  const tmpKey = '__tmp_only_zh__';
  try {
    I18N.data.zh[tmpKey] = '仅中文';
    I18N.lang = 'en'; // en has no tmpKey -> should fall back to zh
    assert.equal(I18N.t(tmpKey), '仅中文');
  } finally {
    delete I18N.data.zh[tmpKey];
    I18N.lang = prev;
  }
});

test('zh and en share the same set of translation keys', () => {
  const zhKeys = Object.keys(I18N.data.zh).sort();
  const enKeys = Object.keys(I18N.data.en).sort();
  assert.deepEqual(enKeys, zhKeys, 'no missing/extra translations between languages');
});
