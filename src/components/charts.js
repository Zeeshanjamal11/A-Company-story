/*
 * Layer 4a: Accessible SVG charts (zero external libraries, pure SVG via createElementNS).
 * Works cleanly offline, honours strict CSP (no inline style attributes), and handles
 * missing-year gaps, losses (pattern + symbol + minus), revised markers, and >=10x flags.
 */
(function initCharts(globalObj) {
  'use strict';

  const SETTINGS = globalObj.FilingsStory.SETTINGS;
  const FORMAT = globalObj.FilingsStory.FORMAT;
  const { el, svgEl, clear } = globalObj.FilingsStory.DOM;

  function niceAxisScale(minVal, maxVal, desiredTicks) {
    const ticksCount = desiredTicks || 4;
    let lo = minVal;
    let hi = maxVal;
    if (lo === 0 && hi === 0) {
      hi = 100;
    }
    if (lo > 0) lo = 0;
    if (hi < 0) hi = 0;

    const range = hi - lo || 1;
    const roughStep = range / ticksCount;
    const mag = Math.pow(10, Math.floor(Math.log10(roughStep)));
    const norm = roughStep / mag;
    let step;
    if (norm <= 1) step = 1 * mag;
    else if (norm <= 2) step = 2 * mag;
    else if (norm <= 2.5) step = 2.5 * mag;
    else if (norm <= 5) step = 5 * mag;
    else step = 10 * mag;

    const niceMin = Math.floor(lo / step) * step;
    const niceMax = Math.ceil(hi / step) * step;
    const ticks = [];
    for (let v = niceMin; v <= niceMax + step * 0.001; v += step) {
      ticks.push(Math.abs(v) < step * 1e-6 ? 0 : v);
    }
    return { min: niceMin, max: niceMax, step, ticks };
  }

  function unitScaleFactor(unitMode) {
    if (unitMode === 'crores') return SETTINGS.units.crores.factorToInr;
    if (unitMode === 'rupees') return 1;
    // Both 'lakhs' and 'auto' use lakhs as the chart axis basis for crisp comparability.
    return SETTINGS.units.lakhs.factorToInr;
  }

  function formatAxisTick(valueInUnit, unitMode) {
    const abs = Math.abs(valueInUnit);
    const sign = valueInUnit < 0 ? '−' : '';
    if (unitMode === 'rupees') {
      if (abs >= 10000000) return sign + '₹' + FORMAT.formatNumberIndian(abs / 10000000, 1, true) + 'Cr';
      if (abs >= 100000) return sign + '₹' + FORMAT.formatNumberIndian(abs / 100000, 0, true) + 'L';
      return sign + '₹' + FORMAT.formatNumberIndian(abs, 0, true);
    }
    if (unitMode === 'crores') {
      return sign + FORMAT.formatNumberIndian(abs, abs < 1 && abs > 0 ? 2 : 1, true);
    }
    return sign + FORMAT.formatNumberIndian(abs, abs < 10 && abs > 0 ? 1 : 0, true);
  }

  function formatBarLabel(amountInr, unitMode) {
    if (amountInr === null || amountInr === undefined) return '';
    if (unitMode === 'auto') {
      return FORMAT.formatInr(amountInr, 'auto').replace('₹', '');
    }
    if (unitMode === 'crores') {
      return FORMAT.formatInrPlainInUnit(amountInr, 'crores', false);
    }
    if (unitMode === 'rupees') {
      const abs = Math.abs(amountInr);
      const sign = amountInr < 0 ? '−' : '';
      if (abs >= 10000000) return sign + FORMAT.formatNumberIndian(abs / 10000000, 2, true) + 'Cr';
      if (abs >= 100000) return sign + FORMAT.formatNumberIndian(abs / 100000, 1, true) + 'L';
      return sign + FORMAT.formatNumberIndian(abs, 0, true);
    }
    return FORMAT.formatInrPlainInUnit(amountInr, 'lakhs', false);
  }

  function createPatterns(defs, uid) {
    const p = SETTINGS.palette;

    // Loss diagonal stripe (distinguishes losses visually beyond colour).
    const lossPattern = svgEl(
      'pattern',
      { id: uid + '-loss-hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
      [
        svgEl('rect', { width: 6, height: 6, fill: p.accentLoss }),
        svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: 'rgba(255,255,255,0.38)', 'stroke-width': 2.2 }),
      ]
    );

    // Gap hatch (neutral dashed missing-year column).
    const gapPattern = svgEl(
      'pattern',
      { id: uid + '-gap-hatch', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(-45)' },
      [
        svgEl('rect', { width: 8, height: 8, fill: p.accentGapSoft }),
        svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 8, stroke: '#D4CEDF', 'stroke-width': 1.5 }),
      ]
    );

    // Needs-checking hatch (amber striped bar for >=10x outlier years).
    const checkPattern = svgEl(
      'pattern',
      { id: uid + '-check-hatch', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' },
      [
        svgEl('rect', { width: 7, height: 7, fill: p.accentVerifySoft }),
        svgEl('line', { x1: 0, y1: 0, x2: 0, y2: 7, stroke: p.accentVerify, 'stroke-width': 1.8, opacity: '0.55' }),
      ]
    );

    defs.appendChild(lossPattern);
    defs.appendChild(gapPattern);
    defs.appendChild(checkPattern);
  }

  function renderTooltipContent(tipEl, title, lines) {
    clear(tipEl);
    tipEl.appendChild(el('div', { className: 'chart-tip-title', text: title }));
    lines.forEach((line) => {
      if (!line) return;
      tipEl.appendChild(
        el('div', { className: 'chart-tip-row' + (line.variant ? ' chart-tip-row--' + line.variant : '') }, [
          line.label ? el('span', { className: 'chart-tip-label', text: line.label }) : null,
          el('span', { className: 'chart-tip-val', text: line.value }),
        ])
      );
    });
  }

  function attachBarInteractions(hitGroup, svgWrap, tipEl, title, lines, centerXFrac) {
    const show = () => {
      renderTooltipContent(tipEl, title, lines);
      tipEl.classList.add('is-visible');
      // Keep tooltip inside wrapper bounds horizontally via data alignment class.
      tipEl.classList.remove('align-left', 'align-right', 'align-center');
      if (centerXFrac < 0.28) tipEl.classList.add('align-left');
      else if (centerXFrac > 0.72) tipEl.classList.add('align-right');
      else tipEl.classList.add('align-center');
      hitGroup.classList.add('is-active');
    };
    const hide = () => {
      tipEl.classList.remove('is-visible');
      hitGroup.classList.remove('is-active');
    };
    hitGroup.addEventListener('mouseenter', show);
    hitGroup.addEventListener('mouseleave', hide);
    hitGroup.addEventListener('focus', show);
    hitGroup.addEventListener('blur', hide);
    hitGroup.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (hitGroup.classList.contains('is-active')) {
        hide();
      } else {
        svgWrap.querySelectorAll('.chart-col.is-active').forEach((n) => n.classList.remove('is-active'));
        show();
      }
    });
    hitGroup.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') hide();
    });
  }

  function buildRevenueChart(container, years, unitMode, chartUid) {
    clear(container);
    const relevantYears = years.filter((y) => y.inAccountsSpan);
    if (relevantYears.length === 0) {
      container.appendChild(
        el('div', { className: 'chart-empty', text: 'No Accounts filings with convertible INR revenue are available yet.' })
      );
      return;
    }

    const compact = container.clientWidth > 0 && container.clientWidth < 460;
    const minColWidth = compact ? 36 : 52;
    const padLeft = unitMode === 'rupees' ? 54 : 46;
    const padRight = 14;
    const padTop = 34;
    const padBottom = 42;
    const naturalWidth = Math.max(container.clientWidth || 520, padLeft + padRight + relevantYears.length * minColWidth);
    const needsInnerScroll = relevantYears.length > SETTINGS.limits.maxInlineChartBars && naturalWidth > (container.clientWidth || 520);
    const svgW = needsInnerScroll ? naturalWidth : Math.max(container.clientWidth || 520, 310);
    const svgH = compact ? 250 : 272;
    const plotW = svgW - padLeft - padRight;
    const plotH = svgH - padTop - padBottom;

    const factor = unitScaleFactor(unitMode);
    const maxRaw = relevantYears.reduce((max, y) => {
      let local = max;
      if (typeof y.revenueInr === 'number') local = Math.max(local, y.revenueInr / factor);
      if (typeof y.originalRevenueInr === 'number') local = Math.max(local, y.originalRevenueInr / factor);
      return local;
    }, 0);
    const scale = niceAxisScale(0, maxRaw * 1.12, 4);
    const yPos = (val) => padTop + plotH - ((val - scale.min) / (scale.max - scale.min || 1)) * plotH;
    const zeroY = yPos(0);

    const p = SETTINGS.palette;
    const defs = svgEl('defs');
    createPatterns(defs, chartUid);

    const svg = svgEl(
      'svg',
      {
        className: 'chart-svg',
        viewBox: '0 0 ' + svgW + ' ' + svgH,
        width: needsInnerScroll ? svgW : '100%',
        role: 'img',
        'aria-label': 'Revenue by financial year in ' + (unitMode === 'auto' ? 'Indian units (lakhs axis)' : SETTINGS.units[unitMode].label),
      },
      [
        svgEl('title', { text: 'Revenue by financial year' }),
        svgEl('desc', { text: 'Bar chart of annual reported revenue. Missing years appear as dashed empty gaps, revised accounts show original markers, and 10x swings are flagged for checking.' }),
        defs,
      ]
    );

    // Axis unit hint top-left.
    svg.appendChild(
      svgEl('text', {
        x: 4,
        y: 14,
        className: 'chart-axis-title',
        fill: p.inkMuted,
        text: unitMode === 'crores' ? '₹ Crore' : unitMode === 'rupees' ? '₹' : '₹ Lakh',
      })
    );
    if (compact) {
      svg.appendChild(
        svgEl('text', {
          x: svgW - padRight,
          y: 14,
          'text-anchor': 'end',
          className: 'chart-axis-hint',
          fill: p.inkMuted,
          text: "e.g. '24 = FY 2024-25",
        })
      );
    }

    // Gridlines & Y ticks.
    scale.ticks.forEach((tick) => {
      const y = yPos(tick);
      svg.appendChild(
        svgEl('line', {
          x1: padLeft,
          y1: y,
          x2: svgW - padRight,
          y2: y,
          stroke: tick === 0 ? p.chartZero : p.chartGrid,
          'stroke-width': tick === 0 ? 1.25 : 1,
        })
      );
      svg.appendChild(
        svgEl('text', {
          x: padLeft - 8,
          y: y + 4,
          'text-anchor': 'end',
          className: 'chart-tick-label',
          fill: p.inkMuted,
          text: formatAxisTick(tick, unitMode),
        })
      );
    });

    const colStep = plotW / relevantYears.length;
    const barW = Math.max(14, Math.min(44, colStep * 0.62));
    const showAllBarLabels = relevantYears.length <= (compact ? 10 : 14);
    const wrap = el('div', { className: 'chart-stage' + (needsInnerScroll ? ' is-scrollable' : '') });
    const tip = el('div', { className: 'chart-tooltip', role: 'status', 'aria-live': 'polite' });

    relevantYears.forEach((yr, idx) => {
      const cx = padLeft + colStep * idx + colStep / 2;
      const bx = cx - barW / 2;
      const colGroup = svgEl('g', {
        className: 'chart-col',
        tabindex: '0',
        role: 'graphics-symbol',
        'aria-label': buildRevenueAria(yr, unitMode),
      });

      // Full-height invisible tap target so tiny bars & gaps are effortless to tap/hover.
      colGroup.appendChild(
        svgEl('rect', {
          x: padLeft + colStep * idx,
          y: padTop - 6,
          width: colStep,
          height: plotH + padBottom,
          fill: 'transparent',
          className: 'chart-hit-rect',
        })
      );

      if (yr.isMissingAccounts) {
        const gapH = Math.max(40, plotH * 0.28);
        colGroup.appendChild(
          svgEl('rect', {
            x: bx,
            y: zeroY - gapH,
            width: barW,
            height: gapH,
            rx: 4,
            fill: 'url(#' + chartUid + '-gap-hatch)',
            stroke: p.accentGap,
            'stroke-width': 1.2,
            'stroke-dasharray': '4 3',
          })
        );
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: zeroY - gapH - 6,
            'text-anchor': 'middle',
            className: 'chart-bar-label chart-bar-label--gap',
            fill: p.accentGap,
            text: compact ? '—' : 'Gap',
          })
        );
      } else if (yr.hasUnconvertedAmounts || yr.revenueInr === null) {
        const unkH = Math.max(36, plotH * 0.22);
        colGroup.appendChild(
          svgEl('rect', {
            x: bx,
            y: zeroY - unkH,
            width: barW,
            height: unkH,
            rx: 4,
            fill: p.accentGapSoft,
            stroke: p.accentVerify,
            'stroke-width': 1.4,
            'stroke-dasharray': '3 2',
          })
        );
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: zeroY - unkH / 2 + 4,
            'text-anchor': 'middle',
            className: 'chart-bar-label',
            fill: p.accentVerify,
            text: '?',
          })
        );
      } else {
        const valUnit = yr.revenueInr / factor;
        const barTop = yPos(valUnit);
        const rawH = Math.max(0, zeroY - barTop);
        const visibleH = Math.max(4, rawH); // Ensure tiny outliers (e.g. 8.91 vs 1,124.6) remain visible.
        const drawY = zeroY - visibleH;

        const barFill = yr.revenueNeedsChecking ? 'url(#' + chartUid + '-check-hatch)' : p.brandPrimary;
        const barStroke = yr.revenueNeedsChecking ? p.accentVerify : 'none';

        colGroup.appendChild(
          svgEl('rect', {
            x: bx,
            y: drawY,
            width: barW,
            height: visibleH,
            rx: 3,
            fill: barFill,
            stroke: barStroke,
            'stroke-width': yr.revenueNeedsChecking ? 1.6 : 0,
            'stroke-dasharray': yr.revenueNeedsChecking ? '3 2' : null,
            className: 'chart-bar-rect',
          })
        );

        // If revised, render a crisp dashed marker showing the original reported revenue.
        if (yr.isRevised && typeof yr.originalRevenueInr === 'number') {
          const origY = yPos(yr.originalRevenueInr / factor);
          colGroup.appendChild(
            svgEl('line', {
              x1: bx - 3,
              y1: origY,
              x2: bx + barW + 3,
              y2: origY,
              stroke: p.inkPrimary,
              'stroke-width': 1.8,
              'stroke-dasharray': '3 2',
            })
          );
          colGroup.appendChild(
            svgEl('circle', {
              cx: bx + barW + 3,
              cy: origY,
              r: 2.8,
              fill: p.bgSurface,
              stroke: p.inkPrimary,
              'stroke-width': 1.5,
            })
          );
        }

        // Needs-checking indicator marker above small or flagged bars.
        if (yr.revenueNeedsChecking) {
          colGroup.appendChild(
            svgEl('text', {
              x: cx,
              y: drawY - (showAllBarLabels ? 17 : 6),
              'text-anchor': 'middle',
              className: 'chart-flag-glyph',
              fill: p.accentVerify,
              text: compact ? '?' : '? Check',
            })
          );
        }

        if (showAllBarLabels) {
          const labelTxt = formatBarLabel(yr.revenueInr, unitMode) + (yr.isRevised ? '*' : '');
          colGroup.appendChild(
            svgEl('text', {
              x: cx,
              y: drawY - 6,
              'text-anchor': 'middle',
              className: 'chart-bar-label' + (yr.revenueNeedsChecking ? ' chart-bar-label--verify' : ''),
              fill: yr.revenueNeedsChecking ? p.accentVerify : p.inkPrimary,
              text: compact && labelTxt.length > 6 ? labelTxt.replace('.0', '') : labelTxt,
            })
          );
        }
      }

      // X-axis FY label.
      const fyLabel = compact ? "'" + yr.fy.slice(2, 4) : relevantYears.length > 10 ? FORMAT.formatShortFy(yr.fy) : yr.fy;
      colGroup.appendChild(
        svgEl('text', {
          x: cx,
          y: svgH - 18,
          'text-anchor': 'middle',
          className: 'chart-x-label',
          fill: yr.isMissingAccounts ? p.accentGap : p.inkSecondary,
          text: fyLabel,
        })
      );

      if (yr.isRevised) {
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: svgH - 5,
            'text-anchor': 'middle',
            className: 'chart-x-sublabel',
            fill: p.accentVerify,
            text: 'rev.',
          })
        );
      } else if (yr.isMissingAccounts) {
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: svgH - 5,
            'text-anchor': 'middle',
            className: 'chart-x-sublabel',
            fill: p.accentGap,
            text: 'missing',
          })
        );
      } else if (yr.revenueNeedsChecking) {
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: svgH - 5,
            'text-anchor': 'middle',
            className: 'chart-x-sublabel',
            fill: p.accentVerify,
            text: 'check',
          })
        );
      }

      attachBarInteractions(
        colGroup,
        wrap,
        tip,
        'FY ' + yr.fy + ' (Apr–Mar)',
        buildRevenueTooltipLines(yr, unitMode),
        cx / svgW
      );
      svg.appendChild(colGroup);
    });

    wrap.appendChild(svg);
    wrap.appendChild(tip);
    container.appendChild(wrap);
  }

  function buildRevenueAria(yr, unitMode) {
    if (yr.isMissingAccounts) return 'FY ' + yr.fy + ': No accounts filed (missing year gap).';
    if (yr.revenueInr === null) return 'FY ' + yr.fy + ': Revenue not converted due to missing or unknown unit.';
    let msg = 'FY ' + yr.fy + ': Revenue ' + FORMAT.formatInr(yr.revenueInr, unitMode);
    if (yr.isRevised && typeof yr.originalRevenueInr === 'number') {
      msg += ', revised from ' + FORMAT.formatInr(yr.originalRevenueInr, unitMode);
    }
    if (yr.revenueNeedsChecking) msg += '. Flagged: needs checking due to 10x or larger change.';
    return msg;
  }

  function buildRevenueTooltipLines(yr, unitMode) {
    if (yr.isMissingAccounts) {
      return [
        { label: 'Status', value: 'No Accounts filed (gap)', variant: 'gap' },
        { label: 'Note', value: 'Never estimated or interpolated' },
      ];
    }
    if (yr.revenueInr === null) {
      return [
        { label: 'Reported', value: String(yr.activeRecord ? yr.activeRecord.raw.revenue : '—') },
        { label: 'Status', value: 'Unit unknown/missing — not converted', variant: 'verify' },
      ];
    }
    const lines = [
      { label: 'Revenue', value: FORMAT.formatInr(yr.revenueInr, unitMode) },
      { label: 'Exact INR', value: FORMAT.formatInr(yr.revenueInr, 'rupees') },
    ];
    if (yr.isRevised && typeof yr.originalRevenueInr === 'number') {
      lines.push({
        label: 'Original',
        value: FORMAT.formatInr(yr.originalRevenueInr, unitMode) + ' (superseded)',
        variant: 'verify',
      });
    }
    if (yr.yoyChangePct !== null) {
      lines.push({ label: 'YoY vs ' + yr.priorReportedFy, value: FORMAT.formatPercent(yr.yoyChangePct) });
    } else if (yr.yoyExcludedReason) {
      lines.push({ label: 'YoY growth', value: 'Excluded: ' + yr.yoyExcludedReason, variant: 'verify' });
    }
    if (yr.activeRecord) {
      lines.push({
        label: 'Filing',
        value: (yr.activeRecord.id || '—') + ' · unit: ' + (yr.activeRecord.unitRaw || 'missing'),
      });
    }
    return lines;
  }

  function buildProfitChart(container, years, unitMode, chartUid) {
    clear(container);
    const relevantYears = years.filter((y) => y.inAccountsSpan);
    if (relevantYears.length === 0) {
      container.appendChild(
        el('div', { className: 'chart-empty', text: 'No Accounts filings with convertible INR profit/loss are available yet.' })
      );
      return;
    }

    const compact = container.clientWidth > 0 && container.clientWidth < 460;
    const minColWidth = compact ? 36 : 52;
    const padLeft = unitMode === 'rupees' ? 54 : 46;
    const padRight = 14;
    const padTop = 34;
    const padBottom = 42;
    const naturalWidth = Math.max(container.clientWidth || 520, padLeft + padRight + relevantYears.length * minColWidth);
    const needsInnerScroll = relevantYears.length > SETTINGS.limits.maxInlineChartBars && naturalWidth > (container.clientWidth || 520);
    const svgW = needsInnerScroll ? naturalWidth : Math.max(container.clientWidth || 520, 310);
    const svgH = compact ? 250 : 272;
    const plotW = svgW - padLeft - padRight;
    const plotH = svgH - padTop - padBottom;

    const factor = unitScaleFactor(unitMode);
    let minRaw = 0;
    let maxRaw = 0;
    relevantYears.forEach((y) => {
      if (typeof y.profitInr === 'number') {
        minRaw = Math.min(minRaw, y.profitInr / factor);
        maxRaw = Math.max(maxRaw, y.profitInr / factor);
      }
      if (typeof y.originalProfitInr === 'number') {
        minRaw = Math.min(minRaw, y.originalProfitInr / factor);
        maxRaw = Math.max(maxRaw, y.originalProfitInr / factor);
      }
    });

    const scale = niceAxisScale(minRaw * 1.25, maxRaw * 1.15, 4);
    const yPos = (val) => padTop + plotH - ((val - scale.min) / (scale.max - scale.min || 1)) * plotH;
    const zeroY = yPos(0);

    const p = SETTINGS.palette;
    const defs = svgEl('defs');
    createPatterns(defs, chartUid);

    const svg = svgEl(
      'svg',
      {
        className: 'chart-svg',
        viewBox: '0 0 ' + svgW + ' ' + svgH,
        width: needsInnerScroll ? svgW : '100%',
        role: 'img',
        'aria-label': 'Profit and loss by financial year',
      },
      [
        svgEl('title', { text: 'Profit and loss by financial year' }),
        svgEl('desc', { text: 'Diverging bar chart around zero. Profit extends upward in green. Losses extend downward in hatched crimson with minus signs and downward triangles.' }),
        defs,
      ]
    );

    svg.appendChild(
      svgEl('text', {
        x: 4,
        y: 14,
        className: 'chart-axis-title',
        fill: p.inkMuted,
        text: unitMode === 'crores' ? '₹ Crore' : unitMode === 'rupees' ? '₹' : '₹ Lakh',
      })
    );

    scale.ticks.forEach((tick) => {
      const y = yPos(tick);
      svg.appendChild(
        svgEl('line', {
          x1: padLeft,
          y1: y,
          x2: svgW - padRight,
          y2: y,
          stroke: tick === 0 ? p.chartZero : p.chartGrid,
          'stroke-width': tick === 0 ? 1.5 : 1,
        })
      );
      svg.appendChild(
        svgEl('text', {
          x: padLeft - 8,
          y: y + 4,
          'text-anchor': 'end',
          className: 'chart-tick-label',
          fill: tick === 0 ? p.inkPrimary : p.inkMuted,
          text: formatAxisTick(tick, unitMode),
        })
      );
    });

    const colStep = plotW / relevantYears.length;
    const barW = Math.max(14, Math.min(44, colStep * 0.62));
    const showAllBarLabels = relevantYears.length <= (compact ? 10 : 14);
    const wrap = el('div', { className: 'chart-stage' + (needsInnerScroll ? ' is-scrollable' : '') });
    const tip = el('div', { className: 'chart-tooltip', role: 'status', 'aria-live': 'polite' });

    relevantYears.forEach((yr, idx) => {
      const cx = padLeft + colStep * idx + colStep / 2;
      const bx = cx - barW / 2;
      const colGroup = svgEl('g', {
        className: 'chart-col',
        tabindex: '0',
        role: 'graphics-symbol',
        'aria-label': buildProfitAria(yr, unitMode),
      });

      colGroup.appendChild(
        svgEl('rect', {
          x: padLeft + colStep * idx,
          y: padTop - 6,
          width: colStep,
          height: plotH + padBottom,
          fill: 'transparent',
          className: 'chart-hit-rect',
        })
      );

      if (yr.isMissingAccounts) {
        const gapH = 38;
        colGroup.appendChild(
          svgEl('rect', {
            x: bx,
            y: zeroY - gapH / 2,
            width: barW,
            height: gapH,
            rx: 4,
            fill: 'url(#' + chartUid + '-gap-hatch)',
            stroke: p.accentGap,
            'stroke-width': 1.2,
            'stroke-dasharray': '4 3',
          })
        );
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: zeroY - gapH / 2 - 5,
            'text-anchor': 'middle',
            className: 'chart-bar-label chart-bar-label--gap',
            fill: p.accentGap,
            text: compact ? '—' : 'Gap',
          })
        );
      } else if (yr.hasUnconvertedAmounts || yr.profitInr === null) {
        const unkH = 30;
        colGroup.appendChild(
          svgEl('rect', {
            x: bx,
            y: zeroY - unkH / 2,
            width: barW,
            height: unkH,
            rx: 4,
            fill: p.accentGapSoft,
            stroke: p.accentVerify,
            'stroke-width': 1.3,
            'stroke-dasharray': '3 2',
          })
        );
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: zeroY + 4,
            'text-anchor': 'middle',
            className: 'chart-bar-label',
            fill: p.accentVerify,
            text: '?',
          })
        );
      } else {
        const valUnit = yr.profitInr / factor;
        const valY = yPos(valUnit);
        const isNeg = yr.profitInr < 0;
        const rawH = Math.abs(zeroY - valY);
        const visibleH = Math.max(4, rawH);
        const drawY = isNeg ? zeroY : zeroY - visibleH;

        const barFill = isNeg
          ? 'url(#' + chartUid + '-loss-hatch)'
          : yr.revenueNeedsChecking
          ? 'url(#' + chartUid + '-check-hatch)'
          : p.accentProfit;

        colGroup.appendChild(
          svgEl('rect', {
            x: bx,
            y: drawY,
            width: barW,
            height: visibleH,
            rx: 3,
            fill: barFill,
            stroke: isNeg ? p.accentLoss : yr.revenueNeedsChecking ? p.accentVerify : 'none',
            'stroke-width': isNeg ? 1.2 : yr.revenueNeedsChecking ? 1.4 : 0,
            'stroke-dasharray': yr.revenueNeedsChecking && !isNeg ? '3 2' : null,
            className: 'chart-bar-rect',
          })
        );

        // Non-colour downward marker for losses.
        if (isNeg) {
          const triY = drawY + visibleH + 5;
          colGroup.appendChild(
            svgEl('polygon', {
              points: (cx - 4) + ',' + (triY - 2) + ' ' + (cx + 4) + ',' + (triY - 2) + ' ' + cx + ',' + (triY + 4),
              fill: p.accentLoss,
            })
          );
        }

        if (yr.isRevised && typeof yr.originalProfitInr === 'number') {
          const origY = yPos(yr.originalProfitInr / factor);
          colGroup.appendChild(
            svgEl('line', {
              x1: bx - 3,
              y1: origY,
              x2: bx + barW + 3,
              y2: origY,
              stroke: p.inkPrimary,
              'stroke-width': 1.8,
              'stroke-dasharray': '3 2',
            })
          );
          colGroup.appendChild(
            svgEl('circle', {
              cx: bx + barW + 3,
              cy: origY,
              r: 2.8,
              fill: p.bgSurface,
              stroke: p.inkPrimary,
              'stroke-width': 1.5,
            })
          );
        }

        if (showAllBarLabels) {
          const labelTxt = formatBarLabel(yr.profitInr, unitMode) + (yr.isRevised ? '*' : '');
          const labelY = isNeg ? Math.min(svgH - 31, drawY + visibleH + 20) : drawY - 6;
          colGroup.appendChild(
            svgEl('text', {
              x: cx,
              y: labelY,
              'text-anchor': 'middle',
              className: 'chart-bar-label' + (isNeg ? ' chart-bar-label--loss' : ''),
              fill: isNeg ? p.accentLoss : yr.revenueNeedsChecking ? p.accentVerify : p.inkPrimary,
              text: labelTxt,
            })
          );
        }
      }

      const fyLabel = compact ? "'" + yr.fy.slice(2, 4) : relevantYears.length > 10 ? FORMAT.formatShortFy(yr.fy) : yr.fy;
      colGroup.appendChild(
        svgEl('text', {
          x: cx,
          y: svgH - 18,
          'text-anchor': 'middle',
          className: 'chart-x-label',
          fill: yr.isMissingAccounts ? p.accentGap : p.inkSecondary,
          text: fyLabel,
        })
      );

      if (yr.isLoss) {
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: svgH - 5,
            'text-anchor': 'middle',
            className: 'chart-x-sublabel',
            fill: p.accentLoss,
            text: 'loss',
          })
        );
      } else if (yr.isMissingAccounts) {
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: svgH - 5,
            'text-anchor': 'middle',
            className: 'chart-x-sublabel',
            fill: p.accentGap,
            text: 'missing',
          })
        );
      } else if (yr.revenueNeedsChecking) {
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: svgH - 5,
            'text-anchor': 'middle',
            className: 'chart-x-sublabel',
            fill: p.accentVerify,
            text: 'check',
          })
        );
      } else if (yr.isRevised) {
        colGroup.appendChild(
          svgEl('text', {
            x: cx,
            y: svgH - 5,
            'text-anchor': 'middle',
            className: 'chart-x-sublabel',
            fill: p.accentVerify,
            text: 'rev.',
          })
        );
      }

      attachBarInteractions(
        colGroup,
        wrap,
        tip,
        'FY ' + yr.fy + ' (Apr–Mar)',
        buildProfitTooltipLines(yr, unitMode),
        cx / svgW
      );
      svg.appendChild(colGroup);
    });

    wrap.appendChild(svg);
    wrap.appendChild(tip);
    container.appendChild(wrap);
  }

  function buildProfitAria(yr, unitMode) {
    if (yr.isMissingAccounts) return 'FY ' + yr.fy + ': No accounts filed (missing year gap).';
    if (yr.profitInr === null) return 'FY ' + yr.fy + ': Profit not converted due to missing or unknown unit.';
    return (
      'FY ' +
      yr.fy +
      ': ' +
      (yr.isLoss ? 'Loss of ' : 'Profit of ') +
      FORMAT.formatInr(yr.profitInr, unitMode, { tagLoss: true }) +
      (yr.isRevised && typeof yr.originalProfitInr === 'number'
        ? ', revised from ' + FORMAT.formatInr(yr.originalProfitInr, unitMode)
        : '')
    );
  }

  function buildProfitTooltipLines(yr, unitMode) {
    if (yr.isMissingAccounts) {
      return [
        { label: 'Status', value: 'No Accounts filed (gap)', variant: 'gap' },
        { label: 'Note', value: 'Never estimated or interpolated' },
      ];
    }
    if (yr.profitInr === null) {
      return [
        { label: 'Reported', value: String(yr.activeRecord ? yr.activeRecord.raw.profit : '—') },
        { label: 'Status', value: 'Unit unknown/missing — not converted', variant: 'verify' },
      ];
    }
    const lines = [
      {
        label: yr.isLoss ? 'Net loss ▼' : 'Net profit',
        value: FORMAT.formatInr(yr.profitInr, unitMode, { tagLoss: true }),
        variant: yr.isLoss ? 'loss' : 'profit',
      },
      { label: 'Exact INR', value: FORMAT.formatInr(yr.profitInr, 'rupees') },
    ];
    if (yr.marginPct !== null) {
      lines.push({ label: 'Net margin', value: FORMAT.formatPercent(yr.marginPct, { showPlus: false }) });
    }
    if (yr.isRevised && typeof yr.originalProfitInr === 'number') {
      lines.push({
        label: 'Original',
        value: FORMAT.formatInr(yr.originalProfitInr, unitMode) + ' (superseded)',
        variant: 'verify',
      });
    }
    if (yr.revenueNeedsChecking) {
      lines.push({
        label: 'Check',
        value: 'FY flagged due to ≥10× revenue swing; verify unit',
        variant: 'verify',
      });
    }
    return lines;
  }

  globalObj.FilingsStory = globalObj.FilingsStory || {};
  globalObj.FilingsStory.CHARTS = {
    buildRevenueChart,
    buildProfitChart,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
