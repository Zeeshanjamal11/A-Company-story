/*
 * Layer 2: VALIDATE
 * Pure record-level validation, date standardisation, unit conversion, and duplicate detection.
 * Never mutates source objects. One bad record never halts processing of the rest.
 * Zero DOM or file code.
 */
(function initValidateLayer(globalObj) {
  'use strict';

  const SETTINGS =
    typeof module !== 'undefined' && module.exports
      ? require('../config/settings.js')
      : globalObj.FilingsStory.SETTINGS;

  const FORMAT =
    typeof module !== 'undefined' && module.exports
      ? require('../utils/format.js')
      : globalObj.FilingsStory.FORMAT;

  function isValidCalendarDate(year, month, day) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
    if (year < 1800 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return false;
    const d = new Date(Date.UTC(year, month - 1, day));
    return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  /*
   * Accepts YYYY-MM-DD (preferred) and DD/MM/YYYY (day-first, flagged).
   */
  function parseFilingDate(rawDate) {
    if (typeof rawDate !== 'string' || rawDate.trim().length === 0) {
      return {
        ok: false,
        raw: rawDate,
        iso: null,
        format: 'missing',
        code: 'MISSING_DATE',
        message: 'Filing date is missing or not text.',
      };
    }

    const trimmed = rawDate.trim();
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (isoMatch) {
      const y = Number(isoMatch[1]);
      const m = Number(isoMatch[2]);
      const d = Number(isoMatch[3]);
      if (!isValidCalendarDate(y, m, d)) {
        return {
          ok: false,
          raw: rawDate,
          iso: null,
          format: 'iso_invalid',
          code: 'INVALID_DATE',
          message: 'Date "' + trimmed + '" is not a valid calendar date.',
        };
      }
      return { ok: true, raw: rawDate, iso: trimmed, format: 'YYYY-MM-DD', flagged: false, year: y, month: m, day: d };
    }

    const dmyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
    if (dmyMatch) {
      const d = Number(dmyMatch[1]);
      const m = Number(dmyMatch[2]);
      const y = Number(dmyMatch[3]);
      if (!isValidCalendarDate(y, m, d)) {
        return {
          ok: false,
          raw: rawDate,
          iso: null,
          format: 'dmy_invalid',
          code: 'INVALID_DATE',
          message: 'Date "' + trimmed + '" is not a valid DD/MM/YYYY calendar date.',
        };
      }
      const iso = y + '-' + pad2(m) + '-' + pad2(d);
      const ambiguous = d <= 12 && m <= 12 && d !== m;
      return {
        ok: true,
        raw: rawDate,
        iso,
        format: 'DD/MM/YYYY',
        flagged: true,
        ambiguousDayMonth: ambiguous,
        code: 'NON_ISO_DATE',
        year: y,
        month: m,
        day: d,
        message: ambiguous
          ? 'Non-standard date "' + trimmed + '" read as day-first (' + FORMAT.formatIsoDate(iso) + '). Both day and month are 12 or under, so confirm DD/MM/YYYY rather than MM/DD/YYYY.'
          : 'Non-standard date format "' + trimmed + '" (DD/MM/YYYY) read as day-first (' + FORMAT.formatIsoDate(iso) + ').',
      };
    }

    return {
      ok: false,
      raw: rawDate,
      iso: null,
      format: 'unrecognised',
      code: 'INVALID_DATE_FORMAT',
      message: 'Unrecognised date format "' + trimmed + '". Expected YYYY-MM-DD or DD/MM/YYYY.',
    };
  }

  /*
   * Validates Indian financial year string "YYYY-YY" where end YY = (startYear + 1) % 100.
   */
  function parseFinancialYear(rawFy) {
    if (rawFy === null || rawFy === undefined || rawFy === '') {
      return { ok: true, present: false, label: null, startYear: null };
    }
    if (typeof rawFy !== 'string') {
      return {
        ok: false,
        present: true,
        label: null,
        startYear: null,
        code: 'INVALID_FY',
        message: 'Financial year value is not text.',
      };
    }
    const trimmed = rawFy.trim();
    const match = /^(\d{4})-(\d{2})$/.exec(trimmed);
    if (!match) {
      return {
        ok: false,
        present: true,
        label: trimmed,
        startYear: null,
        code: 'INVALID_FY_FORMAT',
        message: 'Financial year "' + trimmed + '" does not follow YYYY-YY format (e.g. 2024-25).',
      };
    }
    const startYear = Number(match[1]);
    const endTwo = Number(match[2]);
    const expectedEnd = (startYear + 1) % 100;
    if (endTwo !== expectedEnd) {
      return {
        ok: false,
        present: true,
        label: trimmed,
        startYear: null,
        code: 'INVALID_FY_RANGE',
        message: 'Financial year "' + trimmed + '" does not span one consecutive April–March year.',
      };
    }
    return { ok: true, present: true, label: trimmed, startYear };
  }

  function fyFromStartYear(startYear) {
    return startYear + '-' + pad2((startYear + 1) % 100);
  }

  function deriveFyFromIsoDate(isoDate) {
    if (!isoDate || typeof isoDate !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const startYear = month >= SETTINGS.financialYear.startMonth ? year : year - 1;
    return { label: fyFromStartYear(startYear), startYear };
  }

  function resolveUnit(rawUnit) {
    if (rawUnit === null || rawUnit === undefined || (typeof rawUnit === 'string' && rawUnit.trim() === '')) {
      return { ok: false, code: 'MISSING_UNIT', raw: rawUnit, unitDef: null };
    }
    if (typeof rawUnit !== 'string') {
      return { ok: false, code: 'INVALID_UNIT_TYPE', raw: rawUnit, unitDef: null };
    }
    const key = rawUnit.trim().toLowerCase();
    const unitDef = SETTINGS.unitAliasMap[key] || null;
    if (!unitDef) {
      return { ok: false, code: 'UNKNOWN_UNIT', raw: rawUnit, unitDef: null };
    }
    return { ok: true, code: null, raw: rawUnit, unitDef };
  }

  /*
   * Recursively produces a key-order-independent JSON string for exact-duplicate matching.
   * Date is replaced with the standardised ISO value so "29/10/2019" and "2019-10-29" match.
   */
  function stableSerialize(value) {
    if (value === null || typeof value !== 'object') {
      return JSON.stringify(value);
    }
    if (Array.isArray(value)) {
      return '[' + value.map(stableSerialize).join(',') + ']';
    }
    const keys = Object.keys(value).sort();
    return (
      '{' +
      keys
        .map((k) => JSON.stringify(k) + ':' + stableSerialize(value[k]))
        .join(',') +
      '}'
    );
  }

  function buildDuplicateFingerprint(rawRecord, standardisedDateIso) {
    const clone = {};
    Object.keys(rawRecord).forEach((k) => {
      clone[k] = k === 'filed' && standardisedDateIso ? standardisedDateIso : rawRecord[k];
    });
    return stableSerialize(clone);
  }

  function lookupRule(rawForm) {
    if (typeof rawForm !== 'string') return null;
    const trimmed = rawForm.trim();
    if (Object.prototype.hasOwnProperty.call(SETTINGS.filingTypeRules, trimmed)) {
      return SETTINGS.filingTypeRules[trimmed];
    }
    // Case-insensitive fallback match while preserving raw text.
    const lower = trimmed.toLowerCase();
    const matchedKey = Object.keys(SETTINGS.filingTypeRules).find((k) => k.toLowerCase() === lower);
    return matchedKey ? SETTINGS.filingTypeRules[matchedKey] : null;
  }

  function isFiniteNumber(val) {
    return typeof val === 'number' && Number.isFinite(val);
  }

  /*
   * Shallowly snapshots raw fields so analysis/presentation can never mutate source records.
   */
  function freezeRecordCopy(raw) {
    try {
      return JSON.parse(JSON.stringify(raw));
    } catch (_err) {
      return raw;
    }
  }

  function validateRecord(raw, rowIndex) {
    const rowNumber = rowIndex + 1;
    const flags = [];
    const displayKey = 'row-' + rowNumber;

    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      flags.push({
        code: 'MALFORMED_RECORD',
        category: 'data_error',
        severity: 'high',
        message: 'Row #' + rowNumber + ' is not a JSON object and could not be analysed.',
      });
      return {
        rowIndex,
        rowNumber,
        displayKey,
        id: null,
        hasValidId: false,
        form: null,
        canonicalForm: null,
        rule: null,
        isMalformed: true,
        isValidForAnalysis: false,
        raw: freezeRecordCopy(raw),
        filedRaw: null,
        filedIso: null,
        dateInfo: { ok: false, format: 'missing' },
        financialYear: null,
        fyStartYear: null,
        fySource: 'none',
        unitRaw: null,
        unitDef: null,
        convertedInr: {},
        fingerprint: null,
        duplicateOfRowNumber: null,
        isDuplicate: false,
        hasConflictingId: false,
        flags,
      };
    }

    const rawCopy = freezeRecordCopy(raw);
    const hasId = typeof raw.id === 'string' && raw.id.trim().length > 0;
    const id = hasId ? raw.id.trim() : null;
    if (!hasId) {
      flags.push({
        code: 'MISSING_ID',
        category: 'data_error',
        severity: 'medium',
        message: 'Row #' + rowNumber + ' is missing a filing ID.',
      });
    }

    const hasForm = typeof raw.form === 'string' && raw.form.trim().length > 0;
    const form = hasForm ? raw.form.trim() : null;
    const rule = hasForm ? lookupRule(form) : null;
    if (!hasForm) {
      flags.push({
        code: 'MISSING_FORM',
        category: 'data_error',
        severity: 'high',
        message: 'Row #' + rowNumber + (id ? ' (' + id + ')' : '') + ' is missing a form type.',
      });
    } else if (!rule) {
      flags.push({
        code: 'UNKNOWN_FORM',
        category: 'verify',
        severity: 'low',
        message:
          'Filing form "' +
          form +
          '" is not in the configured filing rules registry. Displayed in the entries list without specialised analysis.',
      });
    }

    const dateInfo = parseFilingDate(raw.filed);
    if (!dateInfo.ok) {
      flags.push({
        code: dateInfo.code,
        category: 'data_error',
        severity: 'high',
        message: dateInfo.message,
      });
    } else if (dateInfo.flagged) {
      flags.push({
        code: dateInfo.code,
        category: 'verify',
        severity: dateInfo.ambiguousDayMonth ? 'medium' : 'low',
        message: dateInfo.message,
      });
    }

    const fyInfo = parseFinancialYear(raw.financial_year);
    if (!fyInfo.ok) {
      flags.push({
        code: fyInfo.code,
        category: 'data_error',
        severity: 'medium',
        message: fyInfo.message,
      });
    }

    let financialYear = fyInfo.ok && fyInfo.present ? fyInfo.label : null;
    let fyStartYear = fyInfo.ok && fyInfo.present ? fyInfo.startYear : null;
    let fySource = fyInfo.ok && fyInfo.present ? 'reported' : 'none';

    if (rule && rule.requiresFinancialYear && !financialYear) {
      flags.push({
        code: 'MISSING_FY',
        category: 'data_error',
        severity: 'high',
        message: (rule.badgeLabel || form) + ' filing is missing a valid financial year.',
      });
    } else if (!financialYear && dateInfo.ok) {
      const derived = deriveFyFromIsoDate(dateInfo.iso);
      if (derived) {
        fySource = 'derived_from_filed_date';
        // Keep reported financialYear null on source-aligned field, store timeline bucket separately.
        fyStartYear = derived.startYear;
        financialYear = derived.label;
      }
    }

    // Rule-driven field & numeric checks.
    const convertedInr = {};
    let unitDef = null;
    let hasBlockingDataError = !hasForm;

    if (rule) {
      // Required fields check (skip unit/financial_year because they have dedicated richer flags).
      rule.requiredFields.forEach((field) => {
        if (field === 'financial_year' || field === 'unit') return;
        const val = raw[field];
        const missing =
          val === undefined ||
          val === null ||
          (typeof val === 'string' && val.trim().length === 0) ||
          (Array.isArray(val) && val.length === 0);
        if (missing) {
          flags.push({
            code: 'MISSING_FIELD',
            field,
            category: 'data_error',
            severity: 'medium',
            message: 'Required field "' + field + '" is missing for ' + rule.badgeLabel + '.',
          });
        }
      });

      // Array fields check (e.g. Incorporation directors).
      (rule.arrayFields || []).forEach((field) => {
        if (raw[field] !== undefined && raw[field] !== null && !Array.isArray(raw[field])) {
          flags.push({
            code: 'INVALID_ARRAY_FIELD',
            field,
            category: 'data_error',
            severity: 'medium',
            message: 'Expected "' + field + '" to be a list.',
          });
        }
      });

      // Numeric checks.
      (rule.numericFields || []).forEach((field) => {
        const val = raw[field];
        if (val === undefined || val === null) return;
        if (!isFiniteNumber(val)) {
          flags.push({
            code: 'INVALID_NUMBER',
            field,
            category: 'data_error',
            severity: 'high',
            message: 'Field "' + field + '" has a non-numeric value ("' + String(val) + '"). Not converted or estimated.',
          });
          return;
        }
        if ((rule.nonNegativeFields || []).includes(field) && val < 0) {
          flags.push({
            code: 'NEGATIVE_VALUE',
            field,
            category: 'verify',
            severity: 'medium',
            message: 'Field "' + field + '" is negative (' + val + '). Verify whether this represents a credit note, reversal, or input error.',
          });
        }
        if ((rule.integerFields || []).includes(field) && !Number.isInteger(val)) {
          flags.push({
            code: 'NON_INTEGER_COUNT',
            field,
            category: 'verify',
            severity: 'low',
            message: 'Field "' + field + '" is not a whole number (' + val + ').',
          });
        }
      });

      // Explicit INR fields (already in rupees).
      (rule.moneyFieldsInr || []).forEach((field) => {
        const val = raw[field];
        if (isFiniteNumber(val)) {
          convertedInr[field] = val;
        }
      });

      // Unit-converted money fields (never convert if unit is unknown or missing).
      if (rule.requiresUnit) {
        const unitRes = resolveUnit(raw.unit);
        if (!unitRes.ok) {
          flags.push({
            code: unitRes.code,
            category: 'verify',
            severity: 'high',
            message:
              unitRes.code === 'UNKNOWN_UNIT'
                ? 'Unit "' + String(unitRes.raw) + '" is not recognised. Reported amounts were NOT converted to INR.'
                : 'Unit is missing or unreadable. Reported amounts were NOT converted to INR.',
          });
          (rule.unitMoneyFields || []).forEach((field) => {
            convertedInr[field] = null;
          });
        } else {
          unitDef = unitRes.unitDef;
          (rule.unitMoneyFields || []).forEach((field) => {
            const val = raw[field];
            convertedInr[field] = isFiniteNumber(val) ? val * unitDef.factorToInr : null;
          });
        }
      }
    }

    // Warn if string looks suspiciously like a malformed Accounts record missing both revenue/profit.
    if (rule && rule.category === 'accounts' && (!fyInfo.ok || !fyInfo.present)) {
      hasBlockingDataError = true;
    }

    const fingerprint = buildDuplicateFingerprint(rawCopy, dateInfo.ok ? dateInfo.iso : null);

    return {
      rowIndex,
      rowNumber,
      displayKey,
      id,
      hasValidId: hasId,
      form,
      canonicalForm: rule ? rule.form : form,
      rule,
      isMalformed: false,
      isValidForAnalysis: !hasBlockingDataError,
      raw: rawCopy,
      filedRaw: typeof raw.filed === 'string' ? raw.filed : raw.filed === undefined ? null : String(raw.filed),
      filedIso: dateInfo.ok ? dateInfo.iso : null,
      dateInfo,
      reportedFinancialYear: fyInfo.ok && fyInfo.present ? fyInfo.label : null,
      financialYear,
      fyStartYear,
      fySource,
      unitRaw: raw.unit !== undefined && raw.unit !== null ? String(raw.unit) : null,
      unitDef,
      convertedInr,
      fingerprint,
      duplicateOfRowNumber: null,
      isDuplicate: false,
      duplicateRows: [],
      hasConflictingId: false,
      conflictingRows: [],
      flags,
      // Populated by analyse layer
      revisionStatus: null, // 'original' | 'revised' | 'latest_unlabelled' | null
      supersededById: null,
      supersedesId: null,
      needsChecking: false,
    };
  }

  /*
   * Detects exact duplicates (after date standardisation) and conflicting duplicate IDs.
   * For exact duplicates, keeps every row in `records` but marks one canonical copy (preferring ISO date).
   */
  function detectDuplicates(records) {
    const byFingerprint = new Map();
    const duplicateGroups = [];

    records.forEach((rec) => {
      if (rec.isMalformed || !rec.fingerprint) return;
      if (!byFingerprint.has(rec.fingerprint)) {
        byFingerprint.set(rec.fingerprint, []);
      }
      byFingerprint.get(rec.fingerprint).push(rec);
    });

    byFingerprint.forEach((group) => {
      if (group.length < 2) return;
      // Prefer an ISO-formatted copy as the canonical (counted) record so clean dates anchor totals.
      const canonical =
        group.find((r) => r.dateInfo && r.dateInfo.ok && !r.dateInfo.flagged) || group[0];
      const dupes = group.filter((r) => r !== canonical);

      canonical.duplicateRows = dupes.map((d) => d.rowNumber);
      dupes.forEach((d) => {
        d.isDuplicate = true;
        d.duplicateOfRowNumber = canonical.rowNumber;
        d.flags.push({
          code: 'EXACT_DUPLICATE',
          category: 'data_error',
          severity: 'medium',
          message:
            'Exact duplicate of row #' +
            canonical.rowNumber +
            (canonical.id ? ' (' + canonical.id + ')' : '') +
            ' after standardising the date. Counted once; both rows remain listed.',
        });
      });

      duplicateGroups.push({
        id: canonical.id,
        canonical,
        duplicates: dupes,
        allRows: group,
        hasDateFormatDiff: group.some((r) => r.dateInfo && r.dateInfo.flagged) && group.some((r) => r.dateInfo && !r.dateInfo.flagged),
      });
    });

    // Detect conflicting duplicate IDs (same ID, different payloads).
    const byId = new Map();
    records.forEach((rec) => {
      if (rec.isMalformed || !rec.id) return;
      if (!byId.has(rec.id)) byId.set(rec.id, []);
      byId.get(rec.id).push(rec);
    });

    const conflictingIdGroups = [];
    byId.forEach((group, id) => {
      const distinctFingerprints = new Set(group.map((r) => r.fingerprint));
      if (distinctFingerprints.size > 1) {
        group.forEach((r) => {
          r.hasConflictingId = true;
          r.conflictingRows = group.filter((o) => o !== r).map((o) => o.rowNumber);
          r.flags.push({
            code: 'CONFLICTING_ID',
            category: 'data_error',
            severity: 'high',
            message: 'Filing ID "' + id + '" appears on multiple rows with different details.',
          });
        });
        conflictingIdGroups.push({ id, rows: group });
      }
    });

    return { duplicateGroups, conflictingIdGroups };
  }

  function validateEnvelope(envelope) {
    const rawList = envelope && Array.isArray(envelope.rawFilings) ? envelope.rawFilings : [];
    const records = rawList.map((raw, idx) => validateRecord(raw, idx));
    const { duplicateGroups, conflictingIdGroups } = detectDuplicates(records);

    const uniqueRecords = records.filter((r) => !r.isDuplicate);
    const malformedCount = records.filter((r) => r.isMalformed).length;
    const duplicateCount = records.filter((r) => r.isDuplicate).length;
    const nonIsoDateCount = records.filter((r) => r.dateInfo && r.dateInfo.flagged).length;

    return {
      company: envelope.company,
      hasExplicitCompany: envelope.hasExplicitCompany,
      note: envelope.note,
      inputShape: envelope.inputShape,
      sourceLabel: envelope.sourceLabel,
      byteSize: envelope.byteSize,
      isSample: envelope.isSample,
      extraMeta: envelope.extraMeta || {},
      records,
      uniqueRecords,
      duplicateGroups,
      conflictingIdGroups,
      counts: {
        totalRows: records.length,
        uniqueFilings: uniqueRecords.length,
        duplicateRows: duplicateCount,
        malformedRows: malformedCount,
        nonIsoDates: nonIsoDateCount,
        conflictingIds: conflictingIdGroups.length,
      },
    };
  }

  const VALIDATE = {
    validateEnvelope,
    validateRecord,
    parseFilingDate,
    parseFinancialYear,
    deriveFyFromIsoDate,
    fyFromStartYear,
    resolveUnit,
    detectDuplicates,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = VALIDATE;
  } else {
    globalObj.FilingsStory = globalObj.FilingsStory || {};
    globalObj.FilingsStory.VALIDATE = VALIDATE;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
