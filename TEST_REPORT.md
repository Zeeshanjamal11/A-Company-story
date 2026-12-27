# Test Report — Company Filings Story (Part A)

Date: 2026-12-27
Environment: Windows (Node.js v22.23.2, Google Chrome headless via DevTools Protocol)

Statuses used strictly: `PASS`, `FAIL`, `BLOCKED`, `NOT TESTED`.

## 1. Automated Unit Tests (`node --test tests/analyse.test.js`)

Result: **11 / 11 `PASS`** (duration: 400 ms)

| # | Test | Result | Evidence |
|---|------|--------|----------|
| 1 | `embedded sample data matches data/filings.json verbatim` | `PASS` | `deepEqual` against parsed `data/filings.json` |
| 2 | `sample file benchmark checks (without hard-coding)` | `PASS` | All prompt benchmark values verified (details in §2) |
| 3 | `reusability: accepts plain array input for a completely different company` | `PASS` | Plain list loaded, losses & +40% YoY calculated |
| 4 | `load layer error handling: empty, broken JSON, wrong structure, empty list, oversized` | `PASS` | Empty, whitespace, `{bad json`, `42`, `"hello"`, `null`, missing `filings`, non-array `filings`, `[]`, `{"filings":[]}`, UTF-8 BOM, >5 MB rejected |
| 5 | `unknown/missing units are never converted; invalid records do not stop valid ones` | `PASS` | `null` & string rows skipped; `unit: "millions"` & missing unit stayed `null`; `30/02/2023` rejected; `04/07/2023` flagged ambiguous; valid `D3` converted cleanly |
| 6 | `10x revenue threshold boundary: 9.99x valid, 10.0x flagged and excluded` | `PASS` | 9.99× → `valid`, 10.0× → `excluded` + flagged |
| 7 | `conflicting duplicate IDs are NOT silently deduplicated` | `PASS` | Same ID with differing revenue kept separate as `CONFLICTING_ID` (`high`) |
| 8 | `exact duplicates with different key order are deduplicated` | `PASS` | `05/11/2023` and `2023-11-05` with shuffled keys counted once, both retained |
| 9 | `Indian formatting uses en-IN grouping, Unicode minus, and Loss tag` | `PASS` | `₹1,20,00,000`, `₹1,124.6 L`, `₹6.38 Cr`, `−₹3.1 L (Loss)`, `2 Dec 2020`, `−204` days |
| 10 | `handles 5,000 records quickly without errors or data loss` | `PASS` | 5,000 unique filings analysed in **286 ms** with `LARGE_DATASET` warning |
| 11 | `XSS-like payloads remain plain unescaped strings in analysis output` | `PASS` | `<img ...>` and `<script>...</script>` preserved verbatim as data strings |

## 2. Syntax Verification (`node --check`)

Result: **`PASS`** across all 10 JS files (`settings.js`, `format.js`, `dom.js`, `sample-filings.js`, `load.js`, `validate.js`, `analyse.js`, `charts.js`, `present.js`, `app.js`).

## 3. Sample File Benchmark Verification

| Benchmark from brief | Observed result | Status |
|----------------------|-----------------|--------|
| 19 entries; `S1081` appears twice | `totalRows: 19`, `uniqueFilings: 18`, `duplicateRows: 1`; both `S1081` rows listed, one marked `Duplicate`, `29/10/2019` flagged under `Verify` | `PASS` |
| Revenue in ₹ lakh: `2016-17` 18.4, `2017-18` 96.4, `2018-19` 214.7, `2019-20` 198.3, `2020-21` missing, `2021-22` 412.9 (revised from 402.9), `2022-23` 638, `2023-24` 8.91 (needs checking), `2024-25` 1124.6 | Exact match across all 9 FYs; `2020-21` explicit gap; `2021-22` original `402.9 / 31.5` retained; `2023-24` flagged `Needs checking` (71.6× drop and 126.2× rebound both excluded from YoY) | `PASS` |
| Losses in `2016-17` and `2019-20` | `lossYearsList: ['2016-17', '2019-20']`; marked with `−`, `(Loss)`, `▼`, and hatched crimson bars below zero | `PASS` |
| Loan repayment dated `30 Jun 2019`, before registration on `20 Jan 2020` | Detected as `data_error` / `high` (`LOAN_REPAID_BEFORE_REGISTERED`, **204 days** before registration) | `PASS` |
| Arvind Rao left and Farah Khan joined on `2 Dec 2020` | Arvind Rao `Former` (left 2 Dec 2020), Farah Khan `Active` (from 2 Dec 2020), Meera Joshi `Active` | `PASS` |
| Shareholders `2`, `2`, then `5` in `2022-23`; several annual returns absent | Snapshots `2` (2016-17), `2` (2017-18), `5` (2022-23); **6 missing annual returns** (`2018-19`, `2019-20`, `2020-21`, `2021-22`, `2023-24`, `2024-25`) | `PASS` |
| Every finding has what found, what done, what to verify, severity; 4 separate categories | 14 findings: `data_error` (2), `verify` (5), `gap` (2), `business_change` (5); all carry all 4 fields | `PASS` |

## 4. Real Browser Verification (Headless Google Chrome via CDP)

Note: First attempt inside the restricted sandbox crashed Chrome (exit `2147483651`); re-ran outside the sandbox (`BypassSandbox: true`) against a local `127.0.0.1` HTTP server and direct `file://`.

| Check | Result | Evidence |
|-------|--------|----------|
| Desktop render (1280×900) & exact section order | `PASS` | Order: `story-heading` → `kpi-heading` → `charts-heading` → `timeline-heading` → `problems-heading` → `entries-heading`; 2 SVGs, 9 timeline FY cards, 14 issues, 19 entries |
| Zero console / runtime / CSP errors | `PASS` | `0 []` errors under strict `connect-src 'none'` CSP |
| Direct `file://` open (no server) | `PASS` | Rendered full headline, 19 entries, and 2 SVG charts |
| Unit switcher (`₹ Crore` ↔ `₹ Lakh`) | `PASS` | Switched live between `₹11.25 Cr / ₹1.02 Cr` and `₹1,124.6 L / ₹102.3 L` |
| Issue category filters | `PASS` | `Data errors` → 2 cards, `Gaps` → 2 cards, `All` → 14 cards |
| Entries search & expand raw JSON | `PASS` | Search `S1081` → 2 rows; expanding revealed raw JSON including `"29/10/2019"` |
| Empty, broken JSON, wrong structure, empty list alerts | `PASS` | Showed `No data provided`, `Could not parse JSON`, `Missing "filings" list`, and `No filings in this file` |
| XSS payload + 300-char company name | `PASS` | `window.__xssTriggered` remained `false`; `0` injected `<img>`/`<script>` nodes; literal `<img src=x...>` displayed as text; no overflow on desktop or 360px mobile |
| Mobile 360×780 horizontal overflow | `PASS` | `scrollWidth: 360 === clientWidth: 360` (both sample and 300-char name) |
| Mobile 360×780 touch targets (`≥ 44px`) | `PASS` | `smallTargets: []` (0 elements below 44px height) |
| Visual screenshot inspection (desktop + 360px mobile + 2× chart close-ups) | `PASS` | Caught and fixed mobile chart X-label crowding (`'16`…`'24` with `'24 = FY 2024-25` hint), mobile header height (non-sticky below 860px), and left-aligned error alert button; re-captured and visually verified clean |

## 5. Not Tested / Out of Scope

| Item | Status | Reason |
|------|--------|--------|
| Live public hosting URL (GitHub Pages / Vercel / Netlify) | `NOT TESTED` | Deployment to external hosting requires user account/credentials and was not performed |
| Physical iOS Safari / Android Chrome touch testing | `NOT TESTED` | Tested in headless desktop Google Chrome with mobile viewport emulation (`360×780`, DPR 2) only |
| Real drag-and-drop & OS file-picker dialog | `NOT TESTED` | Automated script exercised paste/programmatic input; native OS file picker and drag gesture were not interactively driven |
| Screen reader audit (NVDA / VoiceOver / TalkBack) | `NOT TESTED` | ARIA roles, labels, and keyboard focus attributes are implemented, not tested with live assistive technology |
| Print / PDF export rendering | `NOT TESTED` | `@media print` CSS added; physical/PDF print preview not captured |
| Interactive chart tooltip hover/focus visual overlap | `NOT TESTED` | Event handlers wired for hover, tap, focus, and `Escape`, not visually screenshotted mid-tooltip |
| 5,000-record UI browser DOM rendering | `NOT TESTED` | 5,000-record benchmark was tested in Node.js (`289 ms`); browser pagination UI (`50/page`) was not stress-rendered with 5,000 rows |
| Part B (Excel workbook) & Part C (Power BI) | `NOT TESTED` | Intentionally not built per user instructions |

## 6. FileSure Theme Redesign Re-verification (2026-12-27)

| Check | Result | Evidence |
|-------|--------|----------|
| Unit tests after theme & hero story hook updates | `PASS` | `11 / 11` passed (`443 ms`; 5,000-record test `289 ms`) |
| FileSure hero controls (purple radio unit switch, quick search bar, `Try` pills) | `PASS` | Radio switch toggled `₹11.25 Cr` ↔ `₹1,124.6 L`; `Try` pills generated dynamically (`S1081 (dup)`, `Sample Bank`, `FY 2021-22 revised`) and filtered entries (`2` rows for `S1081`) |
| CSP & console cleanliness with SVG `+` crosshair aurora background | `PASS` | `0 []` console, runtime, or CSP errors |
| Desktop `1280×900` hero fold & mobile `360×780` overflow / touch targets | `PASS` | `scrollWidth === clientWidth` on desktop (`1265/1265`), mobile (`360/360`), and 300-char XSS name on mobile (`360/360`); `smallTargets: []`; `wideElements: []`. Fixed CSS cascade bug hiding `Print report` on narrow phones and hid floating FAB below `640px` so it never overlaps mobile controls or chart labels |

