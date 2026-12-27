/*
 * Central configuration block for Company Filings Story.
 * Units, thresholds, required fields, colours, labels, and filing type rules all live here.
 * To support a new filing type, add one entry to FILING_TYPE_RULES.
 */
(function initSettings(globalObj) {
  'use strict';

  const UNITS = {
    rupees: {
      key: 'rupees',
      label: 'Rupees (₹)',
      shortLabel: '₹',
      factorToInr: 1,
      aliases: ['rupees', 'rupee', 'inr', 'rs', 'rs.', '₹'],
    },
    lakhs: {
      key: 'lakhs',
      label: 'Lakhs (₹ L)',
      shortLabel: '₹ L',
      factorToInr: 100000,
      aliases: ['lakhs', 'lakh', 'lacs', 'lac'],
    },
    crores: {
      key: 'crores',
      label: 'Crores (₹ Cr)',
      shortLabel: '₹ Cr',
      factorToInr: 10000000,
      aliases: ['crores', 'crore', 'cr', 'crs'],
    },
  };

  const UNIT_ALIAS_MAP = Object.values(UNITS).reduce((acc, unitDef) => {
    unitDef.aliases.forEach((alias) => {
      acc[alias] = unitDef;
    });
    return acc;
  }, {});

  const LIMITS = {
    maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB safety limit for local browser parsing
    maxTextLengthBytes: 5 * 1024 * 1024,
    largeDatasetThreshold: 500, // Show performance note above this count
    entriesPageSize: 50, // Keep DOM light even for thousands of filings
    issuesPageSize: 30,
    maxInlineChartBars: 14, // Above this, chart container scrolls cleanly inside its card
    maxDisplayedNameChars: 160,
  };

  const THRESHOLDS = {
    revenueSwingFactor: 10, // >= 10x single-year change -> "needs checking", excluded from growth
    shareholderJumpDelta: 2, // Absolute jump worth highlighting as a business change
    shareholderJumpFactor: 1.5, // Relative jump worth highlighting
    lateFilingMonthsAfterFyEnd: 8, // Accounts filed > 8 months after 31 Mar (after Nov) noted neutrally
    revisionNotePattern: /revis|restat|amend|corrigend/i,
  };

  const FINANCIAL_YEAR = {
    startMonth: 4, // April
    endMonth: 3, // March
    label: 'April to March',
    assumptionText: 'Financial years run April to March (e.g. 2024-25 covers 1 Apr 2024 to 31 Mar 2025).',
  };

  const REQUIRED_BASE_FIELDS = ['id', 'form', 'filed'];

  /*
   * Declarative filing type registry.
   * Adding a new filing form means adding one rule here instead of editing validate/analyse/present.
   */
  const FILING_TYPE_RULES = {
    Incorporation: {
      form: 'Incorporation',
      category: 'incorporation',
      badgeLabel: 'Incorporation',
      shortLabel: 'Incorp.',
      requiresFinancialYear: false,
      requiresUnit: false,
      requiredFields: ['directors', 'capital_inr'],
      moneyFieldsInr: ['capital_inr'],
      unitMoneyFields: [],
      numericFields: ['capital_inr'],
      nonNegativeFields: ['capital_inr'],
      arrayFields: ['directors'],
      timelineRole: 'milestone',
      description: 'Company registration, initial board, and starting capital.',
    },
    Accounts: {
      form: 'Accounts',
      category: 'accounts',
      badgeLabel: 'Accounts',
      shortLabel: 'Accounts',
      requiresFinancialYear: true,
      requiresUnit: true,
      requiredFields: ['financial_year', 'unit', 'revenue', 'profit'],
      moneyFieldsInr: [],
      unitMoneyFields: ['revenue', 'profit'],
      numericFields: ['revenue', 'profit'],
      nonNegativeFields: ['revenue'],
      arrayFields: [],
      timelineRole: 'financial',
      description: 'Annual financial statement with revenue and profit or loss.',
    },
    'Annual return': {
      form: 'Annual return',
      category: 'annual_return',
      badgeLabel: 'Annual return',
      shortLabel: 'Return',
      requiresFinancialYear: true,
      requiresUnit: false,
      requiredFields: ['financial_year', 'shareholders'],
      moneyFieldsInr: [],
      unitMoneyFields: [],
      numericFields: ['shareholders'],
      nonNegativeFields: ['shareholders'],
      integerFields: ['shareholders'],
      arrayFields: [],
      timelineRole: 'governance',
      description: 'Yearly ownership filing recording shareholder count.',
    },
    'Share allotment': {
      form: 'Share allotment',
      category: 'equity',
      badgeLabel: 'Share allotment',
      shortLabel: 'Shares',
      requiresFinancialYear: false,
      requiresUnit: false,
      requiredFields: ['shares', 'raised_inr'],
      moneyFieldsInr: ['raised_inr'],
      unitMoneyFields: [],
      numericFields: ['shares', 'raised_inr'],
      nonNegativeFields: ['shares', 'raised_inr'],
      integerFields: ['shares'],
      arrayFields: [],
      timelineRole: 'capital',
      description: 'New shares issued and equity capital raised.',
    },
    'Loan registered': {
      form: 'Loan registered',
      category: 'loan_open',
      badgeLabel: 'Loan registered',
      shortLabel: 'Loan in',
      requiresFinancialYear: false,
      requiresUnit: false,
      requiredFields: ['lender', 'amount_inr'],
      moneyFieldsInr: ['amount_inr'],
      unitMoneyFields: [],
      numericFields: ['amount_inr'],
      nonNegativeFields: ['amount_inr'],
      arrayFields: [],
      timelineRole: 'debt',
      description: 'Secured or registered borrowing facility.',
    },
    'Loan repaid': {
      form: 'Loan repaid',
      category: 'loan_repaid',
      badgeLabel: 'Loan repaid',
      shortLabel: 'Loan paid',
      requiresFinancialYear: false,
      requiresUnit: false,
      requiredFields: ['lender', 'amount_inr'],
      moneyFieldsInr: ['amount_inr'],
      unitMoneyFields: [],
      numericFields: ['amount_inr'],
      nonNegativeFields: ['amount_inr'],
      arrayFields: [],
      timelineRole: 'debt',
      description: 'Repayment or satisfaction of a registered loan.',
    },
    'Director joined': {
      form: 'Director joined',
      category: 'director_join',
      badgeLabel: 'Director joined',
      shortLabel: 'Dir. +',
      requiresFinancialYear: false,
      requiresUnit: false,
      requiredFields: ['name'],
      moneyFieldsInr: [],
      unitMoneyFields: [],
      numericFields: [],
      nonNegativeFields: [],
      arrayFields: [],
      timelineRole: 'governance',
      description: 'Appointment of a director to the board.',
    },
    'Director left': {
      form: 'Director left',
      category: 'director_leave',
      badgeLabel: 'Director left',
      shortLabel: 'Dir. −',
      requiresFinancialYear: false,
      requiresUnit: false,
      requiredFields: ['name'],
      moneyFieldsInr: [],
      unitMoneyFields: [],
      numericFields: [],
      nonNegativeFields: [],
      arrayFields: [],
      timelineRole: 'governance',
      description: 'Resignation or cessation of a director.',
    },
  };

  const ISSUE_CATEGORIES = {
    data_error: {
      key: 'data_error',
      label: 'Data errors',
      shortLabel: 'Error',
      symbol: '!',
      order: 1,
      description: 'Contradictions, duplicates, or invalid records found directly in the file.',
    },
    verify: {
      key: 'verify',
      label: 'Items to verify',
      shortLabel: 'Verify',
      symbol: '?',
      order: 2,
      description: 'Figures, formats, or revisions that should be checked against source filings.',
    },
    gap: {
      key: 'gap',
      label: 'Gaps',
      shortLabel: 'Gap',
      symbol: '◌',
      order: 3,
      description: 'Missing years or absent filings. Shown openly and never estimated.',
    },
    business_change: {
      key: 'business_change',
      label: 'Notable business changes',
      shortLabel: 'Change',
      symbol: '◆',
      order: 4,
      description: 'Unusual or material events that may be completely valid business developments.',
    },
  };

  const SEVERITIES = {
    high: { key: 'high', label: 'High', symbol: '▲', order: 1 },
    medium: { key: 'medium', label: 'Medium', symbol: '●', order: 2 },
    low: { key: 'low', label: 'Low', symbol: '▪', order: 3 },
    info: { key: 'info', label: 'Info', symbol: 'i', order: 4 },
  };

  /*
   * Single palette settings block — matched to the FileSure visual identity
   * (crisp white, subtle lavender-peach aurora, FileSure orchid purple, deep slate ink).
   * Applied to CSS custom properties at startup and referenced directly by SVG charts.
   */
  const PALETTE = {
    bgCanvas: '#FAF9FC',
    bgSurface: '#FFFFFF',
    bgSubtle: '#F6F4F9',
    borderSubtle: '#E7E4EE',
    borderStrong: '#D3CEDE',
    inkPrimary: '#162032',
    inkSecondary: '#4B5668',
    inkMuted: '#616C7E',
    brandPrimary: '#8B3EA8', // High-contrast FileSure purple (5.8:1 with white text)
    brandAccent: '#9A4EB8', // Headline & wordmark orchid purple
    brandPrimaryHover: '#74308F',
    brandSoft: '#F4ECFA',
    brandBorder: '#DCC3EA',
    accentProfit: '#0E7A56',
    accentProfitSoft: '#E9F6F1',
    accentLoss: '#B4233C',
    accentLossSoft: '#FDF0F2',
    accentVerify: '#945600',
    accentVerifySoft: '#FEF6E4',
    accentGap: '#556173',
    accentGapSoft: '#F1F3F7',
    accentChange: '#7D3598',
    accentChangeSoft: '#F5EEFA',
    chartOriginal: '#162032',
    chartGrid: '#ECEAF1',
    chartZero: '#4B5668',
  };

  const LABELS = {
    appTitle: 'FILESURE',
    appSubtitle: 'Filings Story',
    defaultCompanyName: 'Untitled Company',
    privacyNote: 'Processed locally in your browser. Nothing leaves your device.',
    missingValue: '—',
    missingYearLabel: 'No accounts filed',
    needsCheckingLabel: 'Needs checking',
    lossBadgeLabel: 'Loss',
    revisedBadgeLabel: 'Revised',
    originalBadgeLabel: 'Original',
    duplicateBadgeLabel: 'Duplicate',
    displayUnitOptions: [
      { key: 'lakhs', label: '₹ Lakh' },
      { key: 'crores', label: '₹ Crore' },
      { key: 'auto', label: 'Auto' },
      { key: 'rupees', label: 'Exact ₹' },
    ],
    defaultDisplayUnit: 'lakhs',
    dateFormatsAccepted: 'YYYY-MM-DD (preferred) or DD/MM/YYYY (read as day-first and flagged)',
  };

  const SETTINGS = {
    units: UNITS,
    unitAliasMap: UNIT_ALIAS_MAP,
    limits: LIMITS,
    thresholds: THRESHOLDS,
    financialYear: FINANCIAL_YEAR,
    requiredBaseFields: REQUIRED_BASE_FIELDS,
    filingTypeRules: FILING_TYPE_RULES,
    issueCategories: ISSUE_CATEGORIES,
    severities: SEVERITIES,
    palette: PALETTE,
    labels: LABELS,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SETTINGS;
  } else {
    globalObj.FilingsStory = globalObj.FilingsStory || {};
    globalObj.FilingsStory.SETTINGS = SETTINGS;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
