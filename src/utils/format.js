/*
 * Pure formatting helpers for Indian money notation, dates, ratios, and percentages.
 * No DOM or file code.
 */
(function initFormat(globalObj) {
  'use strict';

  const SETTINGS =
    typeof module !== 'undefined' && module.exports
      ? require('../config/settings.js')
      : globalObj.FilingsStory.SETTINGS;

  const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const inrExactFmt = new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: 0,
  });

  function formatNumberIndian(num, decimals, trimZeros) {
    if (typeof num !== 'number' || !Number.isFinite(num)) {
      return SETTINGS.labels.missingValue;
    }
    const maxD = typeof decimals === 'number' ? decimals : 2;
    const minD = trimZeros ? 0 : maxD;
    return new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: minD,
      maximumFractionDigits: maxD,
    }).format(num);
  }

  function smartDecimalsForUnitValue(absValue, forceFixed) {
    if (forceFixed) return 2;
    if (absValue === 0) return 0;
    // Preserve meaningful hundredths (e.g., 8.91) while keeping clean values crisp (638, 18.4)
    const rounded1 = Math.round(absValue * 10) / 10;
    if (Math.abs(absValue - rounded1) > 0.004) return 2;
    const rounded0 = Math.round(absValue);
    if (Math.abs(absValue - rounded0) > 0.004) return 1;
    return 0;
  }

  /*
   * Formats an INR value according to mode: 'lakhs' | 'crores' | 'auto' | 'rupees'.
   * Uses the true Unicode minus sign (−) for negatives so losses are unmistakable.
   */
  function formatInr(amountInr, mode, options) {
    const opts = options || {};
    if (typeof amountInr !== 'number' || !Number.isFinite(amountInr)) {
      return SETTINGS.labels.missingValue;
    }
    const chosenMode = mode || SETTINGS.labels.defaultDisplayUnit;
    const negative = amountInr < 0;
    const abs = Math.abs(amountInr);
    const signPrefix = negative ? '−' : opts.showPlus && amountInr > 0 ? '+' : '';
    const fixedDecimals = Boolean(opts.fixedDecimals);

    let result;
    if (chosenMode === 'rupees') {
      result = signPrefix + '₹' + inrExactFmt.format(Math.round(abs));
    } else if (chosenMode === 'lakhs') {
      const val = abs / SETTINGS.units.lakhs.factorToInr;
      const dec = smartDecimalsForUnitValue(val, fixedDecimals);
      result = signPrefix + '₹' + formatNumberIndian(val, dec, !fixedDecimals) + ' L';
    } else if (chosenMode === 'crores') {
      const val = abs / SETTINGS.units.crores.factorToInr;
      const dec = fixedDecimals ? 2 : val < 0.1 ? 3 : 2;
      result = signPrefix + '₹' + formatNumberIndian(val, dec, !fixedDecimals) + ' Cr';
    } else {
      // Auto mode chooses the most readable Indian unit.
      if (abs >= SETTINGS.units.crores.factorToInr) {
        const val = abs / SETTINGS.units.crores.factorToInr;
        result = signPrefix + '₹' + formatNumberIndian(val, 2, !fixedDecimals && val >= 100) + ' Cr';
      } else if (abs >= SETTINGS.units.lakhs.factorToInr) {
        const val = abs / SETTINGS.units.lakhs.factorToInr;
        const dec = smartDecimalsForUnitValue(val, fixedDecimals);
        result = signPrefix + '₹' + formatNumberIndian(val, dec, !fixedDecimals) + ' L';
      } else {
        result = signPrefix + '₹' + inrExactFmt.format(Math.round(abs));
      }
    }

    if (opts.tagLoss && negative) {
      return result + ' (' + SETTINGS.labels.lossBadgeLabel + ')';
    }
    return result;
  }

  /*
   * Plain numeric lakh string without symbol (useful for table cells under a "₹ Lakh" header).
   */
  function formatInrPlainInUnit(amountInr, unitKey, fixedDecimals) {
    if (typeof amountInr !== 'number' || !Number.isFinite(amountInr)) {
      return SETTINGS.labels.missingValue;
    }
    const negative = amountInr < 0;
    const abs = Math.abs(amountInr);
    const signPrefix = negative ? '−' : '';
    if (unitKey === 'rupees') {
      return signPrefix + inrExactFmt.format(Math.round(abs));
    }
    const factor =
      unitKey === 'crores' ? SETTINGS.units.crores.factorToInr : SETTINGS.units.lakhs.factorToInr;
    const val = abs / factor;
    const dec = fixedDecimals ? 2 : unitKey === 'crores' ? (val < 0.1 ? 3 : 2) : smartDecimalsForUnitValue(val, false);
    return signPrefix + formatNumberIndian(val, dec, !fixedDecimals);
  }

  function unitHeaderSuffix(mode) {
    if (mode === 'crores') return '₹ Cr';
    if (mode === 'rupees') return '₹';
    if (mode === 'auto') return '₹ / L / Cr';
    return '₹ Lakh';
  }

  function formatIsoDate(isoDate) {
    if (!isoDate || typeof isoDate !== 'string') return SETTINGS.labels.missingValue;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
    if (!match) return isoDate;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) return isoDate;
    return day + ' ' + MONTHS_SHORT[month - 1] + ' ' + year;
  }

  function formatPercent(pct, options) {
    const opts = options || {};
    if (typeof pct !== 'number' || !Number.isFinite(pct)) return SETTINGS.labels.missingValue;
    const dec = typeof opts.decimals === 'number' ? opts.decimals : 1;
    const abs = Math.abs(pct);
    const sign = pct < 0 ? '−' : pct > 0 && opts.showPlus !== false ? '+' : '';
    return sign + formatNumberIndian(abs, dec, abs >= 100 && !opts.keepDecimals) + '%';
  }

  function formatRatio(ratio) {
    if (typeof ratio !== 'number' || !Number.isFinite(ratio)) return SETTINGS.labels.missingValue;
    const rounded = ratio >= 10 ? formatNumberIndian(ratio, 1, true) : formatNumberIndian(ratio, 2, true);
    return rounded + '×';
  }

  function formatBytes(bytes) {
    if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return '0 B';
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
    if (bytes >= 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return bytes + ' B';
  }

  function formatShortFy(fy) {
    if (!fy || typeof fy !== 'string') return SETTINGS.labels.missingValue;
    const m = /^(\d{4})-(\d{2})$/.exec(fy);
    if (!m) return fy;
    return m[1].slice(2) + '–' + m[2];
  }

  function pluralize(count, singular, plural) {
    return count === 1 ? singular : plural || singular + 's';
  }

  function daysBetweenIso(isoA, isoB) {
    const parse = (iso) => {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
      if (!m) return null;
      return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    };
    const tA = parse(isoA);
    const tB = parse(isoB);
    if (tA === null || tB === null) return null;
    return Math.round((tB - tA) / 86400000);
  }

  const FORMAT = {
    formatInr,
    formatInrPlainInUnit,
    formatNumberIndian,
    formatIsoDate,
    formatPercent,
    formatRatio,
    formatBytes,
    formatShortFy,
    unitHeaderSuffix,
    pluralize,
    daysBetweenIso,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = FORMAT;
  } else {
    globalObj.FilingsStory = globalObj.FilingsStory || {};
    globalObj.FilingsStory.FORMAT = FORMAT;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
