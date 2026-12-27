/*
 * Layer 4b: PRESENT
 * Visual system matched to the FileSure aesthetic (crisp white surface, lavender-peach
 * plus-grid aurora hero, purple CTAs, custom purple radio command bar, outline secondary buttons).
 *
 * Section order (preserved per brief):
 * 1. Plain-language headline
 * 2. Key numbers
 * 3. Revenue and profit charts
 * 4. Year-by-year timeline
 * 5. Problems and how they were handled
 * 6. Searchable list of all entries
 *
 * Security rule: ALL file-derived text is inserted via textContent (never innerHTML).
 */
(function initPresentLayer(globalObj) {
  'use strict';

  const SETTINGS = globalObj.FilingsStory.SETTINGS;
  const FORMAT = globalObj.FilingsStory.FORMAT;
  const CHARTS = globalObj.FilingsStory.CHARTS;
  const { el, svgEl, clear, createBadge } = globalObj.FilingsStory.DOM;

  function applyPaletteToRoot() {
    const root = document.documentElement;
    const map = {
      '--bg-canvas': SETTINGS.palette.bgCanvas,
      '--bg-surface': SETTINGS.palette.bgSurface,
      '--bg-subtle': SETTINGS.palette.bgSubtle,
      '--border-subtle': SETTINGS.palette.borderSubtle,
      '--border-strong': SETTINGS.palette.borderStrong,
      '--ink-primary': SETTINGS.palette.inkPrimary,
      '--ink-secondary': SETTINGS.palette.inkSecondary,
      '--ink-muted': SETTINGS.palette.inkMuted,
      '--brand-primary': SETTINGS.palette.brandPrimary,
      '--brand-accent': SETTINGS.palette.brandAccent,
      '--brand-primary-hover': SETTINGS.palette.brandPrimaryHover,
      '--brand-soft': SETTINGS.palette.brandSoft,
      '--brand-border': SETTINGS.palette.brandBorder,
      '--accent-profit': SETTINGS.palette.accentProfit,
      '--accent-profit-soft': SETTINGS.palette.accentProfitSoft,
      '--accent-loss': SETTINGS.palette.accentLoss,
      '--accent-loss-soft': SETTINGS.palette.accentLossSoft,
      '--accent-verify': SETTINGS.palette.accentVerify,
      '--accent-verify-soft': SETTINGS.palette.accentVerifySoft,
      '--accent-gap': SETTINGS.palette.accentGap,
      '--accent-gap-soft': SETTINGS.palette.accentGapSoft,
      '--accent-change': SETTINGS.palette.accentChange,
      '--accent-change-soft': SETTINGS.palette.accentChangeSoft,
    };
    Object.keys(map).forEach((varName) => {
      root.style.setProperty(varName, map[varName]);
    });
  }

  /* Geometric purple mosaic logo mark inspired by the FileSure header */
  function createBrandLogoMark() {
    return svgEl(
      'svg',
      {
        className: 'brand-glyph',
        width: 24,
        height: 24,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': 'true',
      },
      [
        svgEl('rect', { x: 2, y: 2, width: 5, height: 5, rx: 1, fill: SETTINGS.palette.brandAccent }),
        svgEl('rect', { x: 9.5, y: 2, width: 5, height: 5, rx: 1, fill: SETTINGS.palette.brandPrimary }),
        svgEl('rect', { x: 17, y: 2, width: 5, height: 5, rx: 1, fill: '#B57ACD' }),
        svgEl('rect', { x: 2, y: 9.5, width: 5, height: 5, rx: 1, fill: SETTINGS.palette.brandPrimary }),
        svgEl('rect', { x: 9.5, y: 9.5, width: 5, height: 5, rx: 1, fill: '#C998DC' }),
        svgEl('rect', { x: 17, y: 9.5, width: 5, height: 5, rx: 1, fill: SETTINGS.palette.brandAccent }),
        svgEl('rect', { x: 2, y: 17, width: 5, height: 5, rx: 1, fill: '#B57ACD' }),
        svgEl('rect', { x: 17, y: 17, width: 5, height: 5, rx: 1, fill: SETTINGS.palette.brandPrimary }),
      ]
    );
  }

  function createSearchIcon() {
    return svgEl(
      'svg',
      {
        className: 'search-icon',
        width: 18,
        height: 18,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
      },
      [
        svgEl('circle', { cx: 11, cy: 11, r: 7 }),
        svgEl('path', { d: 'm20 20-3.5-3.5' }),
      ]
    );
  }

  function createPrinterIcon() {
    return svgEl(
      'svg',
      {
        width: 15,
        height: 15,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
      },
      [
        svgEl('path', { d: 'M6 9V2h12v7' }),
        svgEl('path', { d: 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2' }),
        svgEl('rect', { x: 6, y: 14, width: 12, height: 8 }),
      ]
    );
  }

  function createSwitchIcon() {
    return svgEl(
      'svg',
      {
        width: 14,
        height: 14,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': 2,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        'aria-hidden': 'true',
      },
      [
        svgEl('path', { d: 'm17 2 4 4-4 4' }),
        svgEl('path', { d: 'M3 11v-1a4 4 0 0 1 4-4h14' }),
        svgEl('path', { d: 'm7 22-4-4 4-4' }),
        svgEl('path', { d: 'M21 13v1a4 4 0 0 1-4 4H3' }),
      ]
    );
  }

  function renderHeader(root, analysis, state, callbacks) {
    clear(root);

    const isSample = Boolean(analysis && analysis.isSample);

    const brand = el('a', { href: '#top', className: 'brand-group', 'aria-label': 'FileSure Filings Story home' }, [
      createBrandLogoMark(),
      el('span', { className: 'brand-wordmark', text: SETTINGS.labels.appTitle }),
    ]);

    const nav = el('nav', { className: 'header-nav', 'aria-label': 'Page sections' }, [
      el('a', { href: '#kpi-section', className: 'nav-link', text: 'Numbers' }),
      el('a', { href: '#charts-section', className: 'nav-link', text: 'Charts' }),
      el('a', { href: '#timeline-section', className: 'nav-link', text: 'Timeline' }),
      el('a', { href: '#problems-section', className: 'nav-link', text: 'Checks' }),
      el('a', { href: '#entries-section', className: 'nav-link', text: 'All entries' }),
    ]);

    const secondaryAction =
      !isSample && state.hasSampleFallback
        ? el('button', {
            type: 'button',
            className: 'btn btn--outline header-btn-secondary',
            onClick: callbacks.onLoadSample,
            text: 'View sample',
          })
        : el(
            'button',
            {
              type: 'button',
              className: 'btn btn--outline header-btn-secondary',
              onClick: callbacks.onPrintReport,
            },
            [createPrinterIcon(), el('span', { text: 'Print report' })]
          );

    const actions = el('div', { className: 'header-actions' }, [
      secondaryAction,
      el('button', {
        type: 'button',
        className: 'btn btn--primary',
        id: 'btn-open-loader',
        'aria-expanded': state.loaderOpen ? 'true' : 'false',
        'aria-controls': 'data-loader-panel',
        onClick: callbacks.onToggleLoader,
        text: state.loaderOpen ? 'Close loader' : 'Load JSON file',
      }),
    ]);

    const inner = el('div', { className: 'container header-inner' }, [brand, nav, actions]);
    root.appendChild(inner);
  }

  function renderBannerMessages(root, loadResult, callbacks, hasActiveAnalysis) {
    clear(root);
    if (!loadResult) return;

    if (!loadResult.ok) {
      root.appendChild(
        el('div', { className: 'alert alert--error', role: 'alert' }, [
          el('div', { className: 'alert-title' }, [
            el('span', { className: 'badge-symbol', 'aria-hidden': 'true', text: '!' }),
            el('span', { text: loadResult.title || 'Could not load file' }),
          ]),
          el('p', { className: 'alert-body', text: loadResult.message }),
          el('p', {
            className: 'alert-hint',
            text: 'Accepted shapes: { "company": "Acme Pvt Ltd", "filings": [ ... ] } or a plain list [ { "id": "...", "form": "...", "filed": "2024-10-30", ... } ].',
          }),
          callbacks && callbacks.onLoadSample && !hasActiveAnalysis
            ? el('div', { className: 'alert-actions' }, [
                el('button', {
                  type: 'button',
                  className: 'btn btn--outline',
                  onClick: callbacks.onLoadSample,
                  text: 'Load sample company',
                }),
              ])
            : null,
        ])
      );
      return;
    }

    (loadResult.warnings || []).forEach((warn) => {
      root.appendChild(
        el('div', { className: 'alert alert--info', role: 'status' }, [
          el('span', { className: 'alert-inline-label', text: 'Note: ' }),
          el('span', { text: warn.message }),
        ])
      );
    });
  }

  function renderEmptyListState(container, loadResult, callbacks) {
    clear(container);
    container.appendChild(
      el('div', { className: 'container' }, [
        el('section', { className: 'card empty-state' }, [
          el('h1', { className: 'empty-title', text: loadResult.title || 'No filings to display' }),
          el('p', { className: 'empty-body', text: loadResult.message }),
          el('div', { className: 'empty-actions' }, [
            el('button', {
              type: 'button',
              className: 'btn btn--primary',
              onClick: callbacks.onOpenLoader,
              text: 'Upload or paste JSON',
            }),
            el('button', {
              type: 'button',
              className: 'btn btn--outline',
              onClick: callbacks.onLoadSample,
              text: 'Load sample company',
            }),
          ]),
        ]),
      ])
    );
  }

  /* Section 1: FileSure-matched centered aurora hero with command bar & purple accent headline */
  function renderHeadline(analysis, state, callbacks) {
    const { story } = analysis;
    const mode = state.displayUnit;

    const metaPills = [];
    metaPills.push(el('span', { className: 'hero-meta-pill', text: 'FY: ' + SETTINGS.financialYear.label }));
    if (analysis.isSample) {
      metaPills.push(el('span', { className: 'hero-meta-pill hero-meta-pill--purple', text: 'Sample data' }));
    }
    if (analysis.note) {
      metaPills.push(el('span', { className: 'hero-meta-pill hero-meta-pill--amber', text: analysis.note }));
    }
    metaPills.push(
      el('span', {
        className: 'hero-meta-pill',
        text:
          analysis.counts.totalRows +
          ' ' +
          FORMAT.pluralize(analysis.counts.totalRows, 'entry', 'entries') +
          ' · ' +
          analysis.counts.uniqueFilings +
          ' unique',
      })
    );

    const headlineEl = el('h1', { id: 'story-heading', className: 'story-headline' }, [
      story.headlinePrefix !== undefined
        ? el('span', { text: story.headlinePrefix })
        : null,
      el('span', {
        className: 'headline-accent',
        text: story.headlineAccent !== undefined ? story.headlineAccent : story.headline,
      }),
    ]);

    // FileSure-inspired rounded command card: purple radio unit selector + quick Search input + purple Search button.
    const radioOptions = SETTINGS.labels.displayUnitOptions.map((opt) =>
      el('label', { className: 'hero-radio-label' }, [
        el('input', {
          type: 'radio',
          name: 'hero-display-unit',
          className: 'hero-radio-input',
          value: opt.key,
          checked: mode === opt.key,
          onChange: () => callbacks.onChangeUnit(opt.key),
        }),
        el('span', { className: 'hero-radio-text', text: opt.label }),
      ])
    );

    const heroSearchInput = el('input', {
      type: 'search',
      id: 'hero-search-input',
      className: 'hero-search-input',
      placeholder: 'Search filing ID, director, lender, FY, or note',
      value: state.entrySearch,
      'aria-label': 'Quick search across all filings',
    });

    const commandForm = el(
      'form',
      {
        className: 'hero-command-card',
        onSubmit: (ev) => {
          ev.preventDefault();
          callbacks.onQuickSearch(heroSearchInput.value);
        },
      },
      [
        el('div', { className: 'hero-command-top' }, [
          el('span', { className: 'hero-command-top-label', text: 'Display unit:' }),
          el('div', { className: 'hero-radio-group', role: 'radiogroup', 'aria-label': 'Select currency display unit' }, radioOptions),
        ]),
        el('div', { className: 'hero-command-bottom' }, [
          createSearchIcon(),
          heroSearchInput,
          el('button', { type: 'submit', className: 'btn btn--primary hero-search-btn', text: 'Search' }),
        ]),
      ]
    );

    // "Try" quick filter pill buttons mirroring the screenshot's Reliance / ANI / Bhavish chips.
    const tryTerms = Array.isArray(story.quickTryTerms) ? story.quickTryTerms : [];
    const tryRow =
      tryTerms.length > 0
        ? el('div', { className: 'hero-try-row' }, [
            el('span', { className: 'hero-try-label', text: 'Try' }),
            el(
              'div',
              { className: 'hero-try-pills' },
              tryTerms.map((item) =>
                el('button', {
                  type: 'button',
                  className: 'try-pill',
                  onClick: () => callbacks.onQuickSearch(item.query),
                  text: item.label,
                })
              )
            ),
          ])
        : null;

    // Helper row mirroring "Not sure what you are looking for? Try advanced search ->  Sign-in needed"
    const helperRow = el('div', { className: 'hero-helper-row' }, [
      createSwitchIcon(),
      el('span', { className: 'hero-helper-text', text: 'Have another company file?' }),
      el('button', {
        type: 'button',
        className: 'hero-helper-link',
        onClick: callbacks.onOpenLoader,
        text: 'Upload or paste JSON →',
      }),
      el('span', { className: 'hero-helper-tag', text: 'Local only · No sign-in' }),
    ]);

    // Iconic centered purple pill CTA mirroring "See it on a real company ↓"
    const pillCta = el('div', { className: 'hero-cta-wrap' }, [
      el('a', { href: '#kpi-section', className: 'btn-pill-cta' }, [
        el('span', { text: 'See the full company story ↓' }),
      ]),
      el('p', {
        className: 'hero-cta-caption',
        text:
          SETTINGS.financialYear.assumptionText +
          (story.callouts.length > 0 ? ' Flagged: ' + story.callouts.join(' · ') + '.' : ''),
      }),
    ]);

    return el('section', { className: 'hero-band', id: 'top', 'aria-labelledby': 'story-heading' }, [
      el('div', { className: 'container hero-container' }, [
        el('div', { className: 'hero-eyebrow-pills' }, metaPills),
        el('div', { className: 'hero-company-kicker', text: analysis.company }),
        headlineEl,
        story.lead ? el('p', { className: 'story-lead', text: story.lead }) : null,
        commandForm,
        tryRow,
        helperRow,
        pillCta,
      ]),
    ]);
  }

  /* Section 2: Key numbers */
  function renderKeyNumbers(analysis, state, callbacks) {
    const { summary } = analysis;
    const mode = state.displayUnit;

    const unitSwitch = el(
      'div',
      { className: 'segmented', role: 'group', 'aria-label': 'Currency display unit' },
      SETTINGS.labels.displayUnitOptions.map((opt) =>
        el('button', {
          type: 'button',
          className: 'segmented-btn' + (mode === opt.key ? ' is-active' : ''),
          'aria-pressed': mode === opt.key ? 'true' : 'false',
          onClick: () => callbacks.onChangeUnit(opt.key),
          text: opt.label,
        })
      )
    );

    const kpis = [];

    const revSub = [];
    if (summary.latestAcctFy) revSub.push('FY ' + summary.latestAcctFy);
    if (summary.latestRevenueInr !== null && mode !== 'auto') {
      revSub.push('≈ ' + FORMAT.formatInr(summary.latestRevenueInr, 'auto'));
    } else if (summary.latestRevenueInr !== null) {
      revSub.push(FORMAT.formatInr(summary.latestRevenueInr, 'lakhs'));
    }
    kpis.push(
      el('article', { className: 'kpi-card' + (summary.latestNeedsChecking ? ' kpi-card--verify' : '') }, [
        el('div', { className: 'kpi-label', text: 'Latest reported revenue' }),
        el('div', {
          className: 'kpi-value tabular',
          text: summary.latestRevenueInr !== null ? FORMAT.formatInr(summary.latestRevenueInr, mode) : '—',
        }),
        el('div', { className: 'kpi-sub', text: revSub.join(' · ') || 'No convertible accounts' }),
        summary.latestNeedsChecking ? createBadge('Needs checking', 'verify', '?') : null,
      ])
    );

    const profClasses = 'kpi-card' + (summary.latestIsLoss ? ' kpi-card--loss' : '');
    const profSub = [];
    if (summary.latestAcctFy) profSub.push('FY ' + summary.latestAcctFy);
    if (summary.latestMarginPct !== null) {
      profSub.push(FORMAT.formatPercent(summary.latestMarginPct, { showPlus: false }) + ' margin');
    }
    if (summary.lossYearsCount > 0) {
      profSub.push(summary.lossYearsCount + ' loss ' + FORMAT.pluralize(summary.lossYearsCount, 'year') + ' in record');
    }
    kpis.push(
      el('article', { className: profClasses }, [
        el('div', { className: 'kpi-label', text: summary.latestIsLoss ? 'Latest reported loss' : 'Latest reported profit' }),
        el('div', {
          className: 'kpi-value tabular' + (summary.latestIsLoss ? ' text-loss' : ''),
          text: summary.latestProfitInr !== null ? FORMAT.formatInr(summary.latestProfitInr, mode) : '—',
        }),
        summary.latestIsLoss ? createBadge('▼ Loss (negative)', 'loss') : null,
        el('div', { className: 'kpi-sub', text: profSub.join(' · ') || 'No convertible accounts' }),
      ])
    );

    let yoyValue = '—';
    let yoySub = 'Needs two consecutive reported years';
    let yoyBadge = null;
    if (summary.latestYoyStatus) {
      if (summary.latestYoyStatus.status === 'valid') {
        yoyValue = FORMAT.formatPercent(summary.latestYoyStatus.pct);
        yoySub = 'FY ' + summary.latestYoyStatus.fromFy + ' → FY ' + summary.latestYoyStatus.toFy;
      } else {
        yoyValue = 'Excluded';
        yoyBadge = createBadge('Needs checking', 'verify', '?');
        const parts = [];
        if (summary.latestYoyStatus.fromFy) {
          parts.push('FY ' + summary.latestYoyStatus.fromFy + '→' + summary.latestYoyStatus.toFy + ': ' + summary.latestYoyStatus.reason);
        }
        if (summary.latestTwoYearContext) {
          parts.push(
            '2-yr ref (FY ' +
              summary.latestTwoYearContext.fromFy +
              '→' +
              summary.latestTwoYearContext.toFy +
              '): ' +
              FORMAT.formatPercent(summary.latestTwoYearContext.pct)
          );
        } else if (summary.lastValidYoy) {
          parts.push('Last valid YoY (' + summary.lastValidYoy.fromFy + '→' + summary.lastValidYoy.toFy + '): ' + FORMAT.formatPercent(summary.lastValidYoy.pct));
        }
        yoySub = parts.join(' · ');
      }
    }
    kpis.push(
      el('article', { className: 'kpi-card' + (yoyBadge ? ' kpi-card--verify' : '') }, [
        el('div', { className: 'kpi-label', text: 'Latest YoY revenue change' }),
        el('div', { className: 'kpi-value tabular', text: yoyValue }),
        yoyBadge,
        el('div', { className: 'kpi-sub', text: yoySub }),
      ])
    );

    const capitalStr =
      summary.totalCapitalInr !== null ? FORMAT.formatInr(summary.totalCapitalInr, mode) : '—';
    const shStr = summary.latestShareholders
      ? summary.latestShareholders.count + ' shareholders (FY ' + summary.latestShareholders.fy + ')'
      : 'No annual return';
    kpis.push(
      el('article', { className: 'kpi-card' }, [
        el('div', { className: 'kpi-label', text: 'Board, shareholders & capital' }),
        el('div', { className: 'kpi-value tabular', text: summary.activeDirectorsCount + ' ' + FORMAT.pluralize(summary.activeDirectorsCount, 'director') }),
        el('div', { className: 'kpi-sub', text: shStr + ' · Equity recorded: ' + capitalStr }),
      ])
    );

    const errCount = summary.issueCounts.data_error;
    const verCount = summary.issueCounts.verify;
    const gapCount = summary.issueCounts.gap;
    kpis.push(
      el('a', { href: '#problems-section', className: 'kpi-card kpi-card--link' }, [
        el('div', { className: 'kpi-label', text: 'Checks & findings' }),
        el('div', {
          className: 'kpi-value kpi-value--compact tabular',
          text: errCount + ' ' + FORMAT.pluralize(errCount, 'error') + ' · ' + verCount + ' verify',
        }),
        el('div', {
          className: 'kpi-sub',
          text:
            gapCount +
            ' ' +
            FORMAT.pluralize(gapCount, 'gap') +
            ' · ' +
            summary.issueCounts.business_change +
            ' notable · Jump to details ↓',
        }),
      ])
    );

    return el('section', { className: 'section container', id: 'kpi-section', 'aria-labelledby': 'kpi-heading' }, [
      el('div', { className: 'section-header' }, [
        el('div', { className: 'section-title-group' }, [
          el('h2', { id: 'kpi-heading', className: 'section-title', text: 'Key numbers' }),
          el('p', {
            className: 'section-subtitle',
            text: 'Converted from reported units (rupees ×1, lakhs ×1,00,000, crores ×1,00,00,000). Unknown units are never converted.',
          }),
        ]),
        unitSwitch,
      ]),
      el('div', { className: 'kpi-grid' }, kpis),
    ]);
  }

  /* Section 3: Revenue and profit charts */
  function renderChartsSection(analysis, state) {
    const revContainer = el('div', { className: 'chart-mount', id: 'revenue-chart-mount' });
    const profContainer = el('div', { className: 'chart-mount', id: 'profit-chart-mount' });

    const legend = el('div', { className: 'chart-legend', 'aria-label': 'Chart legend' }, [
      el('span', { className: 'legend-item' }, [
        el('span', { className: 'legend-swatch legend-swatch--revenue', 'aria-hidden': 'true' }),
        el('span', { text: 'Revenue' }),
      ]),
      el('span', { className: 'legend-item' }, [
        el('span', { className: 'legend-swatch legend-swatch--profit', 'aria-hidden': 'true' }),
        el('span', { text: 'Profit' }),
      ]),
      el('span', { className: 'legend-item' }, [
        el('span', { className: 'legend-swatch legend-swatch--loss', 'aria-hidden': 'true' }),
        el('span', { text: 'Loss (below zero, hatched, ▼)' }),
      ]),
      el('span', { className: 'legend-item' }, [
        el('span', { className: 'legend-swatch legend-swatch--verify', 'aria-hidden': 'true' }),
        el('span', { text: 'Needs checking (≥10× swing)' }),
      ]),
      el('span', { className: 'legend-item' }, [
        el('span', { className: 'legend-swatch legend-swatch--gap', 'aria-hidden': 'true' }),
        el('span', { text: 'Missing year (no filing)' }),
      ]),
      el('span', { className: 'legend-item' }, [
        el('span', { className: 'legend-swatch legend-swatch--orig', 'aria-hidden': 'true' }),
        el('span', { text: '* Original before revision' }),
      ]),
    ]);

    const section = el('section', { className: 'section container', id: 'charts-section', 'aria-labelledby': 'charts-heading' }, [
      el('div', { className: 'section-header' }, [
        el('div', { className: 'section-title-group' }, [
          el('h2', { id: 'charts-heading', className: 'section-title', text: 'Revenue and profit by year' }),
          el('p', {
            className: 'section-subtitle',
            text: 'Hover, tap, or tab to any bar for exact figures, filing IDs, and revision comparisons.',
          }),
        ]),
      ]),
      legend,
      el('div', { className: 'charts-grid' }, [
        el('article', { className: 'card chart-card' }, [
          el('div', { className: 'chart-card-head' }, [
            el('h3', { className: 'chart-title', text: 'Annual revenue' }),
            el('span', { className: 'chart-unit-tag', text: FORMAT.unitHeaderSuffix(state.displayUnit === 'auto' ? 'lakhs' : state.displayUnit) }),
          ]),
          revContainer,
        ]),
        el('article', { className: 'card chart-card' }, [
          el('div', { className: 'chart-card-head' }, [
            el('h3', { className: 'chart-title', text: 'Profit and loss' }),
            el('span', { className: 'chart-unit-tag', text: FORMAT.unitHeaderSuffix(state.displayUnit === 'auto' ? 'lakhs' : state.displayUnit) }),
          ]),
          profContainer,
        ]),
      ]),
    ]);

    section._drawCharts = () => {
      CHARTS.buildRevenueChart(revContainer, analysis.years, state.displayUnit, 'rev-chart');
      CHARTS.buildProfitChart(profContainer, analysis.years, state.displayUnit, 'prof-chart');
    };
    return section;
  }

  function describeEvent(rec, mode) {
    const raw = rec.raw || {};
    const cat = rec.rule ? rec.rule.category : null;
    if (cat === 'incorporation') {
      const dirs = Array.isArray(raw.directors) ? raw.directors.join(', ') : '—';
      const cap =
        typeof rec.convertedInr.capital_inr === 'number'
          ? FORMAT.formatInr(rec.convertedInr.capital_inr, mode)
          : '—';
      return 'Company incorporated with directors ' + dirs + ' and capital ' + cap;
    }
    if (cat === 'share_allotment' || cat === 'equity') {
      const shares = typeof raw.shares === 'number' ? FORMAT.formatNumberIndian(raw.shares, 0, true) + ' shares' : 'Shares allotted';
      const raised =
        typeof rec.convertedInr.raised_inr === 'number'
          ? FORMAT.formatInr(rec.convertedInr.raised_inr, mode)
          : '—';
      const price =
        typeof raw.shares === 'number' && raw.shares > 0 && typeof rec.convertedInr.raised_inr === 'number'
          ? ' (₹' + FORMAT.formatNumberIndian(rec.convertedInr.raised_inr / raw.shares, 2, true) + '/share)'
          : '';
      return 'Share allotment: ' + shares + ' raising ' + raised + price;
    }
    if (cat === 'loan_open') {
      const amt =
        typeof rec.convertedInr.amount_inr === 'number'
          ? FORMAT.formatInr(rec.convertedInr.amount_inr, mode)
          : '—';
      return 'Loan registered: ' + (raw.lender || 'Lender') + ' · ' + amt;
    }
    if (cat === 'loan_repaid') {
      const amt =
        typeof rec.convertedInr.amount_inr === 'number'
          ? FORMAT.formatInr(rec.convertedInr.amount_inr, mode)
          : '—';
      return 'Loan repaid: ' + (raw.lender || 'Lender') + ' · ' + amt;
    }
    if (cat === 'director_join') {
      return 'Director joined: ' + (raw.name || '—');
    }
    if (cat === 'director_leave') {
      return 'Director left: ' + (raw.name || '—');
    }
    if (cat === 'annual_return') {
      return 'Annual return: ' + (typeof raw.shareholders === 'number' ? raw.shareholders + ' shareholders' : 'Shareholders not stated');
    }
    return (rec.form || 'Filing') + (raw.note ? ' — ' + raw.note : '');
  }

  function renderGovernanceRibbon(analysis, mode) {
    const dirItems = analysis.directors.directors.map((d) =>
      el('div', { className: 'mini-list-row' }, [
        el('div', { className: 'mini-list-main' }, [
          el('strong', { text: d.name }),
          el('span', {
            className: 'mini-list-meta',
            text:
              (d.joinedDate ? 'From ' + FORMAT.formatIsoDate(d.joinedDate) : 'Start date unknown') +
              (d.leftDate ? ' · Left ' + FORMAT.formatIsoDate(d.leftDate) : ''),
          }),
        ]),
        createBadge(d.active ? 'Active' : 'Former', d.active ? 'profit' : 'neutral'),
      ])
    );

    const loanItems = analysis.loans.map((l) => {
      let badge;
      if (l.repaidBeforeRegistered) badge = createBadge('Date order error', 'error', '!');
      else if (l.status === 'amount_mismatch') badge = createBadge('Amount mismatch', 'verify', '?');
      else if (l.status === 'unmatched_repayment') badge = createBadge('Unmatched', 'verify', '?');
      else if (l.status === 'repaid') badge = createBadge('Repaid', 'profit');
      else badge = createBadge('Open', 'change');

      return el('div', { className: 'mini-list-row' }, [
        el('div', { className: 'mini-list-main' }, [
          el('strong', {
            text:
              l.lender +
              ' · ' +
              FORMAT.formatInr(l.registeredAmountInr !== null ? l.registeredAmountInr : l.repaidAmountInr, mode),
          }),
          el('span', {
            className: 'mini-list-meta',
            text:
              (l.registeredDate ? 'Registered ' + FORMAT.formatIsoDate(l.registeredDate) : 'No registration filing') +
              (l.repaidDate ? ' · Repaid ' + FORMAT.formatIsoDate(l.repaidDate) : '') +
              (l.repaidBeforeRegistered ? ' (' + Math.abs(l.diffDays) + ' days before registration!)' : ''),
          }),
        ]),
        badge,
      ]);
    });

    if (dirItems.length === 0 && loanItems.length === 0) return null;

    return el('div', { className: 'context-grid' }, [
      dirItems.length > 0
        ? el('div', { className: 'card mini-card' }, [
            el('h3', { className: 'mini-card-title', text: 'Directors on record' }),
            el('div', { className: 'mini-list' }, dirItems),
          ])
        : null,
      loanItems.length > 0
        ? el('div', { className: 'card mini-card' }, [
            el('h3', { className: 'mini-card-title', text: 'Loans & repayments' }),
            el('div', { className: 'mini-list' }, loanItems),
          ])
        : null,
    ]);
  }

  /* Section 4: Year-by-year timeline */
  function renderTimelineSection(analysis, state) {
    const mode = state.displayUnit;
    const yearsDesc = analysis.years.slice().reverse();

    const cards = yearsDesc.map((yr) => {
      const classes = ['timeline-year'];
      if (yr.isMissingAccounts) classes.push('timeline-year--gap');
      else if (yr.revenueNeedsChecking) classes.push('timeline-year--verify');
      else if (yr.isLoss) classes.push('timeline-year--loss');

      const badges = [];
      if (yr.isMissingAccounts) badges.push(createBadge('Accounts missing (gap)', 'gap', '◌'));
      if (yr.isRevised) badges.push(createBadge(yr.explicitRevision ? 'Revised' : 'Multiple filings', 'verify', '*'));
      if (yr.revenueNeedsChecking) badges.push(createBadge('Needs checking', 'verify', '?'));
      if (yr.isLoss) badges.push(createBadge('▼ Loss', 'loss'));
      if (yr.isMissingAnnualReturn) badges.push(createBadge('No annual return', 'gap'));
      else if (yr.shareholders !== null) badges.push(createBadge(yr.shareholders + ' shareholders', 'neutral'));

      const finCells = [];
      if (yr.hasAccounts) {
        finCells.push(
          el('div', { className: 'ty-metric' }, [
            el('span', { className: 'ty-metric-label', text: 'Revenue' }),
            el('span', {
              className: 'ty-metric-val tabular',
              text: yr.revenueInr !== null ? FORMAT.formatInr(yr.revenueInr, mode) : String(yr.activeRecord.raw.revenue) + ' (unconverted)',
            }),
            yr.isRevised && yr.originalRevenueInr !== null
              ? el('span', { className: 'ty-metric-note', text: 'Revised from ' + FORMAT.formatInr(yr.originalRevenueInr, mode) })
              : null,
          ])
        );
        finCells.push(
          el('div', { className: 'ty-metric' }, [
            el('span', { className: 'ty-metric-label', text: yr.isLoss ? 'Loss' : 'Profit' }),
            el('span', {
              className: 'ty-metric-val tabular' + (yr.isLoss ? ' text-loss' : ''),
              text: yr.profitInr !== null ? FORMAT.formatInr(yr.profitInr, mode, { tagLoss: true }) : String(yr.activeRecord.raw.profit) + ' (unconverted)',
            }),
            yr.isRevised && yr.originalProfitInr !== null
              ? el('span', { className: 'ty-metric-note', text: 'Revised from ' + FORMAT.formatInr(yr.originalProfitInr, mode) })
              : yr.marginPct !== null
              ? el('span', { className: 'ty-metric-note', text: FORMAT.formatPercent(yr.marginPct, { showPlus: false }) + ' margin' })
              : null,
          ])
        );
        finCells.push(
          el('div', { className: 'ty-metric' }, [
            el('span', { className: 'ty-metric-label', text: 'YoY change' }),
            el('span', {
              className: 'ty-metric-val tabular' + (yr.yoyExcludedReason ? ' text-verify' : ''),
              text: yr.yoyChangePct !== null ? FORMAT.formatPercent(yr.yoyChangePct) : yr.yoyExcludedReason ? 'Excluded' : 'First year',
            }),
            yr.yoyExcludedReason
              ? el('span', { className: 'ty-metric-note', text: yr.yoyExcludedReason })
              : yr.priorReportedFy
              ? el('span', { className: 'ty-metric-note', text: 'vs FY ' + yr.priorReportedFy })
              : null,
          ])
        );
      } else if (yr.isMissingAccounts) {
        finCells.push(
          el('div', { className: 'ty-gap-note' }, [
            el('strong', { text: 'No Accounts filed for FY ' + yr.fy + '. ' }),
            el('span', { text: 'Shown as an open gap — no revenue or profit was estimated.' }),
          ])
        );
      }

      const corporateEvents = yr.events.filter((e) => !e.rule || e.rule.category !== 'accounts');
      const eventNodes = corporateEvents.map((rec) => {
        const isLoanErr = analysis.loans.some((l) => l.repaidBeforeRegistered && l.repaidRecord === rec);
        const eventBadges = [];
        if (isLoanErr) eventBadges.push(createBadge('Before registration!', 'error', '!'));
        if (rec.dateInfo && rec.dateInfo.flagged) eventBadges.push(createBadge('DD/MM/YYYY date', 'verify'));
        if (rec.fySource === 'derived_from_filed_date') {
          eventBadges.push(el('span', { className: 'event-fy-hint', text: 'placed by filing date' }));
        }
        return el('li', { className: 'ty-event' + (isLoanErr ? ' ty-event--error' : '') }, [
          el('span', { className: 'ty-event-date tabular', text: FORMAT.formatIsoDate(rec.filedIso) }),
          el('div', { className: 'ty-event-body' }, [
            el('span', { text: describeEvent(rec, mode) }),
            el('span', { className: 'ty-event-id', text: ' [' + (rec.id || 'row #' + rec.rowNumber) + ']' }),
            eventBadges.length > 0 ? el('span', { className: 'ty-event-badges' }, eventBadges) : null,
          ]),
        ]);
      });

      const revisionNoteNode =
        yr.isRevised && yr.revisionNote
          ? el('div', { className: 'ty-revision-box' }, [
              el('strong', { text: 'Original retained: ' }),
              el('span', {
                text:
                  (yr.revisionNote.previous.id || 'row #' + yr.revisionNote.previous.rowNumber) +
                  ' (filed ' +
                  FORMAT.formatIsoDate(yr.revisionNote.previous.filedIso) +
                  ') reported revenue ' +
                  FORMAT.formatInr(yr.originalRevenueInr, mode) +
                  ' and profit ' +
                  FORMAT.formatInr(yr.originalProfitInr, mode) +
                  '. Latest view uses ' +
                  (yr.activeRecord.id || 'row #' + yr.activeRecord.rowNumber) +
                  ' (filed ' +
                  FORMAT.formatIsoDate(yr.activeRecord.filedIso) +
                  (yr.activeRecord.raw.note ? ', "' + yr.activeRecord.raw.note + '"' : '') +
                  ').',
              }),
            ])
          : null;

      const dupeNoteNode =
        yr.activeRecord && yr.activeRecord.duplicateRows && yr.activeRecord.duplicateRows.length > 0
          ? el('div', { className: 'ty-revision-box ty-revision-box--neutral' }, [
              el('strong', { text: 'Duplicate counted once: ' }),
              el('span', {
                text:
                  (yr.activeRecord.id || 'This filing') +
                  ' appears ' +
                  (yr.activeRecord.duplicateRows.length + 1) +
                  ' times in the source file after standardising dates. Both rows remain in the searchable list below.',
              }),
            ])
          : null;

      return el('article', { className: classes.join(' ') }, [
        el('div', { className: 'ty-head' }, [
          el('div', { className: 'ty-year-label' }, [
            el('h3', { className: 'ty-fy', text: 'FY ' + yr.fy }),
            el('span', { className: 'ty-span', text: 'Apr ' + yr.fy.slice(0, 4) + ' – Mar 20' + yr.fy.slice(5) }),
          ]),
          el('div', { className: 'ty-badges' }, badges),
        ]),
        finCells.length > 0 ? el('div', { className: 'ty-metrics' }, finCells) : null,
        yr.revenueCheckDetail ? el('p', { className: 'ty-check-detail', text: yr.revenueCheckDetail }) : null,
        revisionNoteNode,
        dupeNoteNode,
        eventNodes.length > 0 ? el('ul', { className: 'ty-events' }, eventNodes) : null,
      ]);
    });

    const ribbon = renderGovernanceRibbon(analysis, mode);

    return el('section', { className: 'section container', id: 'timeline-section', 'aria-labelledby': 'timeline-heading' }, [
      el('div', { className: 'section-header' }, [
        el('div', { className: 'section-title-group' }, [
          el('h2', { id: 'timeline-heading', className: 'section-title', text: 'Year-by-year timeline' }),
          el('p', {
            className: 'section-subtitle',
            text: 'Newest financial year first. Accounts stay in their reported April–March FY; undated corporate filings are placed by filing date.',
          }),
        ]),
      ]),
      ribbon,
      el('div', { className: 'timeline-list' }, cards),
    ]);
  }

  /* Section 5: Problems and how they were handled */
  function renderProblemsSection(analysis, state, callbacks) {
    const counts = analysis.summary.issueCounts;
    const catFilter = state.issueCategory;
    const sevFilter = state.issueSeverity;

    const categoryTabs = [
      { key: 'all', label: 'All', count: counts.total },
      { key: 'data_error', label: 'Data errors', count: counts.data_error },
      { key: 'verify', label: 'To verify', count: counts.verify },
      { key: 'gap', label: 'Gaps', count: counts.gap },
      { key: 'business_change', label: 'Business changes', count: counts.business_change },
    ].map((tab) =>
      el(
        'button',
        {
          type: 'button',
          className: 'filter-chip' + (catFilter === tab.key ? ' is-active' : ''),
          'aria-pressed': catFilter === tab.key ? 'true' : 'false',
          onClick: () => callbacks.onChangeIssueCategory(tab.key),
        },
        [el('span', { text: tab.label }), el('span', { className: 'chip-count tabular', text: String(tab.count) })]
      )
    );

    const sevSelect = el(
      'select',
      {
        className: 'input-control',
        id: 'issue-severity-filter',
        'aria-label': 'Filter issues by severity',
        onChange: (ev) => callbacks.onChangeIssueSeverity(ev.target.value),
      },
      [
        el('option', { value: 'all', text: 'All severities', selected: sevFilter === 'all' }),
        el('option', { value: 'high', text: 'High severity only', selected: sevFilter === 'high' }),
        el('option', { value: 'medium', text: 'Medium severity', selected: sevFilter === 'medium' }),
        el('option', { value: 'low', text: 'Low severity', selected: sevFilter === 'low' }),
        el('option', { value: 'info', text: 'Info only', selected: sevFilter === 'info' }),
      ]
    );

    const filtered = analysis.issues.filter((iss) => {
      if (catFilter !== 'all' && iss.category !== catFilter) return false;
      if (sevFilter !== 'all' && iss.severity !== sevFilter) return false;
      return true;
    });

    const visibleIssues = filtered.slice(0, state.issuesVisibleCount);
    const hasMore = filtered.length > visibleIssues.length;

    const cards =
      visibleIssues.length > 0
        ? visibleIssues.map((iss) => {
            const catMeta = SETTINGS.issueCategories[iss.category];
            const sevMeta = SETTINGS.severities[iss.severity];
            const catVariant =
              iss.category === 'data_error'
                ? 'error'
                : iss.category === 'verify'
                ? 'verify'
                : iss.category === 'gap'
                ? 'gap'
                : 'change';
            const sevVariant =
              iss.severity === 'high'
                ? 'sev-high'
                : iss.severity === 'medium'
                ? 'sev-medium'
                : iss.severity === 'low'
                ? 'sev-low'
                : 'sev-info';

            const refs = [];
            if (iss.relatedIds.length > 0) refs.push('IDs: ' + iss.relatedIds.join(', '));
            if (iss.relatedYears.length > 0) refs.push('FY: ' + iss.relatedYears.join(', '));

            return el('article', { className: 'card issue-card issue-card--' + catVariant }, [
              el('div', { className: 'issue-head' }, [
                el('div', { className: 'issue-badges' }, [
                  createBadge(catMeta.label, catVariant, catMeta.symbol),
                  createBadge('Severity: ' + sevMeta.label, sevVariant, sevMeta.symbol),
                ]),
                refs.length > 0 ? el('span', { className: 'issue-refs', text: refs.join(' · ') }) : null,
              ]),
              el('h3', { className: 'issue-title', text: iss.title }),
              el('dl', { className: 'issue-grid' }, [
                el('div', { className: 'issue-field' }, [el('dt', { text: 'What was found' }), el('dd', { text: iss.whatFound })]),
                el('div', { className: 'issue-field' }, [el('dt', { text: 'What was done' }), el('dd', { text: iss.whatDone })]),
                el('div', { className: 'issue-field' }, [el('dt', { text: 'What to verify' }), el('dd', { text: iss.whatToVerify })]),
              ]),
            ]);
          })
        : [
            el('div', {
              className: 'card empty-inline',
              text:
                analysis.issues.length === 0
                  ? 'No data errors, verification items, gaps, or unusual changes were detected.'
                  : 'No findings match the selected category and severity filters.',
            }),
          ];

    return el('section', { className: 'section container', id: 'problems-section', 'aria-labelledby': 'problems-heading' }, [
      el('div', { className: 'section-header' }, [
        el('div', { className: 'section-title-group' }, [
          el('h2', { id: 'problems-heading', className: 'section-title', text: 'Problems and how they were handled' }),
          el('p', {
            className: 'section-subtitle',
            text: 'Data errors, items to verify, gaps, and valid business changes are kept strictly separate. Source figures are never altered.',
          }),
        ]),
        el('div', { className: 'filter-select-wrap' }, [
          el('label', { className: 'sr-only', for: 'issue-severity-filter', text: 'Severity filter' }),
          sevSelect,
        ]),
      ]),
      el('div', { className: 'chip-row', role: 'group', 'aria-label': 'Finding category filters' }, categoryTabs),
      el('div', { className: 'issues-list' }, cards),
      hasMore
        ? el('div', { className: 'load-more-wrap' }, [
            el('button', {
              type: 'button',
              className: 'btn btn--outline',
              onClick: callbacks.onShowMoreIssues,
              text: 'Show more findings (' + (filtered.length - visibleIssues.length) + ' remaining)',
            }),
          ])
        : null,
    ]);
  }

  /* Section 6: Searchable, paginated list of all entries */
  function filterRecords(records, state) {
    const q = state.entrySearch.trim().toLowerCase();
    return records.filter((rec) => {
      if (state.entryForm !== 'all' && (rec.canonicalForm || 'Unknown') !== state.entryForm) return false;
      if (state.entryFy !== 'all') {
        const fyKey = rec.reportedFinancialYear || rec.financialYear || 'none';
        if (fyKey !== state.entryFy) return false;
      }
      if (state.entryStatus === 'flagged') {
        const hasFlag = rec.flags.length > 0 || rec.isDuplicate || rec.needsChecking || rec.revisionStatus !== null;
        if (!hasFlag) return false;
      } else if (state.entryStatus === 'duplicate' && !rec.isDuplicate && (!rec.duplicateRows || rec.duplicateRows.length === 0)) {
        return false;
      } else if (
        state.entryStatus === 'revised' &&
        rec.revisionStatus !== 'revised' &&
        rec.revisionStatus !== 'original' &&
        rec.revisionStatus !== 'latest_unlabelled'
      ) {
        return false;
      } else if (state.entryStatus === 'error' && !rec.flags.some((f) => f.category === 'data_error')) {
        return false;
      }

      if (q) {
        const hay = [
          rec.id || '',
          rec.form || '',
          rec.filedRaw || '',
          rec.filedIso || '',
          rec.reportedFinancialYear || '',
          rec.financialYear || '',
          rec.raw ? JSON.stringify(rec.raw) : '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function sortRecords(records, sortKey) {
    const list = records.slice();
    list.sort((a, b) => {
      if (sortKey === 'row_asc') return a.rowNumber - b.rowNumber;
      if (sortKey === 'id_asc') return (a.id || 'zzz').localeCompare(b.id || 'zzz');
      if (sortKey === 'date_desc') {
        if (a.filedIso && b.filedIso && a.filedIso !== b.filedIso) return b.filedIso.localeCompare(a.filedIso);
        if (a.filedIso && !b.filedIso) return -1;
        if (!a.filedIso && b.filedIso) return 1;
        return a.rowNumber - b.rowNumber;
      }
      if (a.filedIso && b.filedIso && a.filedIso !== b.filedIso) return a.filedIso.localeCompare(b.filedIso);
      if (a.filedIso && !b.filedIso) return -1;
      if (!a.filedIso && b.filedIso) return 1;
      return a.rowNumber - b.rowNumber;
    });
    return list;
  }

  function buildRecordStatusBadges(rec) {
    const badges = [];
    if (rec.isMalformed) badges.push(createBadge('Bad row', 'error', '!'));
    if (rec.isDuplicate) badges.push(createBadge('Duplicate', 'error', '⧉'));
    else if (rec.duplicateRows && rec.duplicateRows.length > 0) badges.push(createBadge('Has duplicate', 'verify'));
    if (rec.hasConflictingId) badges.push(createBadge('ID conflict', 'error', '!'));
    if (rec.revisionStatus === 'revised') badges.push(createBadge('Revised', 'verify', '*'));
    if (rec.revisionStatus === 'original') badges.push(createBadge('Original', 'neutral'));
    if (rec.revisionStatus === 'latest_unlabelled') badges.push(createBadge('Latest', 'verify'));
    if (rec.needsChecking) badges.push(createBadge('Needs checking', 'verify', '?'));
    if (rec.dateInfo && rec.dateInfo.flagged) badges.push(createBadge('DD/MM/YYYY', 'verify'));
    if (rec.flags.some((f) => f.code === 'UNKNOWN_UNIT' || f.code === 'MISSING_UNIT')) {
      badges.push(createBadge('No unit', 'verify', '?'));
    }
    if (rec.flags.some((f) => f.code === 'UNKNOWN_FORM')) badges.push(createBadge('Unknown form', 'neutral'));
    if (rec.convertedInr && typeof rec.convertedInr.profit === 'number' && rec.convertedInr.profit < 0) {
      badges.push(createBadge('▼ Loss', 'loss'));
    }
    return badges;
  }

  function summarizeEntryValue(rec, mode) {
    if (rec.isMalformed) return 'Unreadable record';
    const cat = rec.rule ? rec.rule.category : null;
    if (cat === 'accounts') {
      const rev =
        rec.convertedInr.revenue !== null && rec.convertedInr.revenue !== undefined
          ? FORMAT.formatInr(rec.convertedInr.revenue, mode)
          : String(rec.raw.revenue !== undefined ? rec.raw.revenue : '—') + ' (raw)';
      const prof =
        rec.convertedInr.profit !== null && rec.convertedInr.profit !== undefined
          ? FORMAT.formatInr(rec.convertedInr.profit, mode, { tagLoss: true })
          : String(rec.raw.profit !== undefined ? rec.raw.profit : '—') + ' (raw)';
      return 'Rev: ' + rev + ' · Profit: ' + prof;
    }
    if (cat === 'annual_return') return rec.raw.shareholders !== undefined ? rec.raw.shareholders + ' shareholders' : '—';
    if (cat === 'incorporation') {
      return (
        'Capital ' +
        FORMAT.formatInr(rec.convertedInr.capital_inr, mode) +
        (Array.isArray(rec.raw.directors) ? ' · ' + rec.raw.directors.join(', ') : '')
      );
    }
    if (cat === 'equity') {
      return (
        (rec.raw.shares !== undefined ? FORMAT.formatNumberIndian(rec.raw.shares, 0, true) + ' shares · ' : '') +
        'Raised ' +
        FORMAT.formatInr(rec.convertedInr.raised_inr, mode)
      );
    }
    if (cat === 'loan_open' || cat === 'loan_repaid') {
      return (rec.raw.lender || 'Lender') + ' · ' + FORMAT.formatInr(rec.convertedInr.amount_inr, mode);
    }
    if (cat === 'director_join' || cat === 'director_leave') return rec.raw.name || '—';
    return rec.raw && rec.raw.note ? String(rec.raw.note) : 'See raw fields';
  }

  function renderEntriesResults(container, analysis, state, callbacks) {
    clear(container);
    const filtered = sortRecords(filterRecords(analysis.records, state), state.entrySort);
    const pageSize = SETTINGS.limits.entriesPageSize;
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    const currentPage = Math.min(Math.max(1, state.entryPage), totalPages);
    const startIdx = (currentPage - 1) * pageSize;
    const pageRows = filtered.slice(startIdx, startIdx + pageSize);

    const countRow = el('div', { className: 'entries-meta-row' }, [
      el('span', {
        className: 'entries-count tabular',
        text:
          'Showing ' +
          (pageRows.length === 0 ? 0 : startIdx + 1) +
          '–' +
          (startIdx + pageRows.length) +
          ' of ' +
          filtered.length +
          ' ' +
          FORMAT.pluralize(filtered.length, 'entry', 'entries') +
          (filtered.length !== analysis.records.length ? ' (filtered from ' + analysis.records.length + ')' : ''),
      }),
      state.entrySearch || state.entryForm !== 'all' || state.entryFy !== 'all' || state.entryStatus !== 'all'
        ? el('button', { type: 'button', className: 'btn-link', onClick: callbacks.onResetEntryFilters, text: 'Clear filters' })
        : null,
    ]);

    container.appendChild(countRow);

    if (pageRows.length === 0) {
      container.appendChild(el('div', { className: 'card empty-inline', text: 'No filings match your search or filters.' }));
      return;
    }

    const listWrap = el('div', { className: 'entries-table-wrap card' });
    const headerRow = el('div', { className: 'entry-row entry-row--head', 'aria-hidden': 'true' }, [
      el('span', { text: 'Row / ID' }),
      el('span', { text: 'Form' }),
      el('span', { text: 'Filed date' }),
      el('span', { text: 'FY' }),
      el('span', { text: 'Summary (reported values preserved)' }),
      el('span', { text: 'Status' }),
    ]);
    listWrap.appendChild(headerRow);

    pageRows.forEach((rec) => {
      const isExpanded = state.expandedRowKeys.has(rec.displayKey);
      const badges = buildRecordStatusBadges(rec);
      const rowClasses = ['entry-item'];
      if (rec.isDuplicate) rowClasses.push('entry-item--duplicate');
      if (rec.isMalformed) rowClasses.push('entry-item--error');

      const summaryBtn = el(
        'button',
        {
          type: 'button',
          className: 'entry-row entry-row--btn',
          'aria-expanded': isExpanded ? 'true' : 'false',
          onClick: () => callbacks.onToggleRowExpand(rec.displayKey),
        },
        [
          el('span', { className: 'entry-cell entry-cell--id' }, [
            el('span', { className: 'mobile-label', text: 'ID' }),
            el('span', { className: 'mono', text: rec.id || '—' }),
            el('span', { className: 'entry-rownum', text: '#' + rec.rowNumber }),
          ]),
          el('span', { className: 'entry-cell entry-cell--form' }, [
            el('span', { className: 'mobile-label', text: 'Form' }),
            el('strong', { text: rec.form || 'Missing form' }),
          ]),
          el('span', { className: 'entry-cell entry-cell--date tabular' }, [
            el('span', { className: 'mobile-label', text: 'Filed' }),
            el('span', { text: rec.filedIso ? FORMAT.formatIsoDate(rec.filedIso) : rec.filedRaw || '—' }),
            rec.dateInfo && rec.dateInfo.flagged ? el('span', { className: 'entry-sub', text: 'Raw: ' + rec.filedRaw }) : null,
          ]),
          el('span', { className: 'entry-cell entry-cell--fy tabular' }, [
            el('span', { className: 'mobile-label', text: 'FY' }),
            el('span', { text: rec.reportedFinancialYear || '—' }),
            !rec.reportedFinancialYear && rec.financialYear
              ? el('span', { className: 'entry-sub', text: 'Timeline: ' + rec.financialYear })
              : null,
          ]),
          el('span', { className: 'entry-cell entry-cell--summary' }, [
            el('span', { className: 'mobile-label', text: 'Details' }),
            el('span', { text: summarizeEntryValue(rec, state.displayUnit) }),
          ]),
          el('span', { className: 'entry-cell entry-cell--status' }, [
            badges.length > 0 ? el('span', { className: 'entry-badges' }, badges) : el('span', { className: 'entry-ok', text: 'OK' }),
            el('span', { className: 'entry-chevron', 'aria-hidden': 'true', text: isExpanded ? '▾' : '▸' }),
          ]),
        ]
      );

      const itemNode = el('div', { className: rowClasses.join(' ') }, [summaryBtn]);

      if (isExpanded) {
        const flagItems = rec.flags.map((f) =>
          el('li', { className: 'raw-flag raw-flag--' + (f.category === 'data_error' ? 'error' : 'verify') }, [
            el('strong', { text: f.code + ': ' }),
            el('span', { text: f.message }),
          ])
        );

        itemNode.appendChild(
          el('div', { className: 'entry-detail' }, [
            el('div', { className: 'entry-detail-grid' }, [
              el('div', { className: 'detail-block' }, [
                el('h4', { className: 'detail-heading', text: 'Unmodified source record' }),
                el('pre', { className: 'raw-json mono', text: JSON.stringify(rec.raw, null, 2) }),
              ]),
              el('div', { className: 'detail-block' }, [
                el('h4', { className: 'detail-heading', text: 'Standardised values & flags' }),
                el('dl', { className: 'detail-kv' }, [
                  el('dt', { text: 'Standardised date' }),
                  el('dd', { text: rec.filedIso || 'Could not parse' }),
                  el('dt', { text: 'Reported unit' }),
                  el('dd', { text: rec.unitRaw || 'None / INR fields' }),
                  el('dt', { text: 'FY placement' }),
                  el('dd', {
                    text: rec.reportedFinancialYear
                      ? rec.reportedFinancialYear + ' (reported)'
                      : rec.financialYear
                      ? rec.financialYear + ' (derived from filing date)'
                      : 'None',
                  }),
                  rec.isDuplicate ? el('dt', { text: 'Duplicate of' }) : null,
                  rec.isDuplicate ? el('dd', { text: 'Row #' + rec.duplicateOfRowNumber + ' (counted once)' }) : null,
                  rec.supersededById ? el('dt', { text: 'Superseded by' }) : null,
                  rec.supersededById ? el('dd', { text: rec.supersededById }) : null,
                ]),
                flagItems.length > 0
                  ? el('ul', { className: 'raw-flags-list' }, flagItems)
                  : el('p', { className: 'detail-ok', text: 'No validation flags on this row.' }),
              ]),
            ]),
          ])
        );
      }

      listWrap.appendChild(itemNode);
    });

    container.appendChild(listWrap);

    if (totalPages > 1) {
      container.appendChild(
        el('nav', { className: 'pagination', 'aria-label': 'Entries pagination' }, [
          el('button', {
            type: 'button',
            className: 'btn btn--outline',
            disabled: currentPage <= 1,
            onClick: () => callbacks.onChangeEntryPage(currentPage - 1),
            text: '← Previous',
          }),
          el('span', { className: 'pagination-info tabular', text: 'Page ' + currentPage + ' of ' + totalPages }),
          el('button', {
            type: 'button',
            className: 'btn btn--outline',
            disabled: currentPage >= totalPages,
            onClick: () => callbacks.onChangeEntryPage(currentPage + 1),
            text: 'Next →',
          }),
        ])
      );
    }
  }

  function renderEntriesSection(analysis, state, callbacks) {
    const formOptions = Array.from(new Set(analysis.records.map((r) => r.canonicalForm || 'Unknown'))).sort();
    const fyOptions = Array.from(new Set(analysis.records.map((r) => r.reportedFinancialYear || r.financialYear || 'none'))).sort();

    const searchInput = el('input', {
      type: 'search',
      id: 'entry-search-input',
      className: 'input-control input-search',
      placeholder: 'Search ID, form, director, lender, note, figure…',
      value: state.entrySearch,
      'aria-label': 'Search all filings',
      onInput: (ev) => callbacks.onChangeEntrySearch(ev.target.value),
    });

    const formSelect = el(
      'select',
      {
        id: 'entry-form-filter',
        className: 'input-control',
        'aria-label': 'Filter by form type',
        onChange: (ev) => callbacks.onChangeEntryForm(ev.target.value),
      },
      [el('option', { value: 'all', text: 'All forms', selected: state.entryForm === 'all' })].concat(
        formOptions.map((f) => el('option', { value: f, text: f, selected: state.entryForm === f }))
      )
    );

    const fySelect = el(
      'select',
      {
        id: 'entry-fy-filter',
        className: 'input-control',
        'aria-label': 'Filter by financial year',
        onChange: (ev) => callbacks.onChangeEntryFy(ev.target.value),
      },
      [el('option', { value: 'all', text: 'All FYs', selected: state.entryFy === 'all' })].concat(
        fyOptions.map((fy) => el('option', { value: fy, text: fy === 'none' ? 'No FY' : 'FY ' + fy, selected: state.entryFy === fy }))
      )
    );

    const statusSelect = el(
      'select',
      {
        id: 'entry-status-filter',
        className: 'input-control',
        'aria-label': 'Filter by record status',
        onChange: (ev) => callbacks.onChangeEntryStatus(ev.target.value),
      },
      [
        el('option', { value: 'all', text: 'All statuses', selected: state.entryStatus === 'all' }),
        el('option', { value: 'flagged', text: 'Flagged / notable', selected: state.entryStatus === 'flagged' }),
        el('option', { value: 'error', text: 'Data errors', selected: state.entryStatus === 'error' }),
        el('option', { value: 'duplicate', text: 'Duplicates', selected: state.entryStatus === 'duplicate' }),
        el('option', { value: 'revised', text: 'Revised / original', selected: state.entryStatus === 'revised' }),
      ]
    );

    const sortSelect = el(
      'select',
      {
        id: 'entry-sort-select',
        className: 'input-control',
        'aria-label': 'Sort entries',
        onChange: (ev) => callbacks.onChangeEntrySort(ev.target.value),
      },
      [
        el('option', { value: 'date_asc', text: 'Date: oldest first', selected: state.entrySort === 'date_asc' }),
        el('option', { value: 'date_desc', text: 'Date: newest first', selected: state.entrySort === 'date_desc' }),
        el('option', { value: 'row_asc', text: 'Source file order', selected: state.entrySort === 'row_asc' }),
        el('option', { value: 'id_asc', text: 'Filing ID (A–Z)', selected: state.entrySort === 'id_asc' }),
      ]
    );

    const resultsMount = el('div', { id: 'entries-results-mount' });
    renderEntriesResults(resultsMount, analysis, state, callbacks);

    const section = el('section', { className: 'section container', id: 'entries-section', 'aria-labelledby': 'entries-heading' }, [
      el('div', { className: 'section-header' }, [
        el('div', { className: 'section-title-group' }, [
          el('h2', { id: 'entries-heading', className: 'section-title', text: 'All filing entries' }),
          el('p', {
            className: 'section-subtitle',
            text: 'Every row from the source file — including duplicates, superseded originals, and malformed records. Click any row to inspect raw JSON.',
          }),
        ]),
      ]),
      el('div', { className: 'entries-toolbar card' }, [
        el('div', { className: 'toolbar-search' }, [searchInput]),
        el('div', { className: 'toolbar-filters' }, [formSelect, fySelect, statusSelect, sortSelect]),
      ]),
      resultsMount,
    ]);

    section._updateResults = (nextState) => {
      renderEntriesResults(resultsMount, analysis, nextState, callbacks);
    };
    return section;
  }

  function renderMain(root, analysis, loadResult, state, callbacks) {
    clear(root);
    if (!loadResult || !loadResult.ok) {
      if (!analysis) return;
    } else if (loadResult.status === 'empty_list') {
      renderEmptyListState(root, loadResult, callbacks);
      return;
    }

    const headlineEl = renderHeadline(analysis, state, callbacks);
    const kpiEl = renderKeyNumbers(analysis, state, callbacks);
    const chartsEl = renderChartsSection(analysis, state);
    const timelineEl = renderTimelineSection(analysis, state);
    const problemsEl = renderProblemsSection(analysis, state, callbacks);
    const entriesEl = renderEntriesSection(analysis, state, callbacks);

    root.appendChild(headlineEl);
    root.appendChild(kpiEl);
    root.appendChild(chartsEl);
    root.appendChild(timelineEl);
    root.appendChild(problemsEl);
    root.appendChild(entriesEl);

    chartsEl._drawCharts();

    return {
      redrawCharts: chartsEl._drawCharts,
      updateEntriesResults: entriesEl._updateResults,
    };
  }

  globalObj.FilingsStory = globalObj.FilingsStory || {};
  globalObj.FilingsStory.PRESENT = {
    applyPaletteToRoot,
    renderHeader,
    renderBannerMessages,
    renderMain,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
