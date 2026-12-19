/* TTD Pilgrim Forms — content-script orchestration.
 * Runs only on https://ttdevasthanams.ap.gov.in/* (see manifest).
 */
(function () {
  'use strict';
  const PF = globalThis.PF;
  if (!PF) return;
  const alive = () => { try { return !!(chrome.runtime && chrome.runtime.id); } catch (e) { return false; } };
  // A copy may already run here (manifest injection + on-demand injection), or an old copy
  // may be left over from before the extension was reloaded. Keep one live copy only.
  if (PF.__instance && PF.__instance !== null) {
    let oldAlive = false;
    try { oldAlive = PF.__instance.alive(); } catch (e) { oldAlive = false; }
    if (oldAlive) return;
    try { PF.__instance.shutdown(); } catch (e) { /* ignore */ }
  }
  const cleanups = [];
  const instance = { alive, shutdown() { cleanups.splice(0).forEach((f) => { try { f(); } catch (e) { /* ignore */ } }); } };
  PF.__instance = instance;
  const listen = (target, type, fn, opt) => { target.addEventListener(type, fn, opt); cleanups.push(() => target.removeEventListener(type, fn, opt)); };
  const live = () => { if (alive() && PF.__instance === instance) return true; instance.shutdown(); return false; };
  document.documentElement.setAttribute('data-pilgrim-forms', chrome.runtime.getManifest().version);

  let state = null;
  let running = false;
  let lastResult = null;
  let lastPauseKey = null;
  let autoRuns = [];
  let formSeenAt = 0;
  let continuedOnce = false;
  let lastShortcutAt = 0;

  async function refreshState() {
    try { state = await PF.loadState(); } catch (e) { state = state || { profiles: [], activeId: null, settings: Object.assign({}, PF.DEFAULT_SETTINGS) }; }
    return state;
  }
  const onStorage = (changes, area) => {
    if (area !== 'local' || !live()) return;
    if (Object.keys(changes).every((k) => k === 'pf_learned')) return; // learned memory: no refill
    refreshState().then(() => {
      lastPauseKey = null; // a new profile choice may resolve a mismatch
      PF.memory.flagged = {};
      scheduleAuto(300);
    });
  };
  chrome.storage.onChanged.addListener(onStorage);
  cleanups.push(() => { try { chrome.storage.onChanged.removeListener(onStorage); } catch (e) { /* ignore */ } });

  /* ------------------------------------------------------------------ */
  /* Banner (shadow DOM, marked data-pf-ui so the detector ignores it)  */
  /* ------------------------------------------------------------------ */
  let bannerHost = null, bannerTimer = null;
  function banner(result) {
    if (!state || !state.settings.showBanner) return;
    if (!bannerHost) {
      bannerHost = document.createElement('div');
      bannerHost.setAttribute('data-pf-ui', '');
      bannerHost.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;max-width:380px;pointer-events:none;';
      const sr = bannerHost.attachShadow({ mode: 'open' });
      sr.innerHTML = `<style>
        .b{font:13px/1.4 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#fff;color:#1d1b18;border:1px solid #d9d2c5;border-left:5px solid #b45309;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.18);padding:10px 12px 10px 12px}
        .b.ok{border-left-color:#15803d}.b.warn{border-left-color:#b91c1c}
        .h{display:flex;justify-content:space-between;gap:8px;font-weight:600;margin-bottom:4px}
        button{all:unset;cursor:pointer;color:#6b6358;font-size:16px;line-height:1;pointer-events:auto}
        ul{margin:4px 0 0 0;padding-left:18px}li{margin:2px 0}
      </style><div class="b" role="status"><div class="h"><span>TTD Pilgrim Forms</span><button title="Dismiss" aria-label="Dismiss">×</button></div><div class="m"></div></div>`;
      sr.querySelector('button').addEventListener('click', () => { bannerHost.remove(); bannerHost = null; });
      document.documentElement.appendChild(bannerHost);
    }
    const sr = bannerHost.shadowRoot;
    const box = sr.querySelector('.b');
    box.className = 'b ' + (result.status === 'filled' ? 'ok' : result.status === 'working' ? '' : 'warn');
    const m = sr.querySelector('.m');
    m.textContent = '';
    const [first, ...rest] = result.messages;
    const p = document.createElement('div'); p.textContent = first || ''; m.appendChild(p);
    if (rest.length) {
      const ul = document.createElement('ul');
      rest.forEach((t) => { const li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
      m.appendChild(ul);
    }
    clearTimeout(bannerTimer);
    if (result.status === 'filled') bannerTimer = setTimeout(() => { if (bannerHost) { bannerHost.remove(); bannerHost = null; } }, 15000);
  }

  function markRows(result) {
    const rows = PF.pilgrimRows(PF.scan());
    rows.forEach((r, i) => {
      const rr = result.rows.find((x) => x.index === i);
      const boxes = r.container.pfVirtual ? r.container.elements.map((e) => e.closest('[class*=FormControl],[class*=form-group],[class*=field]') || e.parentElement || e) : [r.container];
      boxes.forEach((b) => {
        if (rr && rr.status !== 'filled') {
          b.style.outline = '3px solid #b91c1c';
          b.style.outlineOffset = '2px';
          b.setAttribute('data-pf-review', String(i + 1));
        } else if (b.hasAttribute('data-pf-review')) {
          b.style.outline = '';
          b.removeAttribute('data-pf-review');
        }
      });
    });
  }

  /* ------------------------------------------------------------------ */
  /* Fill                                                               */
  /* ------------------------------------------------------------------ */
  async function runFill(trigger, mode) {
    if (running) return { status: 'busy', messages: ['A fill is already running.'] };
    running = true;
    try {
      if (!state) await refreshState();
      const profile = PF.activeProfile(state);
      mode = mode || state.settings.continueMode;
      if (trigger !== 'auto') { PF.memory.flagged = {}; lastPauseKey = null; }
      if (mode === 'autoContinue' && continuedOnce && trigger === 'auto') mode = 'fillOnly';
      banner({ status: 'working', messages: ['Filling pilgrim details…'] });
      const result = await PF.fillForm({ trigger, mode, profile, inputMethod: state.settings.inputMethod, waitForm: trigger === 'auto' ? 1500 : 8000 });
      result.profileName = profile ? profile.name : null;
      if (result.continued) continuedOnce = true;
      result.rows.forEach((r) => { if (r.status !== 'filled') PF.memory.flagged[r.index] = true; });
      if (result.status === 'mismatch' || result.status === 'paused') lastPauseKey = pauseKey();
      lastResult = result;
      markRows(result);
      banner(result);
      return result;
    } finally {
      running = false;
    }
  }

  function pauseKey() {
    const s = PF.scan();
    const p = state && PF.activeProfile(state);
    return [s.ticketCount, PF.pilgrimRows(s).length, p && p.id, p && p.pilgrims.length].join('|');
  }

  /* ------------------------------------------------------------------ */
  /* Automatic fill when Pilgrim Details opens / re-renders             */
  /* ------------------------------------------------------------------ */
  let autoTimer = null;
  function scheduleAuto(delay) {
    clearTimeout(autoTimer);
    autoTimer = setTimeout(autoCheck, delay === undefined ? 200 : delay);
  }

  function rowNeedsFill(r, i) {
    if (PF.memory.userTouched[i] || PF.memory.flagged[i]) return false;
    return PF.FIELD_TYPES.some((t) => {
      const f = r.fields[t];
      if (!f) return t !== 'idNumber';
      return PF.collapse(PF.readField(f)) === '';
    });
  }

  async function autoCheck() {
    if (!live()) return;
    if (running) { scheduleAuto(800); return; }
    if (!state) await refreshState();
    let s;
    try { s = PF.scan(); } catch (e) { return; }
    const rows = PF.pilgrimRows(s);
    if (!rows.length) {
      if (formSeenAt && Date.now() - formSeenAt > 3000) {
        // Form gone (next step or navigation): forget per-form memory.
        PF.memory = { filled: {}, userTouched: {}, flagged: {} };
        formSeenAt = 0; continuedOnce = false; lastPauseKey = null;
      }
      return;
    }
    formSeenAt = Date.now();
    if (!state.settings.autoFill || s.excluded || !s.guards.cue) return;
    if (lastPauseKey && lastPauseKey === pauseKey()) return;
    if (!rows.some((r, i) => rowNeedsFill(r, i))) return;
    const now = Date.now();
    autoRuns = autoRuns.filter((t) => now - t < 60000);
    if (autoRuns.length >= 6) return;
    autoRuns.push(now);
    await runFill('auto');
  }

  const observer = new MutationObserver((muts) => {
    if (!live()) return;
    if (muts.every((m) => m.target && m.target.closest && m.target.closest('[data-pf-ui]'))) return;
    scheduleAuto();
  });
  observer.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled', 'hidden', 'aria-disabled', 'aria-hidden', 'style'] });
  cleanups.push(() => observer.disconnect(), () => clearTimeout(autoTimer));

  /* Manual edits: trusted typing inside a pilgrim row marks the row as user-owned. */
  function noteUserEdit(e) {
    if (!e.isTrusted || running) return;
    const t = e.target;
    if (!t || !t.closest || t.closest('[data-pf-ui]')) return;
    const rows = PF.pilgrimRows(PF.scan());
    rows.forEach((r, i) => { if (r.container.contains(t)) PF.memory.userTouched[i] = true; });
  }
  listen(document, 'input', noteUserEdit, true);
  listen(document, 'change', noteUserEdit, true);

  /* Alt+A fallback when Chrome does not deliver the command (e.g. shortcut unassigned). */
  listen(document, 'keydown', (e) => {
    if (!live()) return;
    if (!e.isTrusted || !e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyA') return;
    e.preventDefault();
    e.stopPropagation();
    triggerShortcut();
  }, true);
  function triggerShortcut() {
    const now = Date.now();
    if (now - lastShortcutAt < 1500) return null;
    lastShortcutAt = now;
    return runFill('shortcut');
  }

  /* ------------------------------------------------------------------ */
  /* Status and diagnostics                                             */
  /* ------------------------------------------------------------------ */
  function status() {
    const s = PF.scan();
    const rows = PF.pilgrimRows(s);
    const p = state ? PF.activeProfile(state) : null;
    return {
      ttd: true,
      version: chrome.runtime.getManifest().version,
      pilgrimForm: rows.length > 0,
      excluded: s.excluded ? s.guards.excludedReasons : [],
      serviceName: s.serviceName,
      ticketCount: s.ticketCount,
      rows: rows.filter((r) => r.complete).length,
      rowsSeen: rows.length,
      rowIssues: rows.filter((r) => !r.complete).map((r) => `Row ${rows.indexOf(r) + 1} — ${PF.CORE_TYPES.filter((t) => !r.fields[t]).concat(r.ambiguous).map((t) => PF.FIELD_LABELS[t]).join(', ')} not recognised`),
      profile: p ? { id: p.id, name: p.name, size: p.pilgrims.length, generalSaved: PF.GENERAL_FIELDS.filter((k) => p.general && p.general[k]).length } : null,
      generalFound: s.general ? PF.GENERAL_FIELDS.filter((k) => s.general[k] && s.general[k] !== 'ambiguous').length : 0,
      running,
      lastResult,
    };
  }

  function diagnostics() {
    const s = PF.scan();
    const rows = PF.pilgrimRows(s);
    const scrub = (t) => {
      let out = String(t || '').replace(/\d{6,}/g, '#'.repeat(4));
      const p = state && PF.activeProfile(state);
      if (p && p.name) out = out.split(p.name).join('<profile>');
      return out;
    };
    return {
      extension: 'TTD Pilgrim Forms ' + chrome.runtime.getManifest().version,
      generatedAt: new Date().toISOString(),
      userAgent: navigator.userAgent.replace(/\s*\(.*?\)\s*/, ' '),
      detection: {
        pilgrimForm: rows.length > 0,
        pilgrimCue: s.guards.cue,
        excludedReasons: s.guards.excludedReasons,
        ticketCountShown: s.ticketCount,
        serviceNameVisible: !!s.serviceName,
        controlsOnPage: s.controlsTotal,
        classifiedFields: s.counts,
        rowAnchor: s.anchorType,
        generalDetails: Object.fromEntries(PF.GENERAL_FIELDS.map((k) => {
          const f = s.general && s.general[k];
          if (!f) return [k, null];
          if (f === 'ambiguous') return [k, 'ambiguous'];
          return [k, { kind: f.kind, tag: f.el.tagName.toLowerCase(), labelSource: f.via, enabled: PF.isEnabled(f.el), hasValue: PF.collapse(PF.readField(f)) !== '' }];
        })),
        rows: rows.map((r, i) => ({
          row: i + 1,
          complete: r.complete,
          grouping: r.grouping,
          missing: r.missing,
          ambiguous: r.ambiguous,
          fields: Object.fromEntries(PF.FIELD_TYPES.map((t) => {
            const f = r.fields[t];
            return [t, f ? { kind: f.kind, tag: f.el.tagName.toLowerCase(), inputType: f.el.type || null, labelSource: f.via, enabled: PF.isEnabled(f.el), hasValue: PF.collapse(PF.readField(f)) !== '' } : null];
          })),
        })),
      },
      profile: state ? { selectedProfileSize: (PF.activeProfile(state) || { pilgrims: [] }).pilgrims.length, profiles: state.profiles.length } : null,
      settings: state ? state.settings : null,
      lastRun: lastResult ? {
        trigger: lastResult.trigger, mode: lastResult.mode, status: lastResult.status,
        ticketCount: lastResult.ticketCount, rowCount: lastResult.rowCount, profileSize: lastResult.profileSize,
        rows: lastResult.rows.map((r) => ({ row: r.index + 1, status: r.status, verified: !!r.verified })),
        durationMs: lastResult.ms, perf: lastResult.perf, general: lastResult.general || null, usedFirst: lastResult.usedFirst || 0,
        messages: lastResult.messages.map(scrub),
      } : null,
    };
  }

  const onMessage = (msg, sender, sendResponse) => {
    if (!msg || typeof msg.type !== 'string' || PF.__instance !== instance) return false;
    (async () => {
      if (!state) await refreshState();
      if (msg.type === 'PF_STATUS') return status();
      if (msg.type === 'PF_DIAG') return diagnostics();
      if (msg.type === 'PF_FILL') {
        if (msg.trigger === 'shortcut') { const r = await triggerShortcut(); return r || { status: 'busy', messages: [] }; }
        return runFill(msg.trigger || 'button', msg.mode);
      }
      return null;
    })().then(sendResponse, (e) => sendResponse({ error: String(e && e.message) }));
    return true;
  };
  chrome.runtime.onMessage.addListener(onMessage);
  cleanups.push(() => { try { chrome.runtime.onMessage.removeListener(onMessage); } catch (e) { /* ignore */ } });
  cleanups.push(() => { if (bannerHost) { bannerHost.remove(); bannerHost = null; } });

  refreshState().then(() => scheduleAuto(50));
})();
