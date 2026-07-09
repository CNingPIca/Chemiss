# Chemiss 单元测试 / Unit tests

化学棋 Chemiss 的全部游戏逻辑都内联在单文件 `index.html` 的一个 IIFE `<script>` 中，此前
**没有任何测试，覆盖率为 0%**。本目录为最核心、覆盖率最低（此前完全没有覆盖）的纯逻辑模块补充了单元测试。

The entire Chemiss game lives inside one inline `<script>` IIFE in the single-file
`index.html`. There was previously **no test suite (0% coverage)**. This directory adds unit
tests for the core, lowest-coverage (previously untested) pure-logic modules.

## 运行 / Running

```bash
npm install       # 安装 jsdom + c8 (仅开发依赖)
npm test          # 运行全部单元测试 (Node 内置 test runner)
npm run coverage  # 生成覆盖率报告 (text + html + lcov -> coverage/)
```

## 测试原理 / How it works

为了在**不修改单文件发布形态**（仍可直接下载 `index.html` 打开游玩）的前提下测试真实源码：

`tests/harness.js`：

1. 读取 `index.html` 并抽取内联游戏脚本；
2. 用 jsdom 构造与真实页面相同的 DOM（脚本不自动执行）；
3. 把 jsdom 的浏览器全局对象（`window`/`document`/`localStorage` 等）桥接到 Node 全局，
   并设置 `window.__CHEMISS_EXPOSE_INTERNALS__ = true`；
4. 通过 `vm.runInThisContext` 执行抽取出的脚本，并将 `filename` 映射回 `index.html`，
   使覆盖率与堆栈行号对齐。

`index.html` 中新增了一个**有守卫的测试钩子**：仅当 `window.__CHEMISS_EXPOSE_INTERNALS__`
为真时，才把内部类/常量挂到 `window.__CHEMISS__` 上。生产环境该标志未定义，钩子为空操作，
游戏行为完全不变。

## 覆盖的模块 / Modules covered

按“覆盖率最低（原为 0%）+ 逻辑最核心、最适合单元测试（确定性、纯函数）”挑选：

| 文件 | 被测模块 | 覆盖要点 |
| --- | --- | --- |
| `data.test.js` | `PIECE_DEFS` / `ISOTOPES` / `Z_TO_KEY` / `DEFAULT_ISOTOPE` / `PT_POS` / `NUCLEAR_TARGETS` | 元素/同位素数据完整性与一致性 |
| `piece.test.js` | `Piece` | 构造、同位素、电子/电荷 getter、`getPriorityDirections`（周期奇偶、颜色、手性） |
| `game-rules.test.js` | `ChemissGame` | `judgeBondType`（法扬斯规则各分支）、`canCapture`、`_covalentRank`、`serializeBoard`/`deserializeBoard`、`getAdjacentPieces`、`getLegalMoves`、`initBoard`、`_detRand` |
| `chessclock.test.js` | `ChessClock` | 计时初始化/重置、暂停扣时、步时增量、超时回调、销毁 |
| `ai.test.js` | `ChemissAI` | `_pieceValue`、`_isLineClear`、`_boardHash`、`evaluate`（对称性/材质/终局）、`generateMoves` |
| `analyzer.test.js` | `PostGameAnalyzer` | `_rawToCentipawns`、`_winProbability`、`_classifyAllMoves`、`_computeAccuracy`、`_buildResult`、`analyze`（空记录） |
| `i18n.test.js` | `I18N` | `t()` 语言切换与回退、中英文键一致性 |

未覆盖部分主要是与 DOM 渲染/动画/事件绑定强耦合的 UI 代码（例如棋盘渲染、射线动画、复盘界面
绘制），这些更适合端到端测试而非单元测试。
