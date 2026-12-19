/* TTD Pilgrim Forms — profile manager. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  let state = null;
  let selectedId = null;
  let saveTimer = null;
  let pendingImport = null;

  function notice(text, isErr) {
    const n = $('notice');
    n.textContent = text;
    n.className = 'notice' + (isErr ? ' err' : '');
    n.hidden = false;
    clearTimeout(notice._t);
    notice._t = setTimeout(() => (n.hidden = true), 6000);
  }
  const selected = () => state.profiles.find((p) => p.id === selectedId) || null;

  function save(immediate) {
    clearTimeout(saveTimer);
    $('saveState').textContent = 'Saving…';
    const go = async () => { await PF.saveState(state); $('saveState').textContent = 'Saved'; };
    if (immediate) return go();
    saveTimer = setTimeout(go, 350);
  }

  function renderList() {
    const ul = $('profileList');
    ul.textContent = '';
    state.profiles.forEach((p) => {
      const li = document.createElement('li');
      li.dataset.id = p.id;
      if (p.id === selectedId) li.classList.add('sel');
      const name = document.createElement('span'); name.textContent = p.name; li.appendChild(name);
      if (p.id === state.activeId) { const a = document.createElement('span'); a.className = 'act'; a.textContent = 'ACTIVE'; li.appendChild(a); }
      const c = document.createElement('span'); c.className = 'cnt'; c.textContent = String(p.pilgrims.length); c.title = `${p.pilgrims.length} pilgrim(s)`; li.appendChild(c);
      li.addEventListener('click', () => { selectedId = p.id; render(); });
      ul.appendChild(li);
    });
  }

  function pilgrimRow(p, i, total) {
    const tr = document.createElement('tr');
    const v = PF.validatePilgrim(p);
    if (!v.ok) tr.classList.add('invalid');
    const td = (cls) => { const t = document.createElement('td'); if (cls) t.className = cls; tr.appendChild(t); return t; };
    td('n').textContent = String(i + 1);
    const mk = (cls, key, attrs) => {
      const cell = td(cls);
      const inp = document.createElement('input');
      Object.assign(inp, attrs || {});
      inp.value = p[key] || '';
      inp.dataset.key = key;
      inp.addEventListener('input', () => { p[key] = inp.value; save(); markRow(tr, p); });
      inp.addEventListener('change', () => { renderList(); });
      cell.appendChild(inp);
      return inp;
    };
    mk('', 'name', { placeholder: 'Name as on Aadhaar', maxLength: 60 });
    mk('age', 'age', { placeholder: 'Age', inputMode: 'numeric', maxLength: 3 });
    const gcell = td('g');
    const g = document.createElement('select');
    g.dataset.key = 'gender';
    ['', 'Male', 'Female', 'Transgender'].forEach((x) => { const o = document.createElement('option'); o.value = x; o.textContent = x || 'Select'; g.appendChild(o); });
    g.value = PF.normalizeGender(p.gender);
    g.addEventListener('change', () => { p.gender = g.value; save(); markRow(tr, p); });
    gcell.appendChild(g);
    // Photo ID Proof per pilgrim; the number box edits the number for the chosen proof.
    // Both numbers are kept, so switching the proof never loses the other one.
    p.ids = p.ids || { Aadhaar: '', Passport: '' };
    p.idType = PF.normalizeIdType(p.idType) || 'Aadhaar';
    const tcell = td('t');
    const ts = document.createElement('select');
    ts.dataset.key = 'idType';
    PF.ID_TYPES.forEach((x) => { const o = document.createElement('option'); o.value = x; o.textContent = x; ts.appendChild(o); });
    ts.value = p.idType;
    tcell.appendChild(ts);
    const ncell = td('a');
    const num = document.createElement('input');
    num.dataset.key = 'idNumber';
    Object.assign(num, { autocomplete: 'off', spellcheck: false });
    const syncNum = () => {
      num.value = p.ids[p.idType] || '';
      num.placeholder = p.idType === 'Aadhaar' ? '12 digits' : 'Passport number';
      num.inputMode = p.idType === 'Aadhaar' ? 'numeric' : 'text';
      num.maxLength = p.idType === 'Aadhaar' ? 14 : 15;
    };
    syncNum();
    // Kept as text: leading zeros and spaces are preserved.
    num.addEventListener('input', () => { p.ids[p.idType] = num.value; save(); markRow(tr, p); });
    ts.addEventListener('change', () => { p.idType = ts.value; syncNum(); save(); markRow(tr, p); });
    ncell.appendChild(num);
    const ord = td('ord');
    const up = document.createElement('button'); up.className = 'icon'; up.textContent = '↑'; up.title = 'Move up'; up.disabled = i === 0;
    const dn = document.createElement('button'); dn.className = 'icon'; dn.textContent = '↓'; dn.title = 'Move down'; dn.disabled = i === total - 1;
    up.addEventListener('click', () => move(i, -1));
    dn.addEventListener('click', () => move(i, 1));
    ord.append(up, ' ', dn);
    const del = document.createElement('button'); del.className = 'icon'; del.textContent = '✕'; del.title = 'Remove pilgrim';
    del.addEventListener('click', () => {
      if (!confirm(`Remove pilgrim ${i + 1} from this profile?`)) return;
      selected().pilgrims.splice(i, 1); save(true); render();
    });
    td('').appendChild(del);
    const err = document.createElement('tr');
    err.className = 'errrow';
    const ec = document.createElement('td'); ec.colSpan = 8; ec.className = 'rowerr'; err.appendChild(ec);
    tr._err = ec;
    markRow(tr, p);
    return [tr, err];
  }
  function markRow(tr, p) {
    const v = PF.validatePilgrim(p);
    tr.classList.toggle('invalid', !v.ok);
    tr.querySelectorAll('input,select').forEach((el) => {
      const k = el.dataset.key;
      const bad = (k === 'name' && v.errors.some((e) => /^Name/.test(e))) || (k === 'age' && v.errors.some((e) => /^Age/.test(e))) ||
        (k === 'gender' && v.errors.some((e) => /^Gender/.test(e))) || (k === 'idType' && v.errors.some((e) => /^Photo ID Proof/.test(e))) ||
        (k === 'idNumber' && v.errors.some((e) => /^(Aadhaar|Passport) number/.test(e)));
      el.classList.toggle('bad', !!bad);
    });
    if (tr._err) tr._err.textContent = v.ok ? '' : v.errors.join(' · ');
  }
  function move(i, d) {
    const arr = selected().pilgrims;
    const j = i + d;
    if (j < 0 || j >= arr.length) return;
    [arr[i], arr[j]] = [arr[j], arr[i]];
    save(true);
    render();
  }

  function render() {
    if (!state.profiles.find((p) => p.id === selectedId)) selectedId = state.activeId || (state.profiles[0] && state.profiles[0].id) || null;
    renderList();
    const p = selected();
    $('emptyEditor').hidden = !!p;
    $('editorBody').hidden = !p;
    if (!p) return;
    $('profileName').value = p.name;
    $('makeActive').disabled = p.id === state.activeId;
    $('makeActive').textContent = p.id === state.activeId ? 'Active for filling' : 'Use for filling';
    const tb = $('pilgrimRows');
    tb.textContent = '';
    p.pilgrims.forEach((pl, i) => pilgrimRow(pl, i, p.pilgrims.length).forEach((r) => tb.appendChild(r)));
    p.general = PF.cleanGeneral(p.general);
    document.querySelectorAll('[data-gkey]').forEach((inp) => { inp.value = p.general[inp.dataset.gkey] || ''; });
    markGeneral(p);
  }
  function markGeneral(p) {
    const v = PF.validateGeneral(p.general);
    $('generalErr').textContent = v.ok ? '' : v.errors.join(' · ');
    document.querySelectorAll('[data-gkey]').forEach((inp) => {
      const label = PF.GENERAL_LABELS[inp.dataset.gkey];
      inp.classList.toggle('bad', v.errors.some((e) => e.startsWith(label) || (inp.dataset.gkey === 'pincode' && /^Pincode/.test(e))));
    });
  }

  function uniqueName(base) {
    let name = base, k = 2;
    while (state.profiles.some((p) => p.name === name)) name = `${base} (${k++})`;
    return name;
  }

  /* ------------------------------ Import ------------------------------ */
  async function onImportFile(file) {
    pendingImport = null;
    $('importPreview').hidden = false;
    $('importErrors').textContent = '';
    try {
      const res = await PF.parseImportFile(file);
      pendingImport = res;
      const groups = new Set(res.pilgrims.map((p) => p.profile || ''));
      const multi = groups.size > 1 || (groups.size === 1 && !groups.has(''));
      $('importSummary').textContent = `${res.format}: ${res.pilgrims.length} valid pilgrim(s)` + (res.errors.length ? `, ${res.errors.length} problem(s) — rows with problems will not be imported.` : '.') + (multi ? ` Profile column found: ${groups.size} profile(s) will be created.` : '');
      res.warnings.forEach((w) => { const li = document.createElement('li'); li.style.color = '#6b6358'; li.textContent = w; $('importErrors').appendChild(li); });
      res.errors.forEach((e) => { const li = document.createElement('li'); li.textContent = e.row ? `Row ${e.row}: ${e.message}` : e.message; $('importErrors').appendChild(li); });
      $('importName').value = uniqueName(file.name.replace(/\.[^.]+$/, '') || 'Imported');
      document.querySelectorAll('.import-controls').forEach((x) => (x.hidden = multi));
      $('doImport').disabled = res.pilgrims.length === 0;
      $('doImport').textContent = res.pilgrims.length ? `Import ${res.pilgrims.length} pilgrim(s)` : 'Nothing to import';
    } catch (e) {
      $('importSummary').textContent = 'Could not read this file: ' + e.message;
      $('doImport').disabled = true;
    }
  }
  async function doImport() {
    if (!pendingImport || !pendingImport.pilgrims.length) return;
    const clean = (p) => PF.cleanPilgrim({ name: p.name, age: p.age, gender: p.gender, idType: p.idType, ids: p.ids });
    const groups = new Map();
    pendingImport.pilgrims.forEach((p) => { const k = p.profile || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(clean(p)); });
    const multi = groups.size > 1 || !groups.has('');
    if (multi) {
      groups.forEach((list, name) => {
        const pr = { id: PF.uid(), name: uniqueName(name || 'Imported'), pilgrims: list };
        state.profiles.push(pr);
        selectedId = pr.id;
      });
    } else {
      const mode = document.querySelector('input[name=importMode]:checked').value;
      const list = groups.get('');
      if (mode === 'new' || !selected()) {
        const pr = { id: PF.uid(), name: uniqueName($('importName').value.trim() || 'Imported'), pilgrims: list };
        state.profiles.push(pr);
        selectedId = pr.id;
      } else if (mode === 'append') selected().pilgrims.push(...list);
      else {
        if (!confirm('Replace all pilgrims in the selected profile with the imported ones?')) return;
        selected().pilgrims = list;
      }
    }
    if (!state.activeId) state.activeId = selectedId;
    await save(true);
    notice(`Imported ${pendingImport.pilgrims.length} pilgrim(s).`);
    pendingImport = null;
    $('importPreview').hidden = true;
    $('importFile').value = '';
    render();
  }

  function download(name, text, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function init() {
    state = await PF.loadState();
    if (state.migratedFrom === 'legacy') notice('Profiles from your earlier version were kept and converted.');
    selectedId = state.activeId;
    render();
    $('setAutoFill').checked = state.settings.autoFill;
    $('setBanner').checked = state.settings.showBanner;
    $('setMode').value = state.settings.continueMode;
    $('setInput').value = state.settings.inputMethod || 'auto';
    $('setInput').addEventListener('change', (e) => { state.settings.inputMethod = e.target.value; save(true); });
    $('setAutoFill').addEventListener('change', (e) => { state.settings.autoFill = e.target.checked; save(true); });
    $('setBanner').addEventListener('change', (e) => { state.settings.showBanner = e.target.checked; save(true); });
    $('setMode').addEventListener('change', (e) => { state.settings.continueMode = e.target.value; save(true); });

    $('newProfile').addEventListener('click', () => {
      const pr = { id: PF.uid(), name: uniqueName('New profile'), pilgrims: [], general: PF.cleanGeneral({ country: 'India' }) };
      state.profiles.push(pr);
      selectedId = pr.id;
      if (!state.activeId) state.activeId = pr.id;
      save(true); render();
      $('profileName').focus(); $('profileName').select();
    });
    $('profileName').addEventListener('input', (e) => { const p = selected(); if (p) { p.name = e.target.value.trim() || p.name; save(); } });
    $('profileName').addEventListener('change', () => renderList());
    $('makeActive').addEventListener('click', () => { state.activeId = selectedId; save(true); render(); });
    $('deleteProfile').addEventListener('click', () => {
      const p = selected();
      if (!p || !confirm(`Delete profile "${p.name}" and its ${p.pilgrims.length} pilgrim(s)? This cannot be undone.`)) return;
      state.profiles = state.profiles.filter((x) => x.id !== p.id);
      if (state.activeId === p.id) state.activeId = state.profiles[0] ? state.profiles[0].id : null;
      selectedId = state.activeId;
      save(true); render();
    });
    $('addPilgrim').addEventListener('click', () => {
      selected().pilgrims.push(PF.cleanPilgrim({ name: '', age: '', gender: '', idType: 'Aadhaar' }));
      save(true); render();
      const rows = $('pilgrimRows').querySelectorAll('tr:not(.errrow)');
      const last = rows[rows.length - 1];
      if (last) last.querySelector('input').focus();
    });
    document.querySelectorAll('[data-gkey]').forEach((inp) => inp.addEventListener('input', () => {
      const p = selected();
      if (!p) return;
      p.general = PF.cleanGeneral(p.general);
      p.general[inp.dataset.gkey] = inp.value;
      save();
      markGeneral(p);
    }));
    $('importFile').addEventListener('change', (e) => { if (e.target.files[0]) onImportFile(e.target.files[0]); });
    $('doImport').addEventListener('click', doImport);
    $('sampleLink').addEventListener('click', (e) => { e.preventDefault(); download('pilgrims-sample.csv', PF.SAMPLE_CSV, 'text/csv'); });
    $('exportBackup').addEventListener('click', () => {
      download(`ttd-pilgrim-forms-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ app: 'TTD Pilgrim Forms', schema: PF.SCHEMA_VERSION, profiles: state.profiles, activeId: state.activeId, settings: state.settings }, null, 2), 'application/json');
    });
    $('importBackup').addEventListener('change', async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!data || !Array.isArray(data.profiles)) throw new Error('not a TTD Pilgrim Forms backup');
        if (!confirm(`Restore ${data.profiles.length} profile(s) from the backup? They will be added next to your current profiles.`)) return;
        const raw = {}; raw[PF.KEYS.profiles] = data.profiles;
        const restored = PF.normalizeState(raw).state.profiles.map((p) => Object.assign(p, { id: PF.uid(), name: uniqueName(p.name) }));
        state.profiles.push(...restored);
        await save(true); render();
        notice(`Restored ${restored.length} profile(s).`);
      } catch (err) { notice('Could not restore: ' + err.message, true); }
      e.target.value = '';
    });
    chrome.storage.onChanged.addListener(async (ch, area) => {
      if (area !== 'local' || document.activeElement && /INPUT|SELECT/.test(document.activeElement.tagName)) return;
      state = await PF.loadState();
      render();
    });
  }
  init();
})();
