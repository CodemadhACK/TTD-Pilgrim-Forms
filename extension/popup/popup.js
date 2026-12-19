/* TTD Pilgrim Forms — popup. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let state = null;
  let tabId = null;

  async function activeTabId() {
    const q = new URLSearchParams(location.search).get('tabId'); // used by automated tests
    if (q) return parseInt(q, 10);
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab ? tab.id : null;
  }
  let lastReason = null;
  async function send(msg) {
    if (tabId === null) return null;
    // Connects the tab first if it was opened before the extension was installed or reloaded.
    const r = await PF.sendToTtdTab(tabId, msg);
    lastReason = r.ok ? null : r.reason;
    return r.ok ? r.res : null;
  }
  function setText(id, text, cls) { const el = $(id); el.textContent = text; el.className = cls || ''; }

  function renderProfiles() {
    const sel = $('profileSel');
    sel.textContent = '';
    if (!state.profiles.length) {
      const o = document.createElement('option'); o.textContent = 'No profiles yet'; o.value = ''; sel.appendChild(o); sel.disabled = true; return;
    }
    sel.disabled = false;
    state.profiles.forEach((p) => {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = `${p.name} (${p.pilgrims.length} pilgrim${p.pilgrims.length === 1 ? '' : 's'})`;
      if (p.id === state.activeId) o.selected = true;
      sel.appendChild(o);
    });
  }

  function renderResult(r) {
    if (!r || !r.messages || !r.messages.length) return;
    $('resultCard').hidden = false;
    const ul = $('resultList');
    ul.textContent = '';
    r.messages.forEach((m, i) => {
      const li = document.createElement('li');
      li.textContent = m;
      if (/^Row \d+ —|^Paused|paused|not found|Not filling|No profile/.test(m)) li.className = 'bad';
      else if (i === 0 && r.status === 'filled') li.className = 'good';
      ul.appendChild(li);
    });
  }

  async function refreshStatus() {
    const st = await send({ type: 'PF_STATUS' });
    const fillBtns = [$('fillBtn'), $('fillContinueBtn')];
    if (!st) {
      const ttdButStuck = lastReason === 'inject-failed' || lastReason === 'no-response';
      setText('sTtd', ttdButStuck ? 'Not connected' : 'Not detected', 'no');
      setText('sForm', ttdButStuck ? 'Reload the TTD page (F5)' : 'Open ttdevasthanams.ap.gov.in');
      ['sService', 'sTickets', 'sRows', 'sGeneral'].forEach((id) => setText(id, '—'));
      fillBtns.forEach((b) => (b.disabled = true));
      return;
    }
    setText('sTtd', 'Detected', 'yes');
    if (st.excluded && st.excluded.length) setText('sForm', 'Not a booking form', 'no');
    else setText('sForm', st.pilgrimForm ? 'Found' : 'Not on this page', st.pilgrimForm ? 'yes' : 'no');
    setText('sService', st.serviceName || 'Not shown');
    setText('sTickets', st.ticketCount === null ? 'Not shown' : String(st.ticketCount));
    const size = st.profile ? st.profile.size : 0;
    const rowsOk = st.pilgrimForm && size >= st.rows && (st.ticketCount === null || st.ticketCount === st.rows);
    const firstN = st.pilgrimForm && size > st.rows ? ` (first ${st.rows} used)` : '';
    setText('sRows', st.pilgrimForm ? `${st.rows}${st.rowsSeen !== st.rows ? ' of ' + st.rowsSeen : ''} · profile has ${size}${firstN}` : '—', st.pilgrimForm ? (rowsOk ? 'yes' : 'no') : '');
    const gSaved = st.profile ? st.profile.generalSaved || 0 : 0;
    setText('sGeneral', st.generalFound ? `${st.generalFound} field(s) on page · ${gSaved} saved` : gSaved ? `not on this page · ${gSaved} saved` : 'not on this page');
    fillBtns.forEach((b) => (b.disabled = st.running));
    if (st.lastResult) renderResult(st.lastResult);
    else if (st.rowIssues && st.rowIssues.length) renderResult({ messages: st.rowIssues, status: 'paused' });
  }

  async function doFill(mode) {
    [$('fillBtn'), $('fillContinueBtn')].forEach((b) => (b.disabled = true));
    renderResult({ messages: ['Filling…'], status: 'working' });
    const r = await send({ type: 'PF_FILL', trigger: 'button', mode });
    renderResult(r || { messages: [lastReason === 'not-ttd' || lastReason === 'no-tab' ? 'This tab is not a TTD page, so nothing was filled.' : 'Could not connect to this TTD page. Reload it (F5) and try again.'], status: 'paused' });
    await refreshStatus();
  }

  async function init() {
    $('version').textContent = 'v' + chrome.runtime.getManifest().version;
    tabId = await activeTabId();
    state = await PF.loadState();
    renderProfiles();
    $('autoFill').checked = !!state.settings.autoFill;
    $('continueMode').value = state.settings.continueMode;
    $('inputMethod').value = state.settings.inputMethod || 'auto';
    $('inputMethod').addEventListener('change', async (e) => { state.settings.inputMethod = e.target.value; await PF.saveState(state); });
    try {
      const cmds = await chrome.commands.getAll();
      const c = cmds.find((x) => x.name === 'fill-form');
      $('shortcutHint').textContent = c && c.shortcut ? `Shortcut: ${c.shortcut}` : 'Shortcut: not assigned (set it in chrome://extensions/shortcuts)';
    } catch (e) { /* ignore */ }

    $('profileSel').addEventListener('change', async (e) => {
      state.activeId = e.target.value;
      await PF.saveState(state);
      setTimeout(refreshStatus, 150);
    });
    $('autoFill').addEventListener('change', async (e) => { state.settings.autoFill = e.target.checked; await PF.saveState(state); });
    $('continueMode').addEventListener('change', async (e) => { state.settings.continueMode = e.target.value; await PF.saveState(state); });
    $('fillBtn').addEventListener('click', () => doFill('fillOnly'));
    $('fillContinueBtn').addEventListener('click', () => doFill('autoContinue'));
    $('manage').addEventListener('click', (e) => { e.preventDefault(); chrome.runtime.openOptionsPage(); });
    $('diag').addEventListener('click', async (e) => {
      e.preventDefault();
      const d = await send({ type: 'PF_DIAG' });
      const text = JSON.stringify(d || { extension: 'TTD Pilgrim Forms ' + chrome.runtime.getManifest().version, detection: 'This tab is not a TTD page.' }, null, 2);
      try { await navigator.clipboard.writeText(text); $('diag').textContent = 'Copied'; } catch (err) { $('diag').textContent = 'Copy failed'; }
      document.body.setAttribute('data-diagnostics', text);
      setTimeout(() => ($('diag').textContent = 'Copy diagnostics'), 1500);
    });
    await refreshStatus();
  }
  init();
})();
