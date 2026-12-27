/*
 * Standalone automated test suite for load, validate, analyse, and format layers.
 * Runs directly in Node.js with zero external dependencies:
 *   node --test tests/analyse.test.js
 */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SETTINGS = require('../src/config/settings.js');
const FORMAT = require('../src/utils/format.js');
const LOAD = require('../src/layers/load.js');
const VALIDATE = require('../src/layers/validate.js');
const ANALYSE = require('../src/layers/analyse.js');
const SAMPLE_DATA = require('../src/data/sample-filings.js');

const sampleJsonPath = path.join(__dirname, '..', 'data', 'filings.json');
const sampleJsonText = fs.readFileSync(sampleJsonPath, 'utf8');

function runPipelineFromObject(obj) {
  const loaded = LOAD.loadFromObject(obj, { sourceLabel: 'test' });
  assert.equal(loaded.ok, true, 'Expected loadFromObject to succeed');
  if (loaded.status === 'empty_list') return { loaded, validated: null, analysis: null };
  const validated = VALIDATE.validateEnvelope(loaded.envelope);
  const analysis = ANALYSE.analyseValidation(validated);
  return { loaded, validated, analysis };
}

test('embedded sample data matches data/filings.json verbatim', () => {
  const parsedFromDisk = JSON.parse(sampleJsonText);
  assert.deepEqual(SAMPLE_DATA, parsedFromDisk);
});

test('sample file benchmark checks (without hard-coding)', () => {
  const loaded = LOAD.loadFromJsonText(sampleJsonText, { sourceLabel: 'filings.json', isSample: true });
  assert.equal(loaded.ok, true);
  assert.equal(loaded.status, 'loaded');

  const validated = VALIDATE.validateEnvelope(loaded.envelope);
  const analysis = ANALYSE.analyseValidation(validated);

  // 19 source entries; S1081 appears twice (18 unique filings).
  assert.equal(analysis.counts.totalRows, 19);
  assert.equal(analysis.counts.uniqueFilings, 18);
  assert.equal(analysis.counts.duplicateRows, 1);

  const s1081Rows = analysis.records.filter((r) => r.id === 'S1081');
  assert.equal(s1081Rows.length, 2, 'Both S1081 rows must remain listed');
  assert.equal(s1081Rows.filter((r) => r.isDuplicate).length, 1, 'Exactly one S1081 marked duplicate');
  assert.equal(s1081Rows.filter((r) => r.dateInfo.flagged).length, 1, 'DD/MM/YYYY date must be flagged');
  assert.equal(s1081Rows[0].filedIso, '2019-10-29');
  assert.equal(s1081Rows[1].filedIso, '2019-10-29');

  // Revenue in ₹ lakh (1 lakh = 100,000 INR)
  const expectedLakhs = {
    '2016-17': 18.4,
    '2017-18': 96.4,
    '2018-19': 214.7,
    '2019-20': 198.3,
    '2020-21': null, // missing gap
    '2021-22': 412.9, // revised from 402.9
    '2022-23': 638,
    '2023-24': 8.91, // needs checking
    '2024-25': 1124.6,
  };

  const yearMap = new Map(analysis.years.map((y) => [y.fy, y]));
  Object.entries(expectedLakhs).forEach(([fy, expLakh]) => {
    const yr = yearMap.get(fy);
    assert.ok(yr, 'Missing timeline entry for FY ' + fy);
    if (expLakh === null) {
      assert.equal(yr.isMissingAccounts, true, 'FY ' + fy + ' must be flagged missing');
      assert.equal(yr.revenueInr, null, 'FY ' + fy + ' must never be estimated');
    } else {
      assert.ok(
        Math.abs(yr.revenueInr / 100000 - expLakh) < 1e-6,
        `FY ${fy} expected ${expLakh} L, got ${yr.revenueInr / 100000} L`
      );
    }
  });

  // Revised FY 2021-22 retains original 402.9 L / 31.5 L
  const fy2122 = yearMap.get('2021-22');
  assert.equal(fy2122.isRevised, true);
  assert.ok(Math.abs(fy2122.originalRevenueInr / 100000 - 402.9) < 1e-6);
  assert.ok(Math.abs(fy2122.originalProfitInr / 100000 - 31.5) < 1e-6);
  assert.ok(Math.abs(fy2122.profitInr / 100000 - 29.8) < 1e-6);

  // Losses in 2016-17 and 2019-20
  assert.deepEqual(analysis.summary.lossYearsList, ['2016-17', '2019-20']);

  // 2023-24 flagged needs checking and excluded from YoY growth claims (both 22-23->23-24 and 23-24->24-25)
  assert.equal(yearMap.get('2023-24').revenueNeedsChecking, true);
  assert.equal(yearMap.get('2023-24').yoyChangePct, null);
  assert.equal(yearMap.get('2024-25').yoyChangePct, null);
  assert.equal(analysis.summary.latestYoyStatus.status, 'excluded');
  assert.equal(yearMap.get('2021-22').yoyChangePct, null, 'Must not compute 1-yr YoY across missing 2020-21');
  assert.ok(Math.abs(yearMap.get('2022-23').yoyChangePct - ((638 - 412.9) / 412.9) * 100) < 0.01);

  // Loan repayment dated 30 Jun 2019, before registration on 20 Jan 2020 (204 days)
  assert.equal(analysis.loans.length, 1);
  assert.equal(analysis.loans[0].repaidBeforeRegistered, true);
  assert.equal(analysis.loans[0].registeredDate, '2020-01-20');
  assert.equal(analysis.loans[0].repaidDate, '2019-06-30');
  assert.equal(Math.abs(analysis.loans[0].diffDays), 204);

  // Arvind Rao left and Farah Khan joined on 2 Dec 2020
  const arvind = analysis.directors.directors.find((d) => d.name === 'Arvind Rao');
  const farah = analysis.directors.directors.find((d) => d.name === 'Farah Khan');
  const meera = analysis.directors.directors.find((d) => d.name === 'Meera Joshi');
  assert.equal(arvind.active, false);
  assert.equal(arvind.leftDate, '2020-12-02');
  assert.equal(farah.active, true);
  assert.equal(farah.joinedDate, '2020-12-02');
  assert.equal(meera.active, true);

  // Shareholders: 2, 2, then 5 in 2022-23; 6 annual returns missing
  assert.deepEqual(
    analysis.shareholders.map((s) => [s.fy, s.count]),
    [
      ['2016-17', 2],
      ['2017-18', 2],
      ['2022-23', 5],
    ]
  );
  assert.equal(analysis.missingAnnualReturnYears.length, 6);

  // Every issue must carry all 4 required structured fields and valid category/severity
  assert.ok(analysis.issues.length >= 10);
  analysis.issues.forEach((iss) => {
    assert.ok(['data_error', 'verify', 'gap', 'business_change'].includes(iss.category));
    assert.ok(['high', 'medium', 'low', 'info'].includes(iss.severity));
    assert.ok(iss.whatFound && iss.whatFound.length > 5);
    assert.ok(iss.whatDone && iss.whatDone.length > 5);
    assert.ok(iss.whatToVerify && iss.whatToVerify.length > 5);
  });

  // Source data immutability check
  assert.deepEqual(loaded.envelope.rawFilings, SAMPLE_DATA.filings);
});

test('reusability: accepts plain array input for a completely different company', () => {
  const plainList = [
    { id: 'X1', form: 'Incorporation', filed: '2020-05-01', financial_year: null, directors: ['Asha'], capital_inr: 500000 },
    { id: 'X2', form: 'Accounts', filed: '2022-09-15', financial_year: '2021-22', unit: 'crores', revenue: 1.5, profit: 0.2 },
    { id: 'X3', form: 'Accounts', filed: '2023-09-20', financial_year: '2022-23', unit: 'crores', revenue: 2.1, profit: -0.05 },
  ];
  const { analysis } = runPipelineFromObject(plainList);
  assert.equal(analysis.inputShape, 'array');
  assert.equal(analysis.company, SETTINGS.labels.defaultCompanyName);
  assert.equal(analysis.counts.totalRows, 3);
  assert.equal(analysis.summary.lossYearsList[0], '2022-23');
  assert.ok(Math.abs(analysis.summary.latestYoyStatus.pct - 40) < 0.01);
});

test('load layer error handling: empty, broken JSON, wrong structure, empty list, oversized', () => {
  assert.equal(LOAD.loadFromJsonText('').code, 'EMPTY_INPUT');
  assert.equal(LOAD.loadFromJsonText('   \n\t ').code, 'EMPTY_INPUT');
  assert.equal(LOAD.loadFromJsonText('{bad json').code, 'BROKEN_JSON');
  assert.equal(LOAD.loadFromJsonText('42').code, 'WRONG_STRUCTURE');
  assert.equal(LOAD.loadFromJsonText('"hello"').code, 'WRONG_STRUCTURE');
  assert.equal(LOAD.loadFromJsonText('null').code, 'WRONG_STRUCTURE');
  assert.equal(LOAD.loadFromJsonText('{"items": []}').code, 'MISSING_FILINGS_KEY');
  assert.equal(LOAD.loadFromJsonText('{"filings": "nope"}').code, 'INVALID_FILINGS_TYPE');

  const emptyObj = LOAD.loadFromJsonText('{"company": "Empty Co", "filings": []}');
  assert.equal(emptyObj.ok, true);
  assert.equal(emptyObj.status, 'empty_list');

  const emptyArr = LOAD.loadFromJsonText('[]');
  assert.equal(emptyArr.ok, true);
  assert.equal(emptyArr.status, 'empty_list');

  // UTF-8 BOM stripped gracefully
  const withBom = LOAD.loadFromJsonText('\uFEFF[{"id":"B1","form":"Accounts","filed":"2024-10-01","financial_year":"2023-24","unit":"lakhs","revenue":10,"profit":1}]');
  assert.equal(withBom.ok, true);
  assert.equal(withBom.status, 'loaded');

  // Oversized input rejected cleanly before JSON.parse
  const huge = ' '.repeat(SETTINGS.limits.maxTextLengthBytes + 100);
  const bigRes = LOAD.loadFromJsonText(huge);
  assert.equal(bigRes.ok, false);
  assert.equal(bigRes.code, 'EMPTY_INPUT'); // whitespace-only caught first
  const bigNonEmpty = 'a'.repeat(SETTINGS.limits.maxTextLengthBytes + 10);
  assert.equal(LOAD.loadFromJsonText(bigNonEmpty).code, 'OVERSIZED_FILE');
});

test('unknown/missing units are never converted; invalid records do not stop valid ones', () => {
  const dirty = {
    company: 'Dirty Co',
    filings: [
      null,
      'corrupted string',
      { id: 'D1', form: 'Accounts', filed: '2022-10-10', financial_year: '2021-22', unit: 'millions', revenue: 5, profit: 1 },
      { id: 'D2', form: 'Accounts', filed: '2023-10-10', financial_year: '2022-23', revenue: 50, profit: 5 },
      { id: 'D3', form: 'Accounts', filed: '2024-10-10', financial_year: '2023-24', unit: 'lakhs', revenue: 120, profit: 12 },
      { id: 'D4', form: 'Accounts', filed: '30/02/2023', financial_year: '2022-23', unit: 'lakhs', revenue: 'abc', profit: 1 },
      { id: 'D5', form: 'Custom Board Notice', filed: '04/07/2023', financial_year: null, note: 'Extra form' },
    ],
  };

  const { analysis } = runPipelineFromObject(dirty);
  assert.equal(analysis.counts.totalRows, 7);
  assert.equal(analysis.counts.malformedRows, 2);

  const d1 = analysis.records.find((r) => r.id === 'D1');
  const d2 = analysis.records.find((r) => r.id === 'D2');
  const d3 = analysis.records.find((r) => r.id === 'D3');
  const d4 = analysis.records.find((r) => r.id === 'D4');
  const d5 = analysis.records.find((r) => r.id === 'D5');

  assert.equal(d1.convertedInr.revenue, null, 'Unknown unit must never be converted');
  assert.equal(d2.convertedInr.revenue, null, 'Missing unit must never be converted');
  assert.equal(d3.convertedInr.revenue, 12000000, 'Valid record still analysed');
  assert.equal(d4.dateInfo.ok, false, 'Impossible calendar date 30/02/2023 rejected');
  assert.equal(d4.convertedInr.revenue, null);
  assert.equal(d5.dateInfo.iso, '2023-07-04', 'DD/MM/YYYY read as day-first');
  assert.equal(d5.dateInfo.ambiguousDayMonth, true, 'Day and month <= 12 flagged ambiguous');
  assert.ok(analysis.issues.some((i) => i.code === 'UNKNOWN_UNIT'));
  assert.ok(analysis.issues.some((i) => i.code === 'MISSING_UNIT'));
  assert.ok(analysis.issues.some((i) => i.code === 'UNKNOWN_FORM'));
});

test('10x revenue threshold boundary: 9.99x valid, 10.0x flagged and excluded', () => {
  const below = {
    company: 'Below 10x',
    filings: [
      { id: 'A1', form: 'Accounts', filed: '2022-10-01', financial_year: '2021-22', unit: 'lakhs', revenue: 10, profit: 1 },
      { id: 'A2', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 99.9, profit: 9 },
    ],
  };
  const atTen = {
    company: 'At 10x',
    filings: [
      { id: 'B1', form: 'Accounts', filed: '2022-10-01', financial_year: '2021-22', unit: 'lakhs', revenue: 10, profit: 1 },
      { id: 'B2', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 100, profit: 9 },
    ],
  };
  const rBelow = runPipelineFromObject(below).analysis;
  const rAt = runPipelineFromObject(atTen).analysis;

  assert.equal(rBelow.summary.latestYoyStatus.status, 'valid');
  assert.equal(rBelow.summary.flaggedYearsList.length, 0);

  assert.equal(rAt.summary.latestYoyStatus.status, 'excluded');
  assert.deepEqual(rAt.summary.flaggedYearsList, ['2022-23']);
});

test('conflicting duplicate IDs are NOT silently deduplicated', () => {
  const data = {
    company: 'Conflict Co',
    filings: [
      { id: 'C1', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 100, profit: 10 },
      { id: 'C1', form: 'Accounts', filed: '2023-10-01', financial_year: '2022-23', unit: 'lakhs', revenue: 200, profit: 20 },
    ],
  };
  const { analysis } = runPipelineFromObject(data);
  assert.equal(analysis.counts.duplicateRows, 0);
  assert.equal(analysis.counts.conflictingIds, 1);
  assert.ok(analysis.issues.some((i) => i.code === 'CONFLICTING_ID' && i.severity === 'high'));
});

test('exact duplicates with different key order are deduplicated', () => {
  const data = {
    company: 'KeyOrder Co',
    filings: [
      { id: 'K1', form: 'Annual return', filed: '05/11/2023', financial_year: '2022-23', shareholders: 3 },
      { shareholders: 3, financial_year: '2022-23', filed: '2023-11-05', form: 'Annual return', id: 'K1' },
    ],
  };
  const { analysis } = runPipelineFromObject(data);
  assert.equal(analysis.counts.totalRows, 2);
  assert.equal(analysis.counts.uniqueFilings, 1);
  assert.equal(analysis.counts.duplicateRows, 1);
});

test('Indian formatting uses en-IN grouping, Unicode minus, and Loss tag', () => {
  assert.equal(FORMAT.formatInr(12000000, 'rupees'), '₹1,20,00,000');
  assert.equal(FORMAT.formatInr(112460000, 'lakhs'), '₹1,124.6 L');
  assert.equal(FORMAT.formatInr(63800000, 'crores'), '₹6.38 Cr');
  assert.equal(FORMAT.formatInr(-310000, 'lakhs', { tagLoss: true }), '−₹3.1 L (Loss)');
  assert.equal(FORMAT.formatIsoDate('2020-12-02'), '2 Dec 2020');
  assert.equal(FORMAT.daysBetweenIso('2020-01-20', '2019-06-30'), -204);
});

test('handles 5,000 records quickly without errors or data loss', () => {
  const filings = [];
  for (let i = 0; i < 5000; i += 1) {
    const yr = 2000 + (i % 25);
    const fy = yr + '-' + String((yr + 1) % 100).padStart(2, '0');
    filings.push({
      id: 'BIG-' + String(i).padStart(5, '0'),
      form: 'Share allotment',
      filed: yr + '-06-15',
      financial_year: null,
      shares: 100,
      raised_inr: 10000,
      note: 'Lot ' + fy,
    });
  }
  const t0 = Date.now();
  const { loaded, analysis } = runPipelineFromObject({ company: 'High Volume Corp', filings });
  const ms = Date.now() - t0;
  assert.equal(analysis.counts.totalRows, 5000);
  assert.equal(analysis.counts.uniqueFilings, 5000);
  assert.ok(loaded.warnings.some((w) => w.code === 'LARGE_DATASET'));
  assert.ok(ms < 5000, '5,000 records should analyse quickly, took ' + ms + 'ms');
});

test('XSS-like payloads remain plain unescaped strings in analysis output', () => {
  const xssName = '<img src=x onerror=alert(1)>';
  const { analysis } = runPipelineFromObject({
    company: xssName,
    filings: [
      { id: 'S<1>', form: 'Director joined', filed: '2023-05-01', financial_year: null, name: '<script>alert(1)</script>' },
    ],
  });
  assert.equal(analysis.company, xssName);
  assert.equal(analysis.directors.directors[0].name, '<script>alert(1)</script>');
});
