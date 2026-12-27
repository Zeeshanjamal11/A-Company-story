/*
 * Application entry point & thin orchestrator.
 * Connects the 4 isolated layers: load -> validate -> analyse -> present.
 * Handles file upload, drag-and-drop, JSON paste, unit switch, filters, and responsive chart redraw.
 */
(function initApp(globalObj) {
  'use strict';

  const { SETTINGS, LOAD, VALIDATE, ANALYSE, PRESENT, SAMPLE_FILINGS_DATA } = globalObj.FilingsStory;

  const state = {
    loaderOpen: false,
    displayUnit: SETTINGS.labels.defaultDisplayUnit,
    issueCategory: 'all',
    issueSeverity: 'all',
    issuesVisibleCount: SETTINGS.limits.issuesPageSize,
    entrySearch: '',
    entryForm: 'all',
    entryFy: 'all',
    entryStatus: 'all',
    entrySort: 'date_asc',
    entryPage: 1,
    expandedRowKeys: new Set(),
    hasSampleFallback: Boolean(SAMPLE_FILINGS_DATA),
  };

  let currentLoadResult = null;
  let currentAnalysis = null;
  let viewHandles = null;

  const headerRoot = document.getElementById('app-header');
  const bannerRoot = document.getElementById('app-banners');
  const mainRoot = document.getElementById('app-main');
  const loaderPanel = document.getElementById('data-loader-panel');
  const fileInput = document.getElementById('json-file-input');
  const dropZone = document.getElementById('drop-zone');
  const pasteTextarea = document.getElementById('json-paste-input');
  const pasteBtn = document.getElementById('btn-analyse-paste');
  const clearPasteBtn = document.getElementById('btn-clear-paste');
  const resetSampleBtn = document.getElementById('btn-reset-sample');
  const closeLoaderBtn = document.getElementById('btn-close-loader');
  const loaderLimitNote = document.getElementById('loader-limit-note');

  function resetFiltersForNewDataset() {
    state.issueCategory = 'all';
    state.issueSeverity = 'all';
    state.issuesVisibleCount = SETTINGS.limits.issuesPageSize;
    state.entrySearch = '';
    state.entryForm = 'all';
    state.entryFy = 'all';
    state.entryStatus = 'all';
    state.entrySort = 'date_asc';
    state.entryPage = 1;
    state.expandedRowKeys = new Set();
  }

  function setLoaderOpen(open) {
    state.loaderOpen = open;
    loaderPanel.hidden = !open;
    PRESENT.renderHeader(headerRoot, currentAnalysis, state, callbacks);
    if (open) {
      pasteTextarea.focus({ preventScroll: true });
    }
  }

  function renderAll() {
    PRESENT.renderHeader(headerRoot, currentAnalysis, state, callbacks);
    PRESENT.renderBannerMessages(bannerRoot, currentLoadResult, callbacks, Boolean(currentAnalysis));
    viewHandles = PRESENT.renderMain(mainRoot, currentAnalysis, currentLoadResult, state, callbacks);
  }

  function applyLoadResult(result, isNewData) {
    currentLoadResult = result;
    if (!result.ok) {
      PRESENT.renderBannerMessages(bannerRoot, currentLoadResult, callbacks, Boolean(currentAnalysis));
      PRESENT.renderHeader(headerRoot, currentAnalysis, state, callbacks);
      if (!currentAnalysis) {
        viewHandles = PRESENT.renderMain(mainRoot, null, currentLoadResult, state, callbacks);
      }
      // Keep error clearly visible in viewport.
      bannerRoot.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }

    if (result.status === 'empty_list') {
      currentAnalysis = null;
      resetFiltersForNewDataset();
      setLoaderOpen(false);
      renderAll();
      return;
    }

    const validated = VALIDATE.validateEnvelope(result.envelope);
    currentAnalysis = ANALYSE.analyseValidation(validated);
    if (isNewData) {
      resetFiltersForNewDataset();
      setLoaderOpen(false);
    }
    renderAll();
  }

  function loadSampleDataset() {
    const res = LOAD.loadFromObject(SAMPLE_FILINGS_DATA, {
      sourceLabel: 'data/filings.json (sample)',
      isSample: true,
    });
    applyLoadResult(res, true);
  }

  const callbacks = {
    onToggleLoader: () => setLoaderOpen(!state.loaderOpen),
    onOpenLoader: () => {
      setLoaderOpen(true);
      loaderPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    onPrintReport: () => window.print(),
    onLoadSample: loadSampleDataset,
    onQuickSearch: (query) => {
      state.entrySearch = typeof query === 'string' ? query : '';
      state.entryPage = 1;
      const entryInp = document.getElementById('entry-search-input');
      if (entryInp) entryInp.value = state.entrySearch;
      if (viewHandles && viewHandles.updateEntriesResults) {
        viewHandles.updateEntriesResults(state);
      }
      const heroInp = document.getElementById('hero-search-input');
      if (heroInp) heroInp.value = state.entrySearch;
      const sec = document.getElementById('entries-section');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    onChangeUnit: (unitKey) => {
      state.displayUnit = unitKey;
      renderAll();
    },
    onChangeIssueCategory: (cat) => {
      state.issueCategory = cat;
      state.issuesVisibleCount = SETTINGS.limits.issuesPageSize;
      renderAll();
    },
    onChangeIssueSeverity: (sev) => {
      state.issueSeverity = sev;
      state.issuesVisibleCount = SETTINGS.limits.issuesPageSize;
      renderAll();
    },
    onShowMoreIssues: () => {
      state.issuesVisibleCount += SETTINGS.limits.issuesPageSize;
      renderAll();
    },
    onChangeEntrySearch: (val) => {
      state.entrySearch = val;
      state.entryPage = 1;
      if (viewHandles && viewHandles.updateEntriesResults) {
        viewHandles.updateEntriesResults(state);
      }
    },
    onChangeEntryForm: (val) => {
      state.entryForm = val;
      state.entryPage = 1;
      if (viewHandles && viewHandles.updateEntriesResults) {
        viewHandles.updateEntriesResults(state);
      }
    },
    onChangeEntryFy: (val) => {
      state.entryFy = val;
      state.entryPage = 1;
      if (viewHandles && viewHandles.updateEntriesResults) {
        viewHandles.updateEntriesResults(state);
      }
    },
    onChangeEntryStatus: (val) => {
      state.entryStatus = val;
      state.entryPage = 1;
      if (viewHandles && viewHandles.updateEntriesResults) {
        viewHandles.updateEntriesResults(state);
      }
    },
    onChangeEntrySort: (val) => {
      state.entrySort = val;
      state.entryPage = 1;
      if (viewHandles && viewHandles.updateEntriesResults) {
        viewHandles.updateEntriesResults(state);
      }
    },
    onResetEntryFilters: () => {
      state.entrySearch = '';
      state.entryForm = 'all';
      state.entryFy = 'all';
      state.entryStatus = 'all';
      state.entryPage = 1;
      renderAll();
    },
    onChangeEntryPage: (page) => {
      state.entryPage = page;
      if (viewHandles && viewHandles.updateEntriesResults) {
        viewHandles.updateEntriesResults(state);
        const sec = document.getElementById('entries-section');
        if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    onToggleRowExpand: (displayKey) => {
      if (state.expandedRowKeys.has(displayKey)) {
        state.expandedRowKeys.delete(displayKey);
      } else {
        state.expandedRowKeys.add(displayKey);
      }
      if (viewHandles && viewHandles.updateEntriesResults) {
        viewHandles.updateEntriesResults(state);
      }
    },
  };

  function handleSelectedFile(file) {
    LOAD.loadFromFile(file).then((res) => {
      applyLoadResult(res, true);
    });
  }

  function wireLoaderControls() {
    if (loaderLimitNote) {
      loaderLimitNote.textContent =
        'Max file size: ' +
        globalObj.FilingsStory.FORMAT.formatBytes(SETTINGS.limits.maxFileSizeBytes) +
        '. Accepted shapes: object with "filings" list, or a plain JSON array. Processed solely on your device.';
    }

    fileInput.addEventListener('change', (ev) => {
      const file = ev.target.files && ev.target.files[0];
      if (file) handleSelectedFile(file);
      fileInput.value = '';
    });

    pasteBtn.addEventListener('click', () => {
      const res = LOAD.loadFromJsonText(pasteTextarea.value, { sourceLabel: 'Pasted JSON', isSample: false });
      applyLoadResult(res, true);
    });

    clearPasteBtn.addEventListener('click', () => {
      pasteTextarea.value = '';
      pasteTextarea.focus();
    });

    resetSampleBtn.addEventListener('click', loadSampleDataset);
    closeLoaderBtn.addEventListener('click', () => setLoaderOpen(false));

    // Drag-and-drop inside the drop zone.
    const prevent = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    ['dragenter', 'dragover'].forEach((evt) => {
      dropZone.addEventListener(evt, (ev) => {
        prevent(ev);
        dropZone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      dropZone.addEventListener(evt, (ev) => {
        prevent(ev);
        dropZone.classList.remove('is-dragover');
      });
    });
    dropZone.addEventListener('drop', (ev) => {
      const file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
      if (file) handleSelectedFile(file);
    });

    // Global drop onto page also works gracefully without navigating away to raw JSON.
    window.addEventListener('dragover', (ev) => {
      if (ev.dataTransfer && Array.from(ev.dataTransfer.types || []).includes('Files')) {
        ev.preventDefault();
        document.body.classList.add('is-page-dragover');
      }
    });
    window.addEventListener('dragleave', (ev) => {
      if (ev.relatedTarget === null) {
        document.body.classList.remove('is-page-dragover');
      }
    });
    window.addEventListener('drop', (ev) => {
      if (ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files.length > 0) {
        ev.preventDefault();
        document.body.classList.remove('is-page-dragover');
        handleSelectedFile(ev.dataTransfer.files[0]);
      }
    });

    // Escape closes loader drawer and clears active chart tooltips.
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') {
        if (state.loaderOpen) setLoaderOpen(false);
        document.querySelectorAll('.chart-tooltip.is-visible').forEach((n) => n.classList.remove('is-visible'));
        document.querySelectorAll('.chart-col.is-active').forEach((n) => n.classList.remove('is-active'));
      }
    });

    document.addEventListener('click', () => {
      document.querySelectorAll('.chart-tooltip.is-visible').forEach((n) => n.classList.remove('is-visible'));
      document.querySelectorAll('.chart-col.is-active').forEach((n) => n.classList.remove('is-active'));
    });
  }

  function wireResizeRedraw() {
    let lastWidth = window.innerWidth;
    let timer = null;
    window.addEventListener('resize', () => {
      if (window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (viewHandles && viewHandles.redrawCharts) {
          viewHandles.redrawCharts();
        }
      }, 120);
    });
  }

  PRESENT.applyPaletteToRoot();
  wireLoaderControls();
  wireResizeRedraw();
  loadSampleDataset();
})(typeof globalThis !== 'undefined' ? globalThis : window);
