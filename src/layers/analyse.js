/*
 * Layer 3: ANALYSE
 * Pure business & data-quality analysis engine.
 * Zero DOM, window, or file I/O dependencies — runs directly in Node.js for unit tests.
 * Nothing is hard-coded to any company, ID, or year.
 */
(function initAnalyseLayer(globalObj) {
  'use strict';

  const SETTINGS =
    typeof module !== 'undefined' && module.exports
      ? require('../config/settings.js')
      : globalObj.FilingsStory.SETTINGS;

  const FORMAT =
    typeof module !== 'undefined' && module.exports
      ? require('../utils/format.js')
      : globalObj.FilingsStory.FORMAT;

  const VALIDATE =
    typeof module !== 'undefined' && module.exports
      ? require('./validate.js')
      : globalObj.FilingsStory.VALIDATE;

  function sortByDateThenRow(a, b) {
    if (a.filedIso && b.filedIso && a.filedIso !== b.filedIso) {
      return a.filedIso.localeCompare(b.filedIso);
    }
    if (a.filedIso && !b.filedIso) return -1;
    if (!a.filedIso && b.filedIso) return 1;
    return a.rowNumber - b.rowNumber;
  }

  function isMarkedRevised(record) {
    const raw = record && record.raw ? record.raw : {};
    if (raw.revised === true) return true;
    if (typeof raw.note === 'string' && SETTINGS.thresholds.revisionNotePattern.test(raw.note)) return true;
    if (typeof raw.status === 'string' && SETTINGS.thresholds.revisionNotePattern.test(raw.status)) return true;
    return false;
  }

  function addIssue(issues, spec) {
    const cat = SETTINGS.issueCategories[spec.category] ? spec.category : 'verify';
    const sev = SETTINGS.severities[spec.severity] ? spec.severity : 'info';
    issues.push({
      id: 'ISS-' + String(issues.length + 1).padStart(3, '0'),
      code: spec.code || 'GENERAL',
      category: cat,
      categoryOrder: SETTINGS.issueCategories[cat].order,
      severity: sev,
      severityOrder: SETTINGS.severities[sev].order,
      title: spec.title,
      whatFound: spec.whatFound,
      whatDone: spec.whatDone,
      whatToVerify: spec.whatToVerify,
      relatedIds: Array.isArray(spec.relatedIds) ? spec.relatedIds.filter(Boolean) : [],
      relatedYears: Array.isArray(spec.relatedYears) ? spec.relatedYears.filter(Boolean) : [],
      relatedRows: Array.isArray(spec.relatedRows) ? spec.relatedRows.filter(Boolean) : [],
    });
  }

  function uniqueStrings(list) {
    return Array.from(new Set(list.filter(Boolean)));
  }

  function resolveAccountsByYear(uniqueRecords, issues) {
    const accountsRecords = uniqueRecords.filter(
      (r) => !r.isMalformed && r.rule && r.rule.category === 'accounts' && r.reportedFinancialYear && r.fyStartYear !== null
    );

    const byFy = new Map();
    accountsRecords.forEach((rec) => {
      if (!byFy.has(rec.reportedFinancialYear)) {
        byFy.set(rec.reportedFinancialYear, []);
      }
      byFy.get(rec.reportedFinancialYear).push(rec);
    });

    const resolvedByFy = new Map();
    const revisions = [];

    byFy.forEach((group, fy) => {
      // Order: explicit non-revised first, revised last; within same class, chronological by filing date then row order.
      const ordered = group.slice().sort((a, b) => {
        const revA = isMarkedRevised(a) ? 1 : 0;
        const revB = isMarkedRevised(b) ? 1 : 0;
        if (revA !== revB) return revA - revB;
        return sortByDateThenRow(a, b);
      });

      const chosen = ordered[ordered.length - 1];
      const originals = ordered.slice(0, ordered.length - 1);

      let revisionNote = null;
      if (originals.length > 0) {
        const explicitRevision = isMarkedRevised(chosen);
        const earliestOriginal = originals[0];
        const prevLatestOriginal = originals[originals.length - 1];
        chosen.revisionStatus = explicitRevision ? 'revised' : 'latest_unlabelled';
        chosen.supersedesId = prevLatestOriginal.id || ('Row #' + prevLatestOriginal.rowNumber);

        originals.forEach((orig) => {
          orig.revisionStatus = 'original';
          orig.supersededById = chosen.id || ('Row #' + chosen.rowNumber);
        });

        const revDeltaInr =
          chosen.convertedInr.revenue !== null &&
          chosen.convertedInr.revenue !== undefined &&
          prevLatestOriginal.convertedInr.revenue !== null &&
          prevLatestOriginal.convertedInr.revenue !== undefined
            ? chosen.convertedInr.revenue - prevLatestOriginal.convertedInr.revenue
            : null;
        const profitDeltaInr =
          chosen.convertedInr.profit !== null &&
          chosen.convertedInr.profit !== undefined &&
          prevLatestOriginal.convertedInr.profit !== null &&
          prevLatestOriginal.convertedInr.profit !== undefined
            ? chosen.convertedInr.profit - prevLatestOriginal.convertedInr.profit
            : null;

        revisionNote = {
          financialYear: fy,
          explicitRevision,
          latest: chosen,
          originals,
          previous: prevLatestOriginal,
          earliest: earliestOriginal,
          revDeltaInr,
          profitDeltaInr,
        };
        revisions.push(revisionNote);

        const revBefore =
          prevLatestOriginal.convertedInr.revenue !== null
            ? FORMAT.formatInr(prevLatestOriginal.convertedInr.revenue, 'lakhs')
            : String(prevLatestOriginal.raw.revenue);
        const revAfter =
          chosen.convertedInr.revenue !== null
            ? FORMAT.formatInr(chosen.convertedInr.revenue, 'lakhs')
            : String(chosen.raw.revenue);
        const profBefore =
          prevLatestOriginal.convertedInr.profit !== null
            ? FORMAT.formatInr(prevLatestOriginal.convertedInr.profit, 'lakhs')
            : String(prevLatestOriginal.raw.profit);
        const profAfter =
          chosen.convertedInr.profit !== null
            ? FORMAT.formatInr(chosen.convertedInr.profit, 'lakhs')
            : String(chosen.raw.profit);

        const sameDateAmbiguous =
          !explicitRevision &&
          prevLatestOriginal.filedIso &&
          chosen.filedIso &&
          prevLatestOriginal.filedIso === chosen.filedIso;

        addIssue(issues, {
          code: explicitRevision ? 'REVISED_ACCOUNTS' : 'MULTIPLE_ACCOUNTS_NO_NOTE',
          category: 'verify',
          severity: sameDateAmbiguous ? 'high' : 'medium',
          title: explicitRevision
            ? 'FY ' + fy + ' accounts were revised'
            : 'Multiple accounts filings for FY ' + fy + ' without a revision note',
          whatFound:
            'FY ' +
            fy +
            ' has ' +
            ordered.length +
            ' distinct Accounts filings: ' +
            (prevLatestOriginal.id || 'row #' + prevLatestOriginal.rowNumber) +
            ' (filed ' +
            FORMAT.formatIsoDate(prevLatestOriginal.filedIso) +
            ': revenue ' +
            revBefore +
            ', profit ' +
            profBefore +
            ') and ' +
            (chosen.id || 'row #' + chosen.rowNumber) +
            ' (filed ' +
            FORMAT.formatIsoDate(chosen.filedIso) +
            (explicitRevision ? ', marked "' + (chosen.raw.note || 'Revised') + '"' : ', no revision label') +
            ': revenue ' +
            revAfter +
            ', profit ' +
            profAfter +
            ').',
          whatDone:
            'Used ' +
            (chosen.id || 'row #' + chosen.rowNumber) +
            ' for the latest financial view, charts, and growth calculations. Retained the original filing (' +
            (prevLatestOriginal.id || 'row #' + prevLatestOriginal.rowNumber) +
            ') in the timeline, chart marker, and entries list.',
          whatToVerify: explicitRevision
            ? 'Confirm the reason for the restatement (e.g. audit adjustment, revenue cut-off, or tax provision) and verify the revised board-approved financial statements.'
            : 'Check which filing was officially adopted at the AGM and whether the later submission supersedes the earlier one.',
          relatedIds: ordered.map((r) => r.id),
          relatedYears: [fy],
          relatedRows: ordered.map((r) => r.rowNumber),
        });
      }

      resolvedByFy.set(fy, {
        fy,
        fyStartYear: chosen.fyStartYear,
        activeRecord: chosen,
        originals,
        allRecords: ordered,
        isRevised: originals.length > 0,
        explicitRevision: originals.length > 0 ? isMarkedRevised(chosen) : false,
        revisionNote,
      });
    });

    return { resolvedByFy, revisions, accountsRecords };
  }

  function analyseAnnualReturns(uniqueRecords) {
    const returns = uniqueRecords
      .filter((r) => !r.isMalformed && r.rule && r.rule.category === 'annual_return' && r.reportedFinancialYear && r.fyStartYear !== null)
      .slice()
      .sort((a, b) => {
        if (a.fyStartYear !== b.fyStartYear) return a.fyStartYear - b.fyStartYear;
        return sortByDateThenRow(a, b);
      });

    const byFy = new Map();
    returns.forEach((rec) => {
      if (!byFy.has(rec.reportedFinancialYear)) byFy.set(rec.reportedFinancialYear, []);
      byFy.get(rec.reportedFinancialYear).push(rec);
    });

    return { returns, byFy };
  }

  function buildFinancialYearSpine(resolvedByFy, annualReturnData, uniqueRecords, issues) {
    const fyYears = [];
    resolvedByFy.forEach((entry) => fyYears.push(entry.fyStartYear));
    annualReturnData.returns.forEach((r) => fyYears.push(r.fyStartYear));

    // Also include derived-FY years for corporate events so timeline covers everything chronologically.
    const allEventYears = fyYears.slice();
    uniqueRecords.forEach((r) => {
      if (!r.isMalformed && r.fyStartYear !== null) {
        allEventYears.push(r.fyStartYear);
      }
    });

    if (allEventYears.length === 0) {
      return { years: [], missingAccountsYears: [], missingAnnualReturnYears: [], accountsRange: null };
    }

    const minEventYear = Math.min(...allEventYears);
    const maxEventYear = Math.max(...allEventYears);

    const accountsRange =
      fyYears.length > 0
        ? {
            minStartYear: Math.min(...Array.from(resolvedByFy.values()).map((e) => e.fyStartYear)),
            maxStartYear: Math.max(...Array.from(resolvedByFy.values()).map((e) => e.fyStartYear)),
          }
        : null;

    const accountsYearsList = Array.from(resolvedByFy.values()).map((e) => e.fyStartYear);
    const hasAccountsRange = accountsYearsList.length > 0;
    const minAcctYear = hasAccountsRange ? Math.min(...accountsYearsList) : null;
    const maxAcctYear = hasAccountsRange ? Math.max(...accountsYearsList) : null;

    const minReturnCheck =
      fyYears.length > 0 ? Math.min(...fyYears) : null;
    const maxReturnCheck =
      fyYears.length > 0 ? Math.max(...fyYears) : null;

    const eventsByFy = new Map();
    uniqueRecords.forEach((r) => {
      if (r.isMalformed || !r.financialYear) return;
      if (!eventsByFy.has(r.financialYear)) eventsByFy.set(r.financialYear, []);
      eventsByFy.get(r.financialYear).push(r);
    });

    const years = [];
    const missingAccountsYears = [];
    const missingAnnualReturnYears = [];

    for (let start = minEventYear; start <= maxEventYear; start += 1) {
      const fy = VALIDATE.fyFromStartYear(start);
      const acctEntry = resolvedByFy.get(fy) || null;
      const returnRecords = annualReturnData.byFy.get(fy) || [];
      const latestReturn = returnRecords.length > 0 ? returnRecords[returnRecords.length - 1] : null;
      const fyEvents = (eventsByFy.get(fy) || []).slice().sort(sortByDateThenRow);

      const inAccountsSpan = hasAccountsRange && start >= minAcctYear && start <= maxAcctYear;
      const inReturnSpan = minReturnCheck !== null && start >= minReturnCheck && start <= maxReturnCheck;

      const isMissingAccounts = inAccountsSpan && !acctEntry;
      const isMissingAnnualReturn = inReturnSpan && returnRecords.length === 0;

      if (isMissingAccounts) missingAccountsYears.push(fy);
      if (isMissingAnnualReturn) missingAnnualReturnYears.push(fy);

      const active = acctEntry ? acctEntry.activeRecord : null;
      const revInr = active && typeof active.convertedInr.revenue === 'number' ? active.convertedInr.revenue : null;
      const profitInr = active && typeof active.convertedInr.profit === 'number' ? active.convertedInr.profit : null;
      const prevOriginal = acctEntry && acctEntry.originals.length > 0 ? acctEntry.originals[acctEntry.originals.length - 1] : null;
      const origRevInr =
        prevOriginal && typeof prevOriginal.convertedInr.revenue === 'number'
          ? prevOriginal.convertedInr.revenue
          : null;
      const origProfitInr =
        prevOriginal && typeof prevOriginal.convertedInr.profit === 'number'
          ? prevOriginal.convertedInr.profit
          : null;

      const marginPct =
        revInr !== null && revInr > 0 && profitInr !== null ? (profitInr / revInr) * 100 : null;

      const shareholders =
        latestReturn && typeof latestReturn.raw.shareholders === 'number' ? latestReturn.raw.shareholders : null;

      // Flag unconvertible accounts (missing/unknown unit).
      const hasUnconvertedAmounts =
        Boolean(active) && (revInr === null || profitInr === null);

      years.push({
        fy,
        fyStartYear: start,
        hasAccounts: Boolean(acctEntry),
        isMissingAccounts,
        inAccountsSpan,
        hasAnnualReturn: returnRecords.length > 0,
        isMissingAnnualReturn,
        inReturnSpan,
        activeRecord: active,
        originalRecords: acctEntry ? acctEntry.originals : [],
        allAccountRecords: acctEntry ? acctEntry.allRecords : [],
        isRevised: acctEntry ? acctEntry.isRevised : false,
        explicitRevision: acctEntry ? acctEntry.explicitRevision : false,
        revisionNote: acctEntry ? acctEntry.revisionNote : null,
        revenueInr: revInr,
        profitInr,
        originalRevenueInr: origRevInr,
        originalProfitInr: origProfitInr,
        hasUnconvertedAmounts,
        isLoss: profitInr !== null && profitInr < 0,
        marginPct,
        shareholders,
        returnRecords,
        events: fyEvents,
        // Populated in revenue transition pass
        yoyChangePct: null,
        yoyRatio: null,
        yoyDirection: null, // 'up' | 'down' | 'flat' | null
        yoyExcludedReason: null,
        revenueNeedsChecking: false,
        revenueCheckDetail: null,
        priorReportedFy: null,
        priorGapYears: null,
        changeSincePriorReportedPct: null,
      });
    }

    // Record missing Accounts years as visible gap findings.
    missingAccountsYears.forEach((fy) => {
      const fyRow = years.find((y) => y.fy === fy);
      const nonAcctCount = fyRow ? fyRow.events.length : 0;
      addIssue(issues, {
        code: 'MISSING_ACCOUNTS_YEAR',
        category: 'gap',
        severity: 'high',
        title: 'Missing Accounts for FY ' + fy,
        whatFound:
          'No Accounts filing is present for FY ' +
          fy +
          ' (1 Apr ' +
          fy.slice(0, 4) +
          ' to 31 Mar 20' +
          fy.slice(5) +
          '), even though accounts exist for both earlier and later years.' +
          (nonAcctCount > 0
            ? ' Other filings (' + nonAcctCount + ') are recorded during this period, showing the company remained active.'
            : ''),
        whatDone:
          'Left FY ' +
          fy +
          ' blank as an explicit gap on the charts, table, and timeline. No figure was estimated, interpolated, or carried forward.',
        whatToVerify:
          'Confirm whether FY ' +
          fy +
          ' financial statements were filed separately, filed late under a different record, or omitted from this export.',
        relatedYears: [fy],
        relatedIds: fyRow ? fyRow.events.map((e) => e.id) : [],
      });
    });

    // Record missing Annual return filings as a single clean grouped gap finding.
    if (missingAnnualReturnYears.length > 0) {
      addIssue(issues, {
        code: 'MISSING_ANNUAL_RETURNS',
        category: 'gap',
        severity: 'medium',
        title:
          'Annual return missing for ' +
          missingAnnualReturnYears.length +
          ' ' +
          FORMAT.pluralize(missingAnnualReturnYears.length, 'year'),
        whatFound:
          'No Annual return filing appears for: ' +
          missingAnnualReturnYears.join(', ') +
          '. Shareholder counts cannot be tracked continuously across those years.',
        whatDone:
          'Marked those years as missing annual returns in the timeline and financial table. Shareholder counts are never carried forward as assumed fact.',
        whatToVerify:
          'Obtain the missing annual returns (e.g. Form MGT-7 / MGT-7A) to trace when and how ownership changed between reported snapshots.',
        relatedYears: missingAnnualReturnYears.slice(),
      });
    }

    return {
      years,
      missingAccountsYears,
      missingAnnualReturnYears,
      accountsRange: hasAccountsRange ? { minStartYear: minAcctYear, maxStartYear: maxAcctYear } : null,
    };
  }

  /*
   * Detects single-year revenue swings >= SETTINGS.thresholds.revenueSwingFactor (10x).
   * Transitions across missing FYs are never treated as YoY growth.
   */
  function analyseRevenueTransitions(years, issues) {
    const threshold = SETTINGS.thresholds.revenueSwingFactor;
    const flaggedTransitions = [];
    const validYoyTransitions = [];
    const reportedYears = years.filter((y) => y.hasAccounts && y.revenueInr !== null);

    for (let i = 0; i < reportedYears.length; i += 1) {
      const curr = reportedYears[i];
      if (i === 0) continue;
      const prev = reportedYears[i - 1];
      const yearSpan = curr.fyStartYear - prev.fyStartYear;

      curr.priorReportedFy = prev.fy;
      curr.priorGapYears = yearSpan;

      if (prev.revenueInr > 0 && curr.revenueInr >= 0) {
        const pct = ((curr.revenueInr - prev.revenueInr) / prev.revenueInr) * 100;
        if (yearSpan > 1) {
          curr.changeSincePriorReportedPct = pct;
          curr.yoyExcludedReason = 'Prior year missing (spans ' + yearSpan + ' years)';
          continue;
        }
        // Adjacent year (yearSpan === 1)
        const ratio =
          curr.revenueInr === 0
            ? Infinity
            : Math.max(curr.revenueInr / prev.revenueInr, prev.revenueInr / curr.revenueInr);
        const direction = curr.revenueInr > prev.revenueInr ? 'up' : curr.revenueInr < prev.revenueInr ? 'down' : 'flat';

        if (ratio >= threshold) {
          curr.yoyRatio = ratio;
          curr.yoyDirection = direction;
          curr.yoyExcludedReason = 'Change of ' + (Number.isFinite(ratio) ? FORMAT.formatRatio(ratio) : '≥10×') + ' (needs checking)';
          flaggedTransitions.push({ prev, curr, ratio, direction, pct });
        } else {
          curr.yoyChangePct = pct;
          curr.yoyRatio = ratio;
          curr.yoyDirection = direction;
          validYoyTransitions.push({ prev, curr, ratio, direction, pct });
        }
      }
    }

    // Determine which specific FY bars should carry the "Needs checking" marker.
    // Generic rule: if a flagged transition lands on Y, check whether Y is an outlier flanked
    // by another flagged transition whose outer neighbours (prev & next) agree within < 10x.
    flaggedTransitions.forEach((tr) => {
      const prevFlagged = flaggedTransitions.find((other) => other.curr === tr.prev);
      if (prevFlagged && prevFlagged.prev.revenueInr > 0 && tr.curr.revenueInr > 0) {
        const outerRatio = Math.max(
          tr.curr.revenueInr / prevFlagged.prev.revenueInr,
          prevFlagged.prev.revenueInr / tr.curr.revenueInr
        );
        if (outerRatio < threshold) {
          // The middle year (tr.prev) is the outlier; tr.curr merely rebounds back toward trend.
          tr.prev.revenueNeedsChecking = true;
          if (tr.prev.activeRecord) tr.prev.activeRecord.needsChecking = true;
          tr.curr.revenueCheckDetail =
            'Excluded from YoY growth because prior year FY ' +
            tr.prev.fy +
            ' (' +
            FORMAT.formatInr(tr.prev.revenueInr, 'lakhs') +
            ') is flagged as needing checking; compared with FY ' +
            prevFlagged.prev.fy +
            ', FY ' +
            tr.curr.fy +
            ' is ' +
            FORMAT.formatPercent(((tr.curr.revenueInr - prevFlagged.prev.revenueInr) / prevFlagged.prev.revenueInr) * 100) +
            ' over 2 years.';
          return;
        }
      }
      tr.curr.revenueNeedsChecking = true;
      if (tr.curr.activeRecord) tr.curr.activeRecord.needsChecking = true;
    });

    flaggedTransitions.forEach((tr) => {
      const prevLabel = FORMAT.formatInr(tr.prev.revenueInr, 'lakhs');
      const currLabel = FORMAT.formatInr(tr.curr.revenueInr, 'lakhs');
      const verb = tr.direction === 'down' ? 'dropped' : 'jumped';
      const ratioStr = Number.isFinite(tr.ratio) ? FORMAT.formatRatio(tr.ratio) : 'more than ' + threshold + '× (to zero)';
      const isPossibleUnitMismatch =
        (tr.direction === 'down' && tr.ratio >= 50 && tr.ratio <= 200) ||
        (tr.direction === 'up' && tr.ratio >= 50 && tr.ratio <= 200);
      const isReboundFromOutlier =
        !tr.curr.revenueNeedsChecking && tr.prev.revenueNeedsChecking;

      addIssue(issues, {
        code: 'REVENUE_SWING_10X',
        category: 'verify',
        severity: 'high',
        title:
          'FY ' +
          tr.prev.fy +
          ' to FY ' +
          tr.curr.fy +
          ' revenue ' +
          verb +
          ' ' +
          ratioStr +
          ' — needs checking',
        whatFound:
          'Reported revenue ' +
          verb +
          ' from ' +
          prevLabel +
          ' (FY ' +
          tr.prev.fy +
          ') to ' +
          currLabel +
          ' (FY ' +
          tr.curr.fy +
          '), a ' +
          ratioStr +
          ' change — above the ' +
          threshold +
          '× threshold.' +
          (isReboundFromOutlier
            ? ' Because FY ' + tr.prev.fy + ' itself is flagged as an extreme drop, this rebound swing is also excluded from YoY growth.'
            : ''),
        whatDone:
          'Marked "' +
          SETTINGS.labels.needsCheckingLabel +
          '" and excluded this transition from all YoY growth claims. Reported values were kept untouched — nothing was rescaled or corrected.',
        whatToVerify:
          'Check the signed financial statements for FY ' +
          (isReboundFromOutlier ? tr.prev.fy : tr.curr.fy) +
          ', paying close attention to the reported unit (rupees vs lakhs vs crores)' +
          (isPossibleUnitMismatch && !isReboundFromOutlier
            ? ' — a ~100× shift often indicates a crores-vs-lakhs or rupees-vs-lakhs unit entry mistake, though it must be verified against the original filing.'
            : '.') +
          ' Also check for exceptional events such as business restructuring or partial-year operations.',
        relatedIds: [
          tr.prev.activeRecord ? tr.prev.activeRecord.id : null,
          tr.curr.activeRecord ? tr.curr.activeRecord.id : null,
        ],
        relatedYears: [tr.prev.fy, tr.curr.fy],
        relatedRows: [
          tr.prev.activeRecord ? tr.prev.activeRecord.rowNumber : null,
          tr.curr.activeRecord ? tr.curr.activeRecord.rowNumber : null,
        ],
      });
    });

    // Also note valid sharp changes (e.g., 3x to <10x) or revenue dips as business changes.
    validYoyTransitions.forEach((tr) => {
      if (tr.curr.revenueInr < tr.prev.revenueInr) {
        addIssue(issues, {
          code: 'REVENUE_DECLINE',
          category: 'business_change',
          severity: 'info',
          title: 'Revenue dipped in FY ' + tr.curr.fy + ' (' + FORMAT.formatPercent(tr.pct) + ')',
          whatFound:
            'Revenue moved from ' +
            FORMAT.formatInr(tr.prev.revenueInr, 'lakhs') +
            ' in FY ' +
            tr.prev.fy +
            ' to ' +
            FORMAT.formatInr(tr.curr.revenueInr, 'lakhs') +
            ' in FY ' +
            tr.curr.fy +
            '.',
          whatDone: 'Included in growth metrics as a normal adjacent-year comparison (below the ' + threshold + '× checking threshold).',
          whatToVerify: 'Review management commentary or external market conditions (e.g., demand slowdown or pricing shifts) if investigating operational performance.',
          relatedIds: [tr.curr.activeRecord ? tr.curr.activeRecord.id : null],
          relatedYears: [tr.prev.fy, tr.curr.fy],
        });
      }
    });

    return { flaggedTransitions, validYoyTransitions };
  }

  function analyseLoans(uniqueRecords, issues) {
    const registered = uniqueRecords
      .filter((r) => !r.isMalformed && r.rule && r.rule.category === 'loan_open')
      .slice()
      .sort(sortByDateThenRow);
    const repaid = uniqueRecords
      .filter((r) => !r.isMalformed && r.rule && r.rule.category === 'loan_repaid')
      .slice()
      .sort(sortByDateThenRow);

    const usedReg = new Set();
    const loans = [];

    // Match repayments to registrations by normalised lender name + matching amount (fallback to lender).
    repaid.forEach((rep) => {
      const lenderKey = typeof rep.raw.lender === 'string' ? rep.raw.lender.trim().toLowerCase() : '';
      const repAmt = rep.convertedInr.amount_inr;

      let matchIdx = registered.findIndex((reg, idx) => {
        if (usedReg.has(idx)) return false;
        const regLender = typeof reg.raw.lender === 'string' ? reg.raw.lender.trim().toLowerCase() : '';
        return regLender === lenderKey && lenderKey !== '' && reg.convertedInr.amount_inr === repAmt;
      });

      if (matchIdx === -1 && lenderKey !== '') {
        matchIdx = registered.findIndex((reg, idx) => {
          if (usedReg.has(idx)) return false;
          const regLender = typeof reg.raw.lender === 'string' ? reg.raw.lender.trim().toLowerCase() : '';
          return regLender === lenderKey;
        });
      }

      if (matchIdx !== -1) {
        usedReg.add(matchIdx);
        const reg = registered[matchIdx];
        const diffDays =
          reg.filedIso && rep.filedIso ? FORMAT.daysBetweenIso(reg.filedIso, rep.filedIso) : null;
        const repaidBeforeRegistered = diffDays !== null && diffDays < 0;
        const amountMismatch =
          typeof reg.convertedInr.amount_inr === 'number' &&
          typeof repAmt === 'number' &&
          reg.convertedInr.amount_inr !== repAmt;

        loans.push({
          lender: reg.raw.lender || rep.raw.lender || 'Unknown lender',
          registeredRecord: reg,
          repaidRecord: rep,
          registeredDate: reg.filedIso,
          repaidDate: rep.filedIso,
          registeredAmountInr: reg.convertedInr.amount_inr,
          repaidAmountInr: repAmt,
          diffDays,
          status: repaidBeforeRegistered ? 'date_order_error' : amountMismatch ? 'amount_mismatch' : 'repaid',
          repaidBeforeRegistered,
          amountMismatch,
        });

        if (repaidBeforeRegistered) {
          const daysEarlier = Math.abs(diffDays);
          addIssue(issues, {
            code: 'LOAN_REPAID_BEFORE_REGISTERED',
            category: 'data_error',
            severity: 'high',
            title:
              'Loan repayment dated before registration (' +
              (reg.raw.lender || 'lender') +
              ')',
            whatFound:
              'Loan repayment ' +
              (rep.id || 'row #' + rep.rowNumber) +
              ' for ' +
              (reg.raw.lender || 'the lender') +
              ' (' +
              FORMAT.formatInr(repAmt, 'auto') +
              ') is dated ' +
              FORMAT.formatIsoDate(rep.filedIso) +
              ' — ' +
              daysEarlier +
              ' days before loan registration ' +
              (reg.id || 'row #' + reg.rowNumber) +
              ' dated ' +
              FORMAT.formatIsoDate(reg.filedIso) +
              '.',
            whatDone:
              'Preserved both dates exactly as filed without reordering or altering them. Flagged as a chronological error on the loan record and timeline.',
            whatToVerify:
              'Check the loan agreement, bank sanction/closure letter, and statutory charge filing receipts to determine whether the registration was filed late or whether a filing date was entered incorrectly.',
            relatedIds: [rep.id, reg.id],
            relatedYears: uniqueStrings([rep.financialYear, reg.financialYear]),
            relatedRows: [rep.rowNumber, reg.rowNumber],
          });
        } else if (amountMismatch) {
          addIssue(issues, {
            code: 'LOAN_AMOUNT_MISMATCH',
            category: 'verify',
            severity: 'medium',
            title: 'Loan repayment amount differs from registered amount',
            whatFound:
              'Registered amount for ' +
              (reg.raw.lender || 'lender') +
              ' was ' +
              FORMAT.formatInr(reg.convertedInr.amount_inr, 'auto') +
              ' (' +
              (reg.id || '') +
              '), while repayment recorded ' +
              FORMAT.formatInr(repAmt, 'auto') +
              ' (' +
              (rep.id || '') +
              ').',
            whatDone: 'Kept both reported figures unchanged and flagged the variance.',
            whatToVerify: 'Confirm whether this was a partial repayment, included accrued interest/charges, or reflects a data-entry error.',
            relatedIds: [reg.id, rep.id],
            relatedYears: uniqueStrings([reg.financialYear, rep.financialYear]),
          });
        }
      } else {
        loans.push({
          lender: rep.raw.lender || 'Unknown lender',
          registeredRecord: null,
          repaidRecord: rep,
          registeredDate: null,
          repaidDate: rep.filedIso,
          registeredAmountInr: null,
          repaidAmountInr: repAmt,
          diffDays: null,
          status: 'unmatched_repayment',
          repaidBeforeRegistered: false,
          amountMismatch: false,
        });
        addIssue(issues, {
          code: 'LOAN_REPAID_NO_REGISTRATION',
          category: 'verify',
          severity: 'medium',
          title: 'Loan repayment without matching registration (' + (rep.raw.lender || 'lender') + ')',
          whatFound:
            'Repayment ' +
            (rep.id || 'row #' + rep.rowNumber) +
            ' of ' +
            FORMAT.formatInr(repAmt, 'auto') +
            ' on ' +
            FORMAT.formatIsoDate(rep.filedIso) +
            ' has no matching Loan registered filing in this file.',
          whatDone: 'Listed the repayment as recorded and marked it unmatched.',
          whatToVerify: 'Verify whether the original charge creation filing is missing from the export or recorded under a slightly different lender name.',
          relatedIds: [rep.id],
          relatedYears: uniqueStrings([rep.financialYear]),
        });
      }
    });

    registered.forEach((reg, idx) => {
      if (usedReg.has(idx)) return;
      loans.push({
        lender: reg.raw.lender || 'Unknown lender',
        registeredRecord: reg,
        repaidRecord: null,
        registeredDate: reg.filedIso,
        repaidDate: null,
        registeredAmountInr: reg.convertedInr.amount_inr,
        repaidAmountInr: null,
        diffDays: null,
        status: 'open',
        repaidBeforeRegistered: false,
        amountMismatch: false,
      });
    });

    return loans;
  }

  function analyseDirectors(uniqueRecords, issues) {
    const events = [];
    const boardMap = new Map(); // nameKey -> { name, status, joinedDate, leftDate, history }

    function ensureDirector(name) {
      const clean = String(name).trim();
      const key = clean.toLowerCase();
      if (!boardMap.has(key)) {
        boardMap.set(key, { name: clean, active: false, joinedDate: null, leftDate: null, events: [] });
      }
      return boardMap.get(key);
    }

    const sorted = uniqueRecords.slice().sort(sortByDateThenRow);

    sorted.forEach((rec) => {
      if (rec.isMalformed || !rec.rule) return;
      if (rec.rule.category === 'incorporation' && Array.isArray(rec.raw.directors)) {
        rec.raw.directors.forEach((name) => {
          if (typeof name !== 'string' || !name.trim()) return;
          const d = ensureDirector(name);
          d.active = true;
          d.joinedDate = d.joinedDate || rec.filedIso;
          d.events.push({ type: 'appointed_at_incorporation', date: rec.filedIso, id: rec.id });
          events.push({ type: 'incorporation', name: d.name, date: rec.filedIso, id: rec.id, fy: rec.financialYear });
        });
      } else if (rec.rule.category === 'director_join' && typeof rec.raw.name === 'string' && rec.raw.name.trim()) {
        const d = ensureDirector(rec.raw.name);
        d.active = true;
        d.joinedDate = d.joinedDate || rec.filedIso;
        d.events.push({ type: 'joined', date: rec.filedIso, id: rec.id });
        events.push({ type: 'joined', name: d.name, date: rec.filedIso, id: rec.id, fy: rec.financialYear });
      } else if (rec.rule.category === 'director_leave' && typeof rec.raw.name === 'string' && rec.raw.name.trim()) {
        const d = ensureDirector(rec.raw.name);
        d.active = false;
        d.leftDate = rec.filedIso;
        d.events.push({ type: 'left', date: rec.filedIso, id: rec.id });
        events.push({ type: 'left', name: d.name, date: rec.filedIso, id: rec.id, fy: rec.financialYear });
      }
    });

    // Detect same-day board transitions (e.g. one director exits and another joins same date).
    const transitionsByDate = new Map();
    events
      .filter((e) => e.type === 'joined' || e.type === 'left')
      .forEach((e) => {
        if (!e.date) return;
        if (!transitionsByDate.has(e.date)) transitionsByDate.set(e.date, { joined: [], left: [], ids: [], fy: e.fy });
        const bucket = transitionsByDate.get(e.date);
        if (e.type === 'joined') bucket.joined.push(e.name);
        if (e.type === 'left') bucket.left.push(e.name);
        bucket.ids.push(e.id);
      });

    transitionsByDate.forEach((bucket, isoDate) => {
      if (bucket.left.length > 0 && bucket.joined.length > 0) {
        addIssue(issues, {
          code: 'BOARD_TRANSITION',
          category: 'business_change',
          severity: 'info',
          title: 'Director handover on ' + FORMAT.formatIsoDate(isoDate),
          whatFound:
            bucket.left.join(', ') +
            ' left and ' +
            bucket.joined.join(', ') +
            ' joined on ' +
            FORMAT.formatIsoDate(isoDate) +
            '.',
          whatDone: 'Recorded both filings in the board timeline and updated the current board view.',
          whatToVerify:
            'Normal governance transition. Confirm board resolution and statutory DIR-12 filings if conducting due diligence.',
          relatedIds: bucket.ids,
          relatedYears: bucket.fy ? [bucket.fy] : [],
        });
      }
    });

    const directors = Array.from(boardMap.values());
    const activeDirectors = directors.filter((d) => d.active);
    const formerDirectors = directors.filter((d) => !d.active);

    return { directors, activeDirectors, formerDirectors, events };
  }

  function analyseCapital(uniqueRecords, issues) {
    const events = [];
    let totalCapitalInr = 0;
    let hasCapitalData = false;

    uniqueRecords
      .slice()
      .sort(sortByDateThenRow)
      .forEach((rec) => {
        if (rec.isMalformed || !rec.rule) return;
        if (rec.rule.category === 'incorporation' && typeof rec.convertedInr.capital_inr === 'number') {
          hasCapitalData = true;
          totalCapitalInr += rec.convertedInr.capital_inr;
          events.push({
            type: 'incorporation',
            date: rec.filedIso,
            id: rec.id,
            fy: rec.financialYear,
            amountInr: rec.convertedInr.capital_inr,
            shares: null,
            impliedPricePerShare: null,
          });
        } else if (rec.rule.category === 'equity' && typeof rec.convertedInr.raised_inr === 'number') {
          hasCapitalData = true;
          totalCapitalInr += rec.convertedInr.raised_inr;
          const shares = typeof rec.raw.shares === 'number' && rec.raw.shares > 0 ? rec.raw.shares : null;
          const impliedPrice = shares ? rec.convertedInr.raised_inr / shares : null;
          events.push({
            type: 'share_allotment',
            date: rec.filedIso,
            id: rec.id,
            fy: rec.financialYear,
            amountInr: rec.convertedInr.raised_inr,
            shares,
            impliedPricePerShare: impliedPrice,
          });

          addIssue(issues, {
            code: 'SHARE_ALLOTMENT',
            category: 'business_change',
            severity: 'info',
            title: 'Fresh equity capital raised (' + FORMAT.formatInr(rec.convertedInr.raised_inr, 'auto') + ')',
            whatFound:
              'Issued ' +
              (shares !== null ? FORMAT.formatNumberIndian(shares, 0, true) + ' shares' : 'new shares') +
              ' raising ' +
              FORMAT.formatInr(rec.convertedInr.raised_inr, 'auto') +
              (impliedPrice !== null ? ' (implied ₹' + FORMAT.formatNumberIndian(impliedPrice, 2, true) + ' per share)' : '') +
              ' on ' +
              FORMAT.formatIsoDate(rec.filedIso) +
              '.',
            whatDone: 'Added to cumulative capital raised in the summary and timeline.',
            whatToVerify: 'Confirm allotment list (PAS-3) and whether premium/valuation report applied if reviewing shareholding dilution.',
            relatedIds: [rec.id],
            relatedYears: rec.financialYear ? [rec.financialYear] : [],
          });
        }
      });

    return { hasCapitalData, totalCapitalInr, events };
  }

  function analyseShareholders(years, issues) {
    const snapshots = years
      .filter((y) => y.shareholders !== null)
      .map((y) => ({ fy: y.fy, count: y.shareholders, record: y.returnRecords[y.returnRecords.length - 1] }));

    for (let i = 1; i < snapshots.length; i += 1) {
      const prev = snapshots[i - 1];
      const curr = snapshots[i];
      const delta = curr.count - prev.count;
      const factor = prev.count > 0 ? curr.count / prev.count : Infinity;
      if (Math.abs(delta) >= SETTINGS.thresholds.shareholderJumpDelta && (factor >= SETTINGS.thresholds.shareholderJumpFactor || prev.count / Math.max(curr.count, 1) >= SETTINGS.thresholds.shareholderJumpFactor)) {
        addIssue(issues, {
          code: 'SHAREHOLDER_COUNT_JUMP',
          category: 'business_change',
          severity: 'info',
          title: 'Shareholder count changed from ' + prev.count + ' to ' + curr.count + ' (FY ' + curr.fy + ')',
          whatFound:
            'Reported shareholders moved from ' +
            prev.count +
            ' (FY ' +
            prev.fy +
            ') to ' +
            curr.count +
            ' (FY ' +
            curr.fy +
            '). Intermediate annual returns may be missing, so the exact entry year is not visible in this file.',
          whatDone: 'Recorded both snapshots exactly as filed without interpolating intermediate years.',
          whatToVerify: 'Check share transfer / allotment registers and missing annual returns to confirm who joined and when.',
          relatedIds: [prev.record ? prev.record.id : null, curr.record ? curr.record.id : null],
          relatedYears: [prev.fy, curr.fy],
        });
      }
    }

    return snapshots;
  }

  function analyseLossesAndFilingTiming(years, issues) {
    const lossYears = years.filter((y) => y.isLoss);
    if (lossYears.length > 0) {
      addIssue(issues, {
        code: 'LOSS_YEARS',
        category: 'business_change',
        severity: 'info',
        title:
          lossYears.length === 1
            ? 'Loss reported in FY ' + lossYears[0].fy
            : 'Losses reported in ' + lossYears.length + ' financial years',
        whatFound:
          'Negative profit was reported in: ' +
          lossYears
            .map((y) => 'FY ' + y.fy + ' (' + FORMAT.formatInr(y.profitInr, 'lakhs', { tagLoss: true }) + ')')
            .join(', ') +
          '.',
        whatDone:
          'Marked losses using negative signs, "(Loss)" text labels, downward indicators, and hatched bars below zero — never colour alone.',
        whatToVerify:
          'Losses can be completely normal (for example, early-stage setup costs or external downturns). Confirm operational drivers in the audited notes if needed.',
        relatedYears: lossYears.map((y) => y.fy),
        relatedIds: lossYears.map((y) => (y.activeRecord ? y.activeRecord.id : null)),
      });
    }

    // Observe delayed Accounts filings factually (month > April+8 i.e. after November following FY end).
    years.forEach((y) => {
      if (!y.activeRecord || !y.activeRecord.filedIso) return;
      const fyEndYear = y.fyStartYear + 1;
      const fyEndIso = fyEndYear + '-03-31';
      const daysAfterEnd = FORMAT.daysBetweenIso(fyEndIso, y.activeRecord.filedIso);
      const monthsApprox = daysAfterEnd !== null ? daysAfterEnd / 30.44 : null;
      if (monthsApprox !== null && monthsApprox > SETTINGS.thresholds.lateFilingMonthsAfterFyEnd && !y.isRevised) {
        addIssue(issues, {
          code: 'DELAYED_ACCOUNTS_FILING',
          category: 'verify',
          severity: 'low',
          title: 'FY ' + y.fy + ' accounts filed later than usual (' + FORMAT.formatIsoDate(y.activeRecord.filedIso) + ')',
          whatFound:
            'FY ' +
            y.fy +
            ' accounts (' +
            (y.activeRecord.id || '') +
            ') were filed on ' +
            FORMAT.formatIsoDate(y.activeRecord.filedIso) +
            ', about ' +
            Math.round(monthsApprox * 10) / 10 +
            ' months after financial year end (31 Mar ' +
            fyEndYear +
            ').',
          whatDone: 'Kept the filing in FY ' + y.fy + ' (by reported financial year, not filing date) and noted the timing.',
          whatToVerify: 'Check whether an official statutory filing extension applied for FY ' + y.fy + ' or whether additional fees were paid.',
          relatedIds: [y.activeRecord.id],
          relatedYears: [y.fy],
        });
      }
    });

    return lossYears;
  }

  function recordValidationIssues(validation, issues) {
    // 1. Exact duplicates (grouped cleanly so one duplicate pair creates one clear card).
    validation.duplicateGroups.forEach((group) => {
      const rows = group.allRows.map((r) => r.rowNumber);
      const dupeCount = group.duplicates.length;
      const rawDateList = group.allRows
        .map((r) => 'row #' + r.rowNumber + ': "' + (r.filedRaw || '—') + '"')
        .join(', ');

      addIssue(issues, {
        code: 'EXACT_DUPLICATE',
        category: 'data_error',
        severity: 'medium',
        title:
          'Exact duplicate entry: ' +
          (group.id || 'row #' + group.canonical.rowNumber) +
          ' (appears ' +
          group.allRows.length +
          ' times)',
        whatFound:
          (group.id || 'This filing') +
          ' (' +
          (group.canonical.form || 'record') +
          (group.canonical.reportedFinancialYear ? ', FY ' + group.canonical.reportedFinancialYear : '') +
          ') appears ' +
          group.allRows.length +
          ' times with identical values after standardising the date (' +
          rawDateList +
          ').',
        whatDone:
          'Counted once in totals, charts, and unique filing counts (kept row #' +
          group.canonical.rowNumber +
          ' as the primary copy' +
          (group.hasDateFormatDiff ? ' because it uses standard YYYY-MM-DD' : '') +
          '). All ' +
          group.allRows.length +
          ' rows remain visible in the entries list (' +
          dupeCount +
          ' marked Duplicate).',
        whatToVerify:
          'Confirm why the export contains a repeated entry and de-duplicate in the source system if unintended.',
        relatedIds: [group.id],
        relatedYears: group.canonical.financialYear ? [group.canonical.financialYear] : [],
        relatedRows: rows,
      });
    });

    // 2. Conflicting duplicate IDs (same ID, different payloads).
    validation.conflictingIdGroups.forEach((group) => {
      addIssue(issues, {
        code: 'CONFLICTING_ID',
        category: 'data_error',
        severity: 'high',
        title: 'Conflicting records share filing ID ' + group.id,
        whatFound:
          'ID "' +
          group.id +
          '" appears on ' +
          group.rows.length +
          ' rows (#' +
          group.rows.map((r) => r.rowNumber).join(', #') +
          ') with different contents.',
        whatDone: 'Did NOT deduplicate or drop either row. Kept every row separate and visible for manual reconciliation.',
        whatToVerify: 'Inspect each row\'s raw fields against the original statutory portal to confirm which values are authentic.',
        relatedIds: [group.id],
        relatedRows: group.rows.map((r) => r.rowNumber),
      });
    });

    // 3. Non-ISO DD/MM/YYYY date flags.
    validation.records.forEach((rec) => {
      if (rec.dateInfo && rec.dateInfo.flagged) {
        addIssue(issues, {
          code: 'NON_ISO_DATE',
          category: 'verify',
          severity: rec.dateInfo.ambiguousDayMonth ? 'medium' : 'low',
          title:
            'Non-standard date format on ' +
            (rec.id || 'row #' + rec.rowNumber) +
            ' ("' +
            rec.filedRaw +
            '")',
          whatFound: rec.dateInfo.message,
          whatDone:
            'Converted to ISO ' +
            rec.dateInfo.iso +
            ' (' +
            FORMAT.formatIsoDate(rec.dateInfo.iso) +
            ') for sorting and duplicate checks while preserving the original "' +
            rec.filedRaw +
            '" string in the raw record view.',
          whatToVerify: rec.dateInfo.ambiguousDayMonth
            ? 'Double-check whether this filing date was day-first (DD/MM/YYYY) or month-first (MM/DD/YYYY).'
            : 'Confirm the original source date format; day > 12 makes DD/MM/YYYY unambiguous here.',
          relatedIds: [rec.id],
          relatedYears: rec.financialYear ? [rec.financialYear] : [],
          relatedRows: [rec.rowNumber],
        });
      }
    });

    // 4. Other record-level validation flags (malformed rows, missing/unknown unit, bad dates, missing fields, unknown forms).
    const handledCodes = new Set(['EXACT_DUPLICATE', 'CONFLICTING_ID', 'NON_ISO_DATE']);
    validation.records.forEach((rec) => {
      rec.flags.forEach((flag) => {
        if (handledCodes.has(flag.code)) return;
        const idLabel = rec.id || 'row #' + rec.rowNumber;
        addIssue(issues, {
          code: flag.code,
          category: flag.category || 'data_error',
          severity: flag.severity || 'medium',
          title: flagTitleForCode(flag.code, idLabel),
          whatFound: flag.message,
          whatDone: flagWhatDoneForCode(flag.code),
          whatToVerify: flagWhatToVerifyForCode(flag.code),
          relatedIds: [rec.id],
          relatedYears: rec.financialYear ? [rec.financialYear] : [],
          relatedRows: [rec.rowNumber],
        });
      });
    });
  }

  function flagTitleForCode(code, idLabel) {
    const map = {
      MALFORMED_RECORD: 'Unreadable record at ' + idLabel,
      MISSING_ID: 'Missing filing ID at ' + idLabel,
      MISSING_FORM: 'Missing form type on ' + idLabel,
      UNKNOWN_FORM: 'Unrecognised filing form on ' + idLabel,
      MISSING_DATE: 'Missing filing date on ' + idLabel,
      INVALID_DATE: 'Invalid calendar date on ' + idLabel,
      INVALID_DATE_FORMAT: 'Unrecognised date format on ' + idLabel,
      INVALID_FY: 'Invalid financial year on ' + idLabel,
      INVALID_FY_FORMAT: 'Invalid financial year format on ' + idLabel,
      INVALID_FY_RANGE: 'Financial year does not span 1 year on ' + idLabel,
      MISSING_FY: 'Missing financial year on ' + idLabel,
      MISSING_FIELD: 'Missing required field on ' + idLabel,
      INVALID_ARRAY_FIELD: 'Invalid list field on ' + idLabel,
      INVALID_NUMBER: 'Invalid numeric value on ' + idLabel,
      NEGATIVE_VALUE: 'Negative reported value on ' + idLabel,
      NON_INTEGER_COUNT: 'Non-integer count on ' + idLabel,
      MISSING_UNIT: 'Missing unit on ' + idLabel,
      INVALID_UNIT_TYPE: 'Unreadable unit on ' + idLabel,
      UNKNOWN_UNIT: 'Unknown unit on ' + idLabel,
    };
    return map[code] || 'Issue on ' + idLabel;
  }

  function flagWhatDoneForCode(code) {
    if (code === 'UNKNOWN_UNIT' || code === 'MISSING_UNIT' || code === 'INVALID_UNIT_TYPE') {
      return 'Did NOT convert the reported figures to INR. Kept the raw numbers intact and excluded this filing from INR totals and charts.';
    }
    if (code === 'MALFORMED_RECORD') {
      return 'Skipped this row during calculations while keeping all other valid rows working normally. Listed in the entries table.';
    }
    if (code === 'UNKNOWN_FORM') {
      return 'Kept the filing visible in the entries list and timeline without applying unconfigured analysis rules.';
    }
    if (code === 'INVALID_NUMBER') {
      return 'Left the field unconverted and excluded it from calculations. No estimate was substituted.';
    }
    return 'Preserved the source value unchanged and continued processing all other records normally.';
  }

  function flagWhatToVerifyForCode(code) {
    if (code === 'UNKNOWN_UNIT' || code === 'MISSING_UNIT' || code === 'INVALID_UNIT_TYPE') {
      return 'Confirm the intended unit (rupees, lakhs, or crores) on the original filing before comparing figures across years.';
    }
    if (code === 'UNKNOWN_FORM') {
      return 'Review the filing manually, or add a rule for this form type in src/config/settings.js.';
    }
    if (code === 'INVALID_DATE' || code === 'INVALID_DATE_FORMAT' || code === 'MISSING_DATE') {
      return 'Verify the actual filing date from the acknowledgement receipt.';
    }
    return 'Compare this row with the source filing document to confirm or correct the upstream export.';
  }

  function computeSummaryMetrics(years, validation, directorData, capitalData, shareholdersData, loanData, issues) {
    const acctYears = years.filter((y) => y.hasAccounts && y.revenueInr !== null);
    const firstAcct = acctYears.length > 0 ? acctYears[0] : null;
    const latestAcct = acctYears.length > 0 ? acctYears[acctYears.length - 1] : null;

    // Cumulative growth between earliest and latest reported FY (only if neither endpoint is flagged).
    let cumulativeGrowth = null;
    if (
      firstAcct &&
      latestAcct &&
      firstAcct !== latestAcct &&
      firstAcct.revenueInr > 0 &&
      !firstAcct.revenueNeedsChecking &&
      !latestAcct.revenueNeedsChecking
    ) {
      const span = latestAcct.fyStartYear - firstAcct.fyStartYear;
      const multiple = latestAcct.revenueInr / firstAcct.revenueInr;
      const pct = ((latestAcct.revenueInr - firstAcct.revenueInr) / firstAcct.revenueInr) * 100;
      const cagrPct = span > 0 && multiple > 0 ? (Math.pow(multiple, 1 / span) - 1) * 100 : null;
      cumulativeGrowth = { fromFy: firstAcct.fy, toFy: latestAcct.fy, spanYears: span, multiple, pct, cagrPct };
    }

    // Last valid adjacent-year YoY transition (excluding >= 10x swings and missing-year spans).
    const validYoyYears = acctYears.filter((y) => y.yoyChangePct !== null);
    const lastValidYoy = validYoyYears.length > 0 ? validYoyYears[validYoyYears.length - 1] : null;

    // Check whether latest FY has a valid adjacent-year YoY comparison.
    const latestYoyStatus = latestAcct
      ? latestAcct.yoyChangePct !== null
        ? { status: 'valid', pct: latestAcct.yoyChangePct, fromFy: latestAcct.priorReportedFy, toFy: latestAcct.fy }
        : {
            status: 'excluded',
            reason: latestAcct.yoyExcludedReason || 'Not comparable',
            fromFy: latestAcct.priorReportedFy,
            toFy: latestAcct.fy,
          }
      : null;

    // Multi-year non-flagged anchor comparison for context when latest YoY is excluded due to a flagged prior year.
    let latestTwoYearContext = null;
    if (latestAcct && latestYoyStatus && latestYoyStatus.status === 'excluded' && acctYears.length >= 3) {
      const twoBack = acctYears[acctYears.length - 3];
      if (!twoBack.revenueNeedsChecking && twoBack.revenueInr > 0 && !latestAcct.revenueNeedsChecking) {
        const span = latestAcct.fyStartYear - twoBack.fyStartYear;
        const pct = ((latestAcct.revenueInr - twoBack.revenueInr) / twoBack.revenueInr) * 100;
        const ratio = Math.max(latestAcct.revenueInr / twoBack.revenueInr, twoBack.revenueInr / latestAcct.revenueInr);
        if (ratio < SETTINGS.thresholds.revenueSwingFactor) {
          latestTwoYearContext = { fromFy: twoBack.fy, toFy: latestAcct.fy, spanYears: span, pct };
        }
      }
    }

    const issueCounts = {
      total: issues.length,
      data_error: issues.filter((i) => i.category === 'data_error').length,
      verify: issues.filter((i) => i.category === 'verify').length,
      gap: issues.filter((i) => i.category === 'gap').length,
      business_change: issues.filter((i) => i.category === 'business_change').length,
      highSeverity: issues.filter((i) => i.severity === 'high').length,
    };

    const lossYears = years.filter((y) => y.isLoss);
    const flaggedYears = years.filter((y) => y.revenueNeedsChecking);
    const latestShareholders =
      shareholdersData.length > 0 ? shareholdersData[shareholdersData.length - 1] : null;
    const incorporationRec = validation.uniqueRecords.find(
      (r) => !r.isMalformed && r.rule && r.rule.category === 'incorporation'
    );

    return {
      incorporationDate: incorporationRec ? incorporationRec.filedIso : null,
      firstAcctFy: firstAcct ? firstAcct.fy : null,
      latestAcctFy: latestAcct ? latestAcct.fy : null,
      latestRevenueInr: latestAcct ? latestAcct.revenueInr : null,
      latestProfitInr: latestAcct ? latestAcct.profitInr : null,
      latestMarginPct: latestAcct ? latestAcct.marginPct : null,
      latestIsLoss: latestAcct ? latestAcct.isLoss : false,
      latestNeedsChecking: latestAcct ? latestAcct.revenueNeedsChecking : false,
      cumulativeGrowth,
      latestYoyStatus,
      lastValidYoy: lastValidYoy
        ? { fromFy: lastValidYoy.priorReportedFy, toFy: lastValidYoy.fy, pct: lastValidYoy.yoyChangePct }
        : null,
      latestTwoYearContext,
      totalCapitalInr: capitalData.hasCapitalData ? capitalData.totalCapitalInr : null,
      activeDirectorsCount: directorData.activeDirectors.length,
      formerDirectorsCount: directorData.formerDirectors.length,
      latestShareholders,
      lossYearsCount: lossYears.length,
      lossYearsList: lossYears.map((y) => y.fy),
      flaggedYearsList: flaggedYears.map((y) => y.fy),
      openLoansCount: loanData.filter((l) => l.status === 'open').length,
      loanErrorCount: loanData.filter((l) => l.repaidBeforeRegistered).length,
      issueCounts,
    };
  }

  function buildQuickTryTerms(validation, years, loans, directors, revisions) {
    const terms = [];
    const seen = new Set();
    const push = (label, query) => {
      const clean = typeof query === 'string' ? query.trim() : '';
      if (!clean || clean.length > 28) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      terms.push({ label: label || clean, query: clean });
    };

    if (validation.duplicateGroups.length > 0 && validation.duplicateGroups[0].id) {
      push(validation.duplicateGroups[0].id + ' (dup)', validation.duplicateGroups[0].id);
    }
    if (loans.length > 0 && loans[0].lender) {
      push(loans[0].lender, loans[0].lender);
    }
    if (revisions.length > 0) {
      push('FY ' + revisions[0].financialYear + ' revised', revisions[0].financialYear);
    }
    const flaggedYear = years.find((y) => y.revenueNeedsChecking);
    if (flaggedYear) {
      push('FY ' + flaggedYear.fy + ' check', flaggedYear.fy);
    }
    if (directors.directors.length > 0 && directors.directors[0].name) {
      push(directors.directors[0].name, directors.directors[0].name);
    }
    return terms.slice(0, 3);
  }

  function buildExecutiveStory(company, summary, years, missingAccountsYears, revisions, validation) {
    if (years.length === 0) {
      return {
        headline: company + ' — no structured timeline could be built yet.',
        headlinePrefix: company + ' — ',
        headlineAccent: 'needs review.',
        lead: 'Review the flagged records below to check date formats, filing types, or units.',
        callouts: [],
      };
    }

    const first = summary.firstAcctFy;
    const latest = summary.latestAcctFy;
    let headline;
    let headlinePrefix;
    let headlineAccent;
    if (first && latest && first !== latest && summary.latestRevenueInr !== null) {
      if (summary.cumulativeGrowth) {
        const baseHeadline =
          company +
          ' grew from ' +
          FORMAT.formatInr(years.find((y) => y.fy === first).revenueInr, 'auto') +
          ' to ' +
          FORMAT.formatInr(summary.latestRevenueInr, 'auto') +
          ' between FY ' +
          first +
          ' and FY ' +
          latest;
        if (summary.issueCounts.data_error > 0 || summary.flaggedYearsList.length > 0 || missingAccountsYears.length > 0) {
          headlinePrefix = baseHeadline + ' — ';
          headlineAccent = 'with key filings to verify.';
          headline = headlinePrefix + headlineAccent;
        } else {
          headlinePrefix = baseHeadline.slice(0, baseHeadline.indexOf('between')) ;
          headlineAccent = baseHeadline.slice(baseHeadline.indexOf('between')) + '.';
          headline = headlinePrefix + headlineAccent;
        }
      } else {
        headlinePrefix = company + ' reported ';
        headlineAccent = FORMAT.formatInr(summary.latestRevenueInr, 'auto') + ' in FY ' + latest + '.';
        headline =
          company +
          ' reported ' +
          FORMAT.formatInr(summary.latestRevenueInr, 'auto') +
          ' revenue in FY ' +
          latest +
          (summary.issueCounts.data_error > 0 || summary.flaggedYearsList.length > 0 || missingAccountsYears.length > 0
            ? ' — with key filings to verify.'
            : '.');
        if (summary.issueCounts.data_error > 0 || summary.flaggedYearsList.length > 0 || missingAccountsYears.length > 0) {
          headlinePrefix =
            company +
            ' reported ' +
            FORMAT.formatInr(summary.latestRevenueInr, 'auto') +
            ' revenue in FY ' +
            latest +
            ' — ';
          headlineAccent = 'with key filings to verify.';
        }
      }
    } else if (latest && summary.latestRevenueInr !== null) {
      headlinePrefix = company + ' reported ';
      headlineAccent = FORMAT.formatInr(summary.latestRevenueInr, 'auto') + ' in FY ' + latest + '.';
      headline = headlinePrefix + headlineAccent;
    } else {
      headlinePrefix = company + ' has ';
      headlineAccent =
        validation.counts.uniqueFilings +
        ' unique ' +
        FORMAT.pluralize(validation.counts.uniqueFilings, 'filing') +
        ' on record.';
      headline = headlinePrefix + headlineAccent;
    }

    const sentences = [];
    if (summary.latestProfitInr !== null && latest) {
      sentences.push(
        'Latest reported ' +
          (summary.latestIsLoss ? 'loss' : 'profit') +
          ' was ' +
          FORMAT.formatInr(summary.latestProfitInr, 'auto', { tagLoss: true }) +
          (summary.latestMarginPct !== null
            ? ' (' + FORMAT.formatPercent(summary.latestMarginPct, { showPlus: false }) + ' net margin)'
            : '') +
          '.'
      );
    }
    if (summary.lossYearsCount > 0) {
      sentences.push(
        'Losses occurred in ' + summary.lossYearsList.map((fy) => 'FY ' + fy).join(' and ') + '.'
      );
    }
    if (missingAccountsYears.length > 0) {
      sentences.push(
        'FY ' + missingAccountsYears.join(', ') + ' ' + (missingAccountsYears.length === 1 ? 'has' : 'have') + ' no accounts filed (shown as a visible gap).'
      );
    }
    if (revisions.length > 0) {
      sentences.push(
        'Revised accounts were used for ' +
          revisions.map((r) => 'FY ' + r.financialYear).join(', ') +
          ' while retaining the original figures.'
      );
    }
    if (summary.flaggedYearsList.length > 0) {
      sentences.push(
        'FY ' +
          summary.flaggedYearsList.join(', ') +
          ' shows an extreme revenue swing (10× or more) and is excluded from growth claims until verified.'
      );
    }

    const callouts = [];
    if (validation.counts.duplicateRows > 0) {
      callouts.push(
        validation.counts.duplicateRows +
          ' exact duplicate ' +
          FORMAT.pluralize(validation.counts.duplicateRows, 'row') +
          ' counted once'
      );
    }
    if (summary.loanErrorCount > 0) {
      callouts.push(summary.loanErrorCount + ' loan date-order ' + FORMAT.pluralize(summary.loanErrorCount, 'error'));
    }
    if (summary.issueCounts.gap > 0) {
      callouts.push(missingAccountsYears.length > 0 ? missingAccountsYears.length + ' missing accounts FY' : 'Filing gaps noted');
    }

    return {
      headline,
      headlinePrefix,
      headlineAccent,
      lead: sentences.join(' '),
      callouts,
    };
  }

  function analyseValidation(validation) {
    const issues = [];

    const { resolvedByFy, revisions } = resolveAccountsByYear(validation.uniqueRecords, issues);
    const annualReturnData = analyseAnnualReturns(validation.uniqueRecords);
    const { years, missingAccountsYears, missingAnnualReturnYears, accountsRange } = buildFinancialYearSpine(
      resolvedByFy,
      annualReturnData,
      validation.uniqueRecords,
      issues
    );

    const revenueTransitions = analyseRevenueTransitions(years, issues);
    const loans = analyseLoans(validation.uniqueRecords, issues);
    const directors = analyseDirectors(validation.uniqueRecords, issues);
    const capital = analyseCapital(validation.uniqueRecords, issues);
    const shareholders = analyseShareholders(years, issues);
    analyseLossesAndFilingTiming(years, issues);
    recordValidationIssues(validation, issues);

    // Deterministic sort: category order -> severity order -> latest related year -> title.
    issues.sort((a, b) => {
      if (a.categoryOrder !== b.categoryOrder) return a.categoryOrder - b.categoryOrder;
      if (a.severityOrder !== b.severityOrder) return a.severityOrder - b.severityOrder;
      return a.title.localeCompare(b.title);
    });

    const summary = computeSummaryMetrics(years, validation, directors, capital, shareholders, loans, issues);
    const story = buildExecutiveStory(validation.company, summary, years, missingAccountsYears, revisions, validation);
    story.quickTryTerms = buildQuickTryTerms(validation, years, loans, directors, revisions);

    return {
      company: validation.company,
      hasExplicitCompany: validation.hasExplicitCompany,
      note: validation.note,
      isSample: validation.isSample,
      sourceLabel: validation.sourceLabel,
      byteSize: validation.byteSize,
      inputShape: validation.inputShape,
      counts: validation.counts,
      records: validation.records,
      uniqueRecords: validation.uniqueRecords,
      years,
      missingAccountsYears,
      missingAnnualReturnYears,
      accountsRange,
      revisions,
      revenueTransitions,
      loans,
      directors,
      capital,
      shareholders,
      issues,
      summary,
      story,
    };
  }

  const ANALYSE = {
    analyseValidation,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ANALYSE;
  } else {
    globalObj.FilingsStory = globalObj.FilingsStory || {};
    globalObj.FilingsStory.ANALYSE = ANALYSE;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
