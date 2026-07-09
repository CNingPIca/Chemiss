'use strict';

// Test harness for Chemiss.
//
// Chemiss ships as a single self-contained index.html with all game logic in one
// inline <script> IIFE. To unit-test that logic against the real source (no
// duplication) we:
//   1. Read index.html and extract the inline game script.
//   2. Build a jsdom document from the same HTML (scripts NOT auto-run).
//   3. Expose the jsdom browser globals (window, document, ...) to Node's global
//      scope and set the __CHEMISS_EXPOSE_INTERNALS__ flag.
//   4. Execute the extracted script via vm.runInThisContext, giving it a
//      filename mapped back to index.html so coverage/stack traces line up.
//
// After execution the game's internal classes/constants are available on
// window.__CHEMISS__ thanks to the guarded test hook in index.html.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');

const INDEX_HTML = path.resolve(__dirname, '..', 'index.html');

function extractInlineScript(html) {
  // The game lives in the final <script>...</script> block (the big IIFE).
  const scriptRe = /<script>([\s\S]*?)<\/script>/g;
  let match;
  let last = null;
  while ((match = scriptRe.exec(html)) !== null) {
    if (match[1].includes('class ChemissGame')) last = match;
  }
  if (!last) throw new Error('Could not locate the Chemiss game <script> in index.html');
  // Line offset so vm maps executed lines back to index.html.
  const before = html.slice(0, last.index + '<script>'.length);
  const lineOffset = before.split('\n').length - 1;
  return { source: last[1], lineOffset };
}

let cached = null;

/**
 * Load the game once and return the exposed internals plus the jsdom window.
 * Subsequent calls return the same instance (cheap for read-only tests).
 */
function loadGame() {
  if (cached) return cached;

  const html = fs.readFileSync(INDEX_HTML, 'utf8');
  const { source, lineOffset } = extractInlineScript(html);

  const dom = new JSDOM(html, {
    url: 'http://localhost/',
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const { window } = dom;

  // Silence expected browser-only APIs jsdom doesn't implement.
  window.alert = () => {};
  window.confirm = () => true;
  window.prompt = () => null;
  window.scrollTo = () => {};
  if (!window.requestAnimationFrame) {
    window.requestAnimationFrame = (cb) => setTimeout(() => cb(Date.now()), 0);
    window.cancelAnimationFrame = (id) => clearTimeout(id);
  }
  window.__CHEMISS_EXPOSE_INTERNALS__ = true;

  // Expose the browser globals the inline script relies on to Node's global
  // scope so vm.runInThisContext resolves them.
  const globalsToBridge = [
    'window', 'document', 'navigator', 'localStorage', 'sessionStorage',
    'location', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame',
    'alert', 'confirm', 'prompt', 'scrollTo', 'Node', 'Element', 'HTMLElement',
    'CustomEvent', 'Event', 'MouseEvent', 'KeyboardEvent', 'DOMParser',
    'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'DOMRect',
    'HTMLInputElement', 'HTMLButtonElement', 'SVGElement', 'matchMedia',
  ];
  for (const key of globalsToBridge) {
    if (key === 'window') {
      global.window = window;
      continue;
    }
    if (!(key in window)) continue;
    try {
      Object.defineProperty(global, key, {
        value: window[key],
        configurable: true,
        writable: true,
      });
    } catch {
      // Some globals (e.g. navigator) may be non-configurable in this Node
      // build; the inline script references them via `window.<key>` anyway.
    }
  }
  // Some code references bare `window`/`self`; make sure they resolve.
  global.self = window;

  let error = null;
  try {
    vm.runInThisContext(source, { filename: INDEX_HTML, lineOffset });
  } catch (e) {
    error = e;
  }

  const internals = window.__CHEMISS__;
  if (!internals) {
    throw new Error(
      'Game internals were not exposed. Script error: ' + (error && error.stack)
    );
  }

  cached = { window, document: window.document, dom, internals, initError: error };
  return cached;
}

/** Create a brand new ChemissGame (fresh board) using the exposed class. */
function freshGame() {
  const { internals } = loadGame();
  return new internals.ChemissGame();
}

/** Remove every piece from a game, leaving an empty 8x8 board. */
function clearBoard(game) {
  game.board = Array.from({ length: 8 }, () => Array(8).fill(null));
  game.pieces = [];
  game.whitePieces = [];
  game.blackPieces = [];
  game.bonds = [];
  return game;
}

/**
 * Place a piece of `defKey`/`color` at (r,c) on `game`, registering it in all
 * the usual collections. Returns the created Piece.
 */
let _autoId = 10000;
function put(game, defKey, color, r, c, isotope) {
  const { internals } = loadGame();
  const p = new internals.Piece(defKey, color, _autoId++, isotope);
  p.row = r;
  p.col = c;
  p._spawnCol = c;
  game.board[r][c] = p;
  game.pieces.push(p);
  (color === 'white' ? game.whitePieces : game.blackPieces).push(p);
  return p;
}

module.exports = {
  loadGame,
  extractInlineScript,
  INDEX_HTML,
  freshGame,
  clearBoard,
  put,
};
