# Company Filings Story (Part A)

A zero-dependency static web page that turns raw company filings JSON into an executive, audit-ready story for Chartered Accountants, corporate lawyers, and business owners — running completely in the browser with no server uploads.

## Quick start (local)

- **Fastest:** Double-click `index.html`. The embedded sample dataset (`data/filings.json`, fictional **Tarangini Packaging Private Limited**) loads immediately over `file://` with no CORS issues.
- **With a local HTTP server (optional):**
  ```powershell
  python -m http.server 8080 --directory company-filings-story
  ```
  Then open `http://localhost:8080/`.
- **Run unit tests (Node.js ≥ 18, no npm install needed):**
  ```powershell
  cd company-filings-story
  node --test tests/analyse.test.js
  ```

## Hosting for free (zero build step)

This folder is plain static HTML, CSS, and JavaScript — no bundler, no backend, no API keys:

- **Netlify Drop:** Drag the `company-filings-story` folder onto Netlify Drop (`app.netlify.com/drop`).
- **GitHub Pages:** Push this folder's contents to a repository and enable **Settings → Pages → Deploy from branch**.
- **Vercel / Cloudflare Pages:** Import the repository and set the root/publish directory to `company-filings-story` with no build command and output directory `.`.

## Architecture (`load → validate → analyse → present`)

Each layer lives in its own file with a single responsibility and zero hard-coded company names, filing IDs, or years:

```text
company-filings-story/
├── index.html                  # Semantic page shell, strict CSP meta tag, ordered scripts
├── styles.css                  # Responsive mobile-first design system (360px+, print CSS)
├── data/
│   └── filings.json            # Unmodified copy of the provided fictional sample file
├── src/
│   ├── config/
│   │   └── settings.js         # Single source of truth: units, thresholds, limits,
│   │                           # required fields, colours, labels, and FILING_TYPE_RULES
│   ├── utils/
│   │   ├── format.js           # Pure Indian money (en-IN, ₹ / L / Cr), date & ratio helpers
│   │   └── dom.js              # Safe DOM creation (textContent only, never innerHTML)
│   ├── data/
│   │   └── sample-filings.js   # Embedded copy of data/filings.json for instant file:// load
│   ├── layers/
│   │   ├── load.js             # Layer 1: size/type checks, JSON parsing, plain-list vs object
│   │   ├── validate.js         # Layer 2: dates, FY checks, unit conversion, duplicates
│   │   ├── analyse.js          # Layer 3: revisions, gaps, 10x swings, loans, board, issues
│   │   └── present.js          # Layer 4b: renders sections in brief's exact order
│   ├── components/
│   │   └── charts.js           # Layer 4a: accessible offline SVG Revenue & Profit/Loss charts
│   └── app.js                  # Thin orchestrator (state, upload/drop/paste, filters, redraw)
├── tests/
│   └── analyse.test.js         # Standalone Node.js test suite (11 tests)
├── README.md
└── TEST_REPORT.md
```

### Adding a new filing type

Add a single entry to `FILING_TYPE_RULES` in `src/config/settings.js` (declaring `category`, `requiredFields`, `moneyFieldsInr` / `unitMoneyFields`, `numericFields`, etc.). Validation, entries search/filtering, and unknown-form checks pick it up automatically without modifying multiple files.

### Changing rules or styling

- **Units & aliases:** `UNITS` in `src/config/settings.js` (`rupees ×1`, `lakhs ×100,000`, `crores ×10,000,000`; unknown/missing units are never converted).
- **Thresholds:** `THRESHOLDS` in `src/config/settings.js` (`revenueSwingFactor: 10`, shareholder jump thresholds, late-filing observation window, revision note regex).
- **Limits:** `LIMITS` in `src/config/settings.js` (`maxFileSizeBytes: 5 MB`, `entriesPageSize: 50`, `issuesPageSize: 30`).
- **Colours & labels:** `PALETTE` and `LABELS` in `src/config/settings.js` (applied to CSS custom properties at startup and referenced directly by SVG charts).

## Key analytical & design decisions

1. **No server or external CDN:** Classic ordered scripts + system font stack + hand-built SVG charts ensure the page works offline, over `file://`, on any free static host, and enforces `connect-src 'none'` via Content-Security-Policy.
2. **Exact duplicate tie-breaking:** After standardising `DD/MM/YYYY` to `YYYY-MM-DD`, exact duplicates are counted once while **both** rows remain visible. When one copy uses ISO `YYYY-MM-DD` and another uses `DD/MM/YYYY`, the ISO copy is chosen as canonical and the non-ISO date format is still flagged under **Items to verify**.
3. **Conflicting IDs vs exact duplicates:** Records sharing an `id` with *different* payloads are never deduplicated; both stay active and raise a high-severity `CONFLICTING_ID` data error.
4. **Revised accounts:** Grouped by FY; prefers explicit revision labels (`note` matching `/revis|restat|amend|corrigend/i` or `revised: true`), then latest filing date. The original filing is retained on the timeline, in the searchable entries list, and as a dashed marker on both charts.
5. **10× revenue swings & rebound outliers:** Any adjacent-year transition with ratio ≥ 10× (either direction) is flagged **Needs checking** and excluded from YoY growth claims. When a middle year (`2023-24`) is flanked by two ≥ 10× swings whose outer neighbours (`2022-23` and `2024-25`) are within < 10×, the middle year carries the bar flag while *both* adjacent transitions are excluded from YoY claims. Transitions across a missing FY (`2019-20 → 2021-22`) are never presented as 1-year YoY growth.
6. **Non-colour loss & issue encoding:** Losses use minus signs (`−`), `(Loss)` labels, downward triangles (`▼`), and diagonal SVG hatching below the zero baseline. Gaps use dashed boxes and explicit `"No filing"` text. Findings use distinct symbols and text badges alongside severity labels.
7. **Display unit default (`₹ Lakh`):** Defaults to `₹ Lakh` so CA verification figures (`18.4`, `96.4`, `214.7`, `198.3`, `412.9`, `638`, `8.91`, `1,124.6`) match directly on load, while the headline uses natural Indian shorthand (`₹11.25 Cr`, `₹1.02 Cr`) and users can toggle `₹ Lakh`, `₹ Crore`, `Auto (₹ / L / Cr)`, or `Exact ₹`.
8. **FY placement for undated corporate filings:** Filings with `financial_year: null` (`Incorporation`, `Share allotment`, `Loan registered`, `Loan repaid`, director changes) remain `null` in the raw record and entries table, and are placed into their April–March FY timeline bucket using their filing date (labelled `"placed by filing date"`).

## Security & privacy

- **Text-only DOM insertion:** Every file-derived value is inserted using `textContent` / `createTextNode` (never `innerHTML`).
- **CSP:** `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'none'; object-src 'none'; base-uri 'none';">` blocks network exfiltration, inline scripts, and external embeds.
- **Immutability:** Source JSON objects are cloned before validation; raw values are never edited, deleted, estimated, or auto-corrected.

## Known limits

- **Client-side file limit:** Files above 5 MB are refused cleanly to protect browser memory.
- **Parts B and C not included:** Per request, only Part A (static web page) was built. Excel (pandas/openpyxl) and Power BI deliverables are excluded.
- **Chart width at very high year counts:** Datasets spanning more than 14 financial years enable horizontal scrolling *inside* the chart card (the page itself stays overflow-free at 360px).
- **Single-company scope per upload:** The tool analyses one company file at a time; multi-company JSON merges are not split automatically.
