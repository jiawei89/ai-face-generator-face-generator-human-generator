# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
_(none yet)_

## Never do
_(none yet)_

## Product decisions
_(none yet)_

## Open issues
_(none yet)_

## Lessons
- 2026-12-24 · D1 语句链上直接 .catch 会 1101：env.DB.prepare(...).bind(...) 不是 Promise，必须 .run().catch(...)（.first() 返回 Promise 可直接 .catch）；checkout/logout 曾因此全量 500，wrangler tail 抓到 TypeError 才定位。 — why: 修复 /api/pay/checkout 三档 500（error 1101）时，tail 显示 env.DB.prepare(...).bind(...).catch is not a function。 (from run_515d2134-019)
- 2026-12-19 · check_design 的 components 检查在 prose 文本里找英文关键词（primary button、secondary button、not-ready、text input、select、slider、upload area）；prose 必须保留完整「控件与状态」段落，且 prose 与契约字段（如字体）不能矛盾；prose 不能含 ``` 围栏，不能用占位文本提交。 — why: 本站设计阶段三次 check_design 失败均源于 prose 缺关键词/含围栏/占位文本，每次多花一轮。 (from run_8a928eab-9f1-design)
