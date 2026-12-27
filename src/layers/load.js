/*
 * Layer 1: LOAD
 * Parses raw JSON text, objects, or File inputs into a normalised envelope.
 * Never throws uncaught errors; returns explicit status codes and user-friendly messages.
 * Zero DOM code so it runs identically in browser and Node.js tests.
 */
(function initLoadLayer(globalObj) {
  'use strict';

  const SETTINGS =
    typeof module !== 'undefined' && module.exports
      ? require('../config/settings.js')
      : globalObj.FilingsStory.SETTINGS;

  const FORMAT =
    typeof module !== 'undefined' && module.exports
      ? require('../utils/format.js')
      : globalObj.FilingsStory.FORMAT;

  function byteLengthUtf8(str) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(str).length;
    }
    if (typeof Buffer !== 'undefined') {
      return Buffer.byteLength(str, 'utf8');
    }
    return str.length * 2;
  }

  function extractJsonErrorLocation(rawText, message) {
    const posMatch = /position\s+(\d+)/i.exec(message || '');
    if (!posMatch) return null;
    const pos = Number(posMatch[1]);
    if (!Number.isFinite(pos) || pos < 0 || pos > rawText.length) return null;
    const prefix = rawText.slice(0, pos);
    const lines = prefix.split(/\r\n|\r|\n/);
    const line = lines.length;
    const column = lines[lines.length - 1].length + 1;
    return { position: pos, line, column };
  }

  function errorResult(code, title, message, details) {
    return {
      ok: false,
      status: 'error',
      code,
      title,
      message,
      details: details || null,
      envelope: null,
      warnings: [],
    };
  }

  /*
   * Accepts an already-parsed JSON value (plain array or object with `filings` array).
   */
  function loadFromObject(parsed, sourceMeta) {
    const meta = sourceMeta || {};
    const warnings = [];

    if (parsed === null || typeof parsed !== 'object') {
      return errorResult(
        'WRONG_STRUCTURE',
        'Unexpected JSON structure',
        'Expected either a JSON array of filings [...] or an object containing a "filings" array { "company": "...", "filings": [...] }. Received ' +
          (parsed === null ? 'null' : typeof parsed) +
          '.'
      );
    }

    let companyName = null;
    let sourceNote = null;
    let rawFilings = null;
    let inputShape = 'object';
    let extraMeta = {};

    if (Array.isArray(parsed)) {
      inputShape = 'array';
      rawFilings = parsed;
      warnings.push({
        code: 'PLAIN_LIST_INPUT',
        message: 'Loaded as a plain list of filings with no company header. Company name is not specified in this file.',
      });
    } else {
      if (!Object.prototype.hasOwnProperty.call(parsed, 'filings')) {
        return errorResult(
          'MISSING_FILINGS_KEY',
          'Missing "filings" list',
          'This JSON object does not contain a "filings" key. Provide either { "company": "...", "filings": [...] } or a plain list [...].'
        );
      }
      if (!Array.isArray(parsed.filings)) {
        return errorResult(
          'INVALID_FILINGS_TYPE',
          '"filings" must be a list',
          'Expected "filings" to be a JSON array [...], but received ' +
            (parsed.filings === null ? 'null' : typeof parsed.filings) +
            '.'
        );
      }
      rawFilings = parsed.filings;

      if (typeof parsed.company === 'string' && parsed.company.trim().length > 0) {
        companyName = parsed.company.trim();
      } else if (parsed.company !== undefined && parsed.company !== null) {
        warnings.push({
          code: 'INVALID_COMPANY_NAME',
          message: 'The "company" field was not readable text and was ignored for the title.',
        });
      }

      if (typeof parsed.note === 'string' && parsed.note.trim().length > 0) {
        sourceNote = parsed.note.trim();
      }

      Object.keys(parsed).forEach((key) => {
        if (key !== 'company' && key !== 'note' && key !== 'filings') {
          extraMeta[key] = parsed[key];
        }
      });
    }

    if (rawFilings.length === 0) {
      return {
        ok: true,
        status: 'empty_list',
        code: 'EMPTY_LIST',
        title: 'No filings in this file',
        message: 'The JSON structure is valid, but the filings list is empty (0 entries). Upload or paste a file with at least one filing record to generate a story.',
        details: null,
        warnings,
        envelope: {
          company: companyName || SETTINGS.labels.defaultCompanyName,
          hasExplicitCompany: Boolean(companyName),
          note: sourceNote,
          inputShape,
          sourceLabel: meta.sourceLabel || 'Uploaded data',
          byteSize: meta.byteSize || null,
          isSample: Boolean(meta.isSample),
          extraMeta,
          rawFilings: [],
        },
      };
    }

    if (rawFilings.length >= SETTINGS.limits.largeDatasetThreshold) {
      warnings.push({
        code: 'LARGE_DATASET',
        message:
          'Large file detected (' +
          FORMAT.formatNumberIndian(rawFilings.length, 0, true) +
          ' filings). Entries are paginated at ' +
          SETTINGS.limits.entriesPageSize +
          ' per page to keep scrolling fast.',
      });
    }

    return {
      ok: true,
      status: 'loaded',
      code: 'OK',
      title: null,
      message: null,
      details: null,
      warnings,
      envelope: {
        company: companyName || SETTINGS.labels.defaultCompanyName,
        hasExplicitCompany: Boolean(companyName),
        note: sourceNote,
        inputShape,
        sourceLabel: meta.sourceLabel || 'Uploaded data',
        byteSize: meta.byteSize || null,
        isSample: Boolean(meta.isSample),
        extraMeta,
        rawFilings,
      },
    };
  }

  /*
   * Accepts raw JSON string text (from textarea paste or FileReader output).
   */
  function loadFromJsonText(rawText, sourceMeta) {
    const meta = sourceMeta || {};
    if (typeof rawText !== 'string' || rawText.trim().length === 0) {
      return errorResult(
        'EMPTY_INPUT',
        'No data provided',
        'The input is empty. Upload a .json file, drop one onto this page, or paste JSON text containing a company\'s filings.'
      );
    }

    const bytes = byteLengthUtf8(rawText);
    if (bytes > SETTINGS.limits.maxTextLengthBytes) {
      return errorResult(
        'OVERSIZED_FILE',
        'File is too large',
        'This input is ' +
          FORMAT.formatBytes(bytes) +
          ', which exceeds the ' +
          FORMAT.formatBytes(SETTINGS.limits.maxTextLengthBytes) +
          ' safety limit for in-browser processing. Split the file or trim unused fields and try again.',
        { bytes, limitBytes: SETTINGS.limits.maxTextLengthBytes }
      );
    }

    // Strip UTF-8 BOM if present in files exported from Windows tools.
    const cleaned = rawText.charCodeAt(0) === 0xfeff ? rawText.slice(1) : rawText;

    let parsed;
    try {
      parsed = JSON.parse(cleaned);
    } catch (err) {
      const loc = extractJsonErrorLocation(cleaned, err && err.message);
      const locationText = loc ? ' Near line ' + loc.line + ', column ' + loc.column + '.' : '';
      return errorResult(
        'BROKEN_JSON',
        'Could not parse JSON',
        'The text is not valid JSON.' +
          locationText +
          ' Check for missing commas, quotes, or brackets and try again.',
        { parseError: err && err.message ? String(err.message) : 'SyntaxError', location: loc }
      );
    }

    return loadFromObject(parsed, {
      sourceLabel: meta.sourceLabel || 'Pasted JSON',
      byteSize: bytes,
      isSample: Boolean(meta.isSample),
    });
  }

  /*
   * Browser-only File loader. Validates file size and reads locally via FileReader.
   */
  function loadFromFile(file) {
    return new Promise((resolve) => {
      if (!file) {
        resolve(errorResult('EMPTY_INPUT', 'No file selected', 'Choose a .json file to analyse on your device.'));
        return;
      }

      const name = typeof file.name === 'string' ? file.name : 'file';
      const lowerName = name.toLowerCase();
      const mime = typeof file.type === 'string' ? file.type.toLowerCase() : '';
      const looksLikeJson =
        lowerName.endsWith('.json') ||
        lowerName.endsWith('.txt') ||
        mime === 'application/json' ||
        mime === 'text/json' ||
        mime === 'text/plain' ||
        mime === '';

      if (!looksLikeJson) {
        resolve(
          errorResult(
            'WRONG_FILE_TYPE',
            'Unsupported file type',
            '"' +
              name +
              '" does not look like a JSON file. Upload a .json file containing either a list of filings or an object with a "filings" list.'
          )
        );
        return;
      }

      if (file.size === 0) {
        resolve(
          errorResult(
            'EMPTY_INPUT',
            'Empty file',
            '"' + name + '" is empty (0 bytes). Choose a file that contains JSON filings data.'
          )
        );
        return;
      }

      if (file.size > SETTINGS.limits.maxFileSizeBytes) {
        resolve(
          errorResult(
            'OVERSIZED_FILE',
            'File is too large',
            '"' +
              name +
              '" is ' +
              FORMAT.formatBytes(file.size) +
              ', which exceeds the ' +
              FORMAT.formatBytes(SETTINGS.limits.maxFileSizeBytes) +
              ' limit for in-browser processing.',
            { bytes: file.size, limitBytes: SETTINGS.limits.maxFileSizeBytes }
          )
        );
        return;
      }

      if (typeof FileReader === 'undefined') {
        resolve(errorResult('READ_UNSUPPORTED', 'Browser reader unavailable', 'Your browser could not read this local file. Try pasting the JSON instead.'));
        return;
      }

      const reader = new FileReader();
      reader.onload = () => {
        const text = typeof reader.result === 'string' ? reader.result : '';
        resolve(loadFromJsonText(text, { sourceLabel: name, byteSize: file.size, isSample: false }));
      };
      reader.onerror = () => {
        resolve(
          errorResult(
            'READ_FAILED',
            'Could not read file',
            'Your browser could not read "' + name + '". Check file permissions or try pasting its contents.'
          )
        );
      };
      reader.readAsText(file, 'utf-8');
    });
  }

  const LOAD = {
    loadFromObject,
    loadFromJsonText,
    loadFromFile,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = LOAD;
  } else {
    globalObj.FilingsStory = globalObj.FilingsStory || {};
    globalObj.FilingsStory.LOAD = LOAD;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
