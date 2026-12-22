/* TTD Pilgrim Forms — filler.
 * One code path for automatic fill, the "Fill only" button and Alt+A.
 * Messages produced here never contain names, ages or ID numbers.
 */
(function () {
  'use strict';
  const PF = (globalThis.PF = globalThis.PF || {});
  const L = () => PF.FIELD_LABELS;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  PF.sleep = sleep;

  async function waitFor(fn, timeout, interval) {
    const end = Date.now() + (timeout || 3000);
    for (;;) {
      let v;
      try { v = fn(); } catch (e) { v = null; }
      if (v) return v;
      if (Date.now() >= end) return null;
      await sleep(interval || 100);
    }
  }
  PF.waitFor = waitFor;

  /* ------------------------------------------------------------------ */
  /* Canonical values                                                   */
  /* ------------------------------------------------------------------ */
  const isPlaceholderText = (t) => !t || /^(-+\s*)?(select|choose|please\s*select|pick|--)/i.test(t) || /^[-\s]+$/.test(t);
  const AADHAAR_OPTION_RE = /^aadha?ar(\s*card)?$/i; // Aadhaar, Aadhar, Aadhaar Card, Aadhar Card (any case)
  const PASSPORT_OPTION_RE = /^passport(\s*(card|number|no\.?))?$/i;
  const ID_OPTION_RE = { aadhaar: AADHAAR_OPTION_RE, passport: PASSPORT_OPTION_RE };
  const ID_LABEL = { aadhaar: 'Aadhaar', passport: 'Passport', other: 'another ID type' };

  function canonGender(t) {
    t = PF.collapse(t).toLowerCase();
    if (!t || isPlaceholderText(t)) return '';
    if (/^(female|f)\b/.test(t)) return 'Female';
    if (/^(male|m)\b/.test(t)) return 'Male';
    if (/trans|third|other/.test(t)) return 'Transgender';
    return 'other:' + t;
  }
  function canonIdType(t) {
    t = PF.collapse(t);
    if (!t || isPlaceholderText(t)) return '';
    if (/aadha?ar/i.test(t)) return 'aadhaar';
    if (/passport/i.test(t)) return 'passport';
    return 'other';
  }
  const canonName = (t) => PF.collapse(t).toLowerCase();
  const canonDigits = (t) => String(t || '').replace(/\D+/g, '');
  const canonId = (t) => String(t || '').replace(/[^0-9A-Za-z]+/g, '').toUpperCase();

  const canonPlace = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  function sameValue(type, current, target) {
    if (type === 'g:email') return PF.collapse(current).toLowerCase() === PF.collapse(target).toLowerCase() && !!target;
    if (type === 'g:pincode') return canonId(current) === canonId(target) && !!target;
    if (type === 'g:country' || type === 'g:state' || type === 'g:city') return canonPlace(current) === canonPlace(target) && !!target;
    switch (type) {
      case 'name': return canonName(current) === canonName(target);
      case 'age': return canonDigits(current) === canonDigits(target) && canonDigits(current) !== '';
      case 'gender': return canonGender(current) === target;
      case 'idType': return canonIdType(current) === target;
      case 'idNumber': return canonId(current) === target && target !== '';
    }
    return false;
  }

  /* ------------------------------------------------------------------ */
  /* Reading                                                            */
  /* ------------------------------------------------------------------ */
  function readField(f) {
    if (!f || !f.el) return '';
    const el = f.el;
    if (f.kind === 'text' || f.kind === 'textDropdown') return el.value || '';
    if (f.kind === 'select') {
      const o = el.options[el.selectedIndex];
      if (!o) return '';
      const t = PF.collapse(o.textContent);
      return o.value === '' && isPlaceholderText(t) ? '' : isPlaceholderText(t) ? '' : t;
    }
    const wrap = PF.controlWrapper(f);
    let t = '';
    const single = (f.kind === 'comboInput' ? wrap : el).querySelector(
      '[class*=singleValue i],[class*=single-value i],.ng-value-label,.ant-select-selection-item,.p-dropdown-label,.mat-mdc-select-value-text,.mat-select-value-text,[data-pf-value]'
    );
    if (single) t = PF.textOf(single);
    else if (f.kind === 'comboInput') t = el.value || '';
    else {
      const ph = el.querySelector('[class*=placeholder i]');
      t = PF.textOf(el, ph ? [ph] : []);
    }
    t = PF.collapse(t);
    return isPlaceholderText(t) ? '' : t;
  }
  PF.readField = readField;

  /* ------------------------------------------------------------------ */
  /* Writing                                                            */
  /* ------------------------------------------------------------------ */
  function setNative(el, v) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : el.tagName === 'SELECT' ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, v);
  }
  function fire(el, type, init) {
    let ev;
    if (/^(pointer)/.test(type)) ev = new PointerEvent(type, Object.assign({ bubbles: true, cancelable: true, composed: true, pointerId: 1, isPrimary: true, button: 0, buttons: type === 'pointerdown' ? 1 : 0 }, init));
    else if (/^(mouse|click)/.test(type)) ev = new MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, composed: true, button: 0, buttons: type === 'mousedown' ? 1 : 0, view: window }, init));
    else if (/^key/.test(type)) {
      ev = new KeyboardEvent(type, Object.assign({ bubbles: true, cancelable: true, composed: true }, init));
      const codes = { ArrowDown: 40, Enter: 13, Escape: 27, ' ': 32 };
      const kc = codes[init && init.key] || 0;
      try { Object.defineProperty(ev, 'keyCode', { get: () => kc }); Object.defineProperty(ev, 'which', { get: () => kc }); } catch (e) { /* ignore */ }
    } else if (type === 'input') ev = new InputEvent('input', Object.assign({ bubbles: true, composed: true, inputType: 'insertText' }, init));
    else ev = new Event(type, Object.assign({ bubbles: true, cancelable: true }, init));
    el.dispatchEvent(ev);
  }
  function mouseSeq(el, types) {
    const r = el.getBoundingClientRect();
    const init = { clientX: r.left + Math.min(r.width / 2, 20), clientY: r.top + r.height / 2 };
    types.forEach((t) => fire(el, t, init));
  }

  async function setText(el, value) {
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    el.focus();
    setNative(el, value);
    fire(el, 'input', { data: value });
    fire(el, 'change');
    if (el.value !== value) {
      // Masked or key-driven inputs: type character by character.
      setNative(el, '');
      fire(el, 'input', { inputType: 'deleteContentBackward' });
      for (const ch of value) {
        fire(el, 'keydown', { key: ch });
        setNative(el, el.value + ch);
        fire(el, 'input', { data: ch });
        fire(el, 'keyup', { key: ch });
      }
      fire(el, 'change');
    }
    el.blur();
  }

  function chooseNativeSelect(el, matcher) {
    const opts = Array.from(el.options);
    const idx = opts.findIndex((o) => matcher(PF.collapse(o.textContent)));
    if (idx < 0) return { ok: false, reason: 'not-available' };
    el.focus();
    setNative(el, opts[idx].value);
    el.selectedIndex = idx;
    fire(el, 'input');
    fire(el, 'change');
    el.blur();
    return { ok: true };
  }

  const OPTION_SEL = '[role=option],mat-option,.mat-mdc-option,.ng-option,.p-dropdown-item,.ant-select-item-option,li[data-value],[class*=option i]';
  function visibleOptions(scope) {
    const root = scope || document;
    let list = Array.from(root.querySelectorAll(OPTION_SEL)).filter((o) => o.tagName !== 'OPTION' && !o.closest('[data-pf-ui],select') && PF.isRendered(o));
    // keep leaf-most option elements
    list = list.filter((o) => !list.some((x) => x !== o && o.contains(x)));
    // drop containers like "options-wrapper" that hold no text
    return list.filter((o) => PF.collapse(o.textContent).length > 0 && PF.collapse(o.textContent).length < 60);
  }
  function optionsFor(trigger, before) {
    const ids = [trigger.getAttribute('aria-controls'), trigger.getAttribute('aria-owns')].filter(Boolean).join(' ').split(/\s+/).filter(Boolean);
    for (const id of ids) {
      const box = document.getElementById(id);
      if (box && PF.isRendered(box)) {
        const o = visibleOptions(box);
        if (o.length) return o;
      }
    }
    const all = visibleOptions();
    const fresh = all.filter((o) => !before.has(o));
    return fresh.length ? fresh : [];
  }
  function closeMenus(target) {
    [target, document.activeElement, document.body].forEach((el) => {
      if (el) { fire(el, 'keydown', { key: 'Escape', code: 'Escape' }); fire(el, 'keyup', { key: 'Escape', code: 'Escape' }); }
    });
  }

  async function chooseCustom(f, matcher) {
    if (!PF.isPickEnabled(f.el)) return { ok: false, reason: 'disabled' };
    const trigger = f.kind === 'comboInput' ? PF.controlWrapper(f) : f.el;
    const focusEl = f.kind === 'comboInput' ? f.el : trigger;
    const before = new Set(visibleOptions());
    const beforeChoices = new Set(choiceElements(trigger));
    trigger.scrollIntoView({ block: 'center', inline: 'nearest' });
    const attempts = [
      () => mouseSeq(trigger, ['pointerdown', 'mousedown']),
      () => mouseSeq(trigger, ['pointerup', 'mouseup', 'click']),
      () => { focusEl.focus(); fire(focusEl, 'keydown', { key: 'ArrowDown', code: 'ArrowDown' }); },
      () => { focusEl.focus(); fire(focusEl, 'keydown', { key: 'Enter', code: 'Enter' }); },
      () => { focusEl.focus(); fire(focusEl, 'keydown', { key: ' ', code: 'Space' }); },
    ];
    let opts = null;
    for (const a of attempts) {
      a();
      opts = await waitFor(() => {
        const o = optionsFor(trigger, before);
        if (o.length) return o;
        const g = freshChoices(trigger, beforeChoices);
        return g.length ? g : null;
      }, 700, 30);
      if (opts) break;
    }
    if (!opts) { closeMenus(focusEl); return { ok: false, reason: 'no-options' }; }
    const pick = opts.find((o) => matcher(PF.collapse(o.textContent)));
    if (!pick) { closeMenus(focusEl); await sleep(100); return { ok: false, reason: 'not-available' }; }
    pick.scrollIntoView({ block: 'nearest' });
    mouseSeq(pick, ['pointerover', 'mouseover', 'pointermove', 'mousemove', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
    await sleep(40);
    if (PF.isRendered(pick) && pick.isConnected && optionsFor(trigger, before).length) {
      // Some menus select on Enter after highlight, others need a close.
      closeMenus(focusEl);
    }
    if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
      try { document.activeElement.blur(); } catch (e) { /* ignore */ }
    }
    await sleep(20);
    return { ok: true };
  }

  /* Generic choice finder: any short visible text that appeared after the dropdown opened.
   * Used when a list has no ARIA roles or option classes (TTD's own dropdowns). */
  const SKIP_TAGS = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|PATH|OPTION|SELECT|INPUT|TEXTAREA|LABEL)$/;
  /** Truly visible to a person: not transparent, not clipped away by a closed container. */
  function seenByUser(e) {
    if (!PF.isRendered(e)) return false;
    const r = e.getBoundingClientRect();
    for (let a = e; a && a !== document.documentElement; a = a.parentElement) {
      const st = getComputedStyle(a);
      if (parseFloat(st.opacity) < 0.1) return false;
      if (a !== e && (st.overflowX !== 'visible' || st.overflowY !== 'visible')) {
        const ar = a.getBoundingClientRect();
        if (r.bottom <= ar.top + 1 || r.top >= ar.bottom - 1 || r.right <= ar.left + 1 || r.left >= ar.right - 1) return false;
      }
    }
    return true;
  }
  /** Short text items near a field (where its dropdown list would appear). */
  function choiceElements(anchorEl) {
    const ar = anchorEl.getBoundingClientRect();
    const out = [];
    const all = document.body.getElementsByTagName('*');
    for (let k = 0; k < all.length; k++) {
      const e = all[k];
      if (SKIP_TAGS.test(e.tagName.toUpperCase())) continue;
      let own = '';
      for (const n of e.childNodes) if (n.nodeType === 3) own += n.nodeValue;
      own = PF.collapse(own);
      if (!own || own.length > 40) continue;
      if (e.contains(anchorEl) || e.closest('[data-pf-ui],label')) continue;
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (!(r.right > ar.left - 40 && r.left < ar.right + 40 && Math.abs(r.top - ar.bottom) < 420)) continue;
      if (!seenByUser(e)) continue;
      out.push(e);
    }
    return out.sort((x, y) => Math.abs(x.getBoundingClientRect().top - ar.bottom) - Math.abs(y.getBoundingClientRect().top - ar.bottom));
  }
  function freshChoices(anchorEl, before) {
    return choiceElements(anchorEl).filter((e) => !before.has(e));
  }
  /** True when new items look like an opened list (two or more items stacked in one column, or a
   *  list item / option element), not a stray badge or message that another script added. */
  function looksLikeList(items, anchorEl) {
    if (!items.length) return false;
    const badge = (e) => /badge|tooltip|toast|chip|snack|popover-arrow/i.test(String(e.className) + ' ' + String((e.parentElement && e.parentElement.className) || ''));
    items = items.filter((e) => !badge(e));
    if (!items.length) return false;
    if (items.some((e) => e.matches('li,[role=option],mat-option,.ng-option,[class*=option i],[class*=listItem i],[class*=list-item i]'))) return true;
    const lefts = {};
    items.forEach((e) => { const k = Math.round(e.getBoundingClientRect().left / 6); lefts[k] = (lefts[k] || 0) + 1; });
    if (Object.values(lefts).some((n) => n >= 2)) return true;
    // A single choice directly under the field, overlapping it (a one-item list).
    if (anchorEl) {
      const ar = anchorEl.getBoundingClientRect();
      return items.some((e) => {
        const r = e.getBoundingClientRect();
        const overlap = Math.min(r.right, ar.right) - Math.max(r.left, ar.left);
        return r.top >= ar.bottom - 4 && r.top - ar.bottom < 90 && overlap >= Math.min(ar.width, r.width) * 0.5;
      });
    }
    return false;
  }
  /** Fallback: a visible matching item near the field, even if it was on the page before
   *  (lists that are always rendered). Items inside another form field are ignored. */
  function nearbyMatch(anchorEl, matcher) {
    return choiceElements(anchorEl).find((e) => matcher(PF.collapse(e.textContent)) &&
      !(e.closest('div,li,td') && e.closest('div,li,td').querySelector('input,select,textarea'))) || null;
  }

  function chevronFor(el) {
    let box = el.parentElement;
    for (let k = 0; k < 3 && box; k++, box = box.parentElement) {
      if (box.querySelectorAll('input,select,textarea').length > 1) break;
      const c = box.querySelector('svg,button,[class*=icon i],[class*=arrow i],[class*=chevron i],[class*=indicator i],[class*=adornment i]');
      if (c && !c.contains(el)) return c;
    }
    return null;
  }

  async function chooseTextDropdown(f, matcher, hint) {
    const el = f.el;
    if (!PF.isPickEnabled(el)) return { ok: false, reason: 'disabled' };
    if (el.list && el.list.options && el.list.options.length) {
      const opt = Array.from(el.list.options).find((o) => matcher(PF.collapse(o.value || o.textContent)) || matcher(PF.collapse(o.textContent)));
      if (!opt) return { ok: false, reason: 'not-available' };
      await setText(el, opt.value);
      return { ok: true };
    }
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const before = new Set(choiceElements(el));
    const chevron = chevronFor(el);
    const attempts = [
      () => { mouseSeq(el, ['pointerdown', 'mousedown']); el.focus(); mouseSeq(el, ['pointerup', 'mouseup', 'click']); },
      () => { if (chevron) mouseSeq(chevron, ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']); },
      () => { el.focus(); fire(el, 'keydown', { key: 'ArrowDown', code: 'ArrowDown' }); },
    ];
    let sawList = false, pick = null;
    const order = [learned.open || 0].concat([0, 1, 2].filter((x) => x !== (learned.open || 0)));
    for (const idx of order) {
      const a = attempts[idx];
      a();
      pick = await waitFor(() => {
        const fresh = freshChoices(el, before);
        if (looksLikeList(fresh, el)) sawList = true;
        return fresh.find((e) => matcher(PF.collapse(e.textContent))) || nearbyMatch(el, matcher);
      }, 700, 30);
      if (pick || sawList) { learnOpen(idx); break; }
    }
    if (!pick && hint) {
      // Searchable dropdowns: type the choice to filter the list, then pick it.
      el.focus();
      setNative(el, hint);
      fire(el, 'input', { data: hint });
      pick = await waitFor(() => {
        const fresh = freshChoices(el, before);
        if (looksLikeList(fresh, el)) sawList = true;
        return fresh.find((e) => matcher(PF.collapse(e.textContent))) || nearbyMatch(el, matcher);
      }, 1000, 30);
      if (!pick) { setNative(el, ''); fire(el, 'input', { inputType: 'deleteContentBackward' }); }
    }
    if (!pick) {
      closeMenus(el);
      try { el.blur(); } catch (e) { /* ignore */ }
      await sleep(100);
      return { ok: false, reason: sawList ? 'not-available' : 'no-options' };
    }
    pick.scrollIntoView({ block: 'nearest' });
    mouseSeq(pick, ['pointerover', 'mouseover', 'pointermove', 'mousemove', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
    await sleep(40);
    try { el.blur(); } catch (e) { /* ignore */ }
    return { ok: true };
  }

  /* ------------------------------------------------------------------ */
  /* Input methods                                                      */
  /*   events  – value set by script + page events (fastest)            */
  /*   editing – Chrome's own text-insertion command: the page receives */
  /*             real (trusted) input events, no permission needed      */
  /*   real    – real keyboard & mouse through the Chrome debugger,     */
  /*             indistinguishable from a person (TTD tabs only)        */
  /* ------------------------------------------------------------------ */
  /* Learned memory ("what works on this site"), kept in chrome.storage.local as pf_learned for
   * 14 days. In Automatic mode the method that last worked is tried first, so later fields and
   * later fills skip slow attempts that failed before. No personal data is stored here. */
  const LEARN_TTL = 14 * 24 * 3600 * 1000;
  const freshLearned = () => ({ text: null, pick: null, open: 0, at: 0 });
  let learned = freshLearned();
  let learnTimer = null;
  PF.loadLearned = async function () {
    try {
      const r = await chrome.storage.local.get('pf_learned');
      const l = r && r.pf_learned;
      learned = l && Date.now() - (l.at || 0) < LEARN_TTL ? Object.assign(freshLearned(), l) : freshLearned();
    } catch (e) { /* keep defaults */ }
  };
  function persistLearned() {
    clearTimeout(learnTimer);
    learnTimer = setTimeout(() => { try { chrome.storage.local.set({ pf_learned: learned }); } catch (e) { /* ignore */ } }, 300);
  }
  function remember(kind, method) {
    if (inputMode !== 'auto' || learned[kind] === method) return;
    learned[kind] = method; learned.at = Date.now(); persistLearned();
  }
  function learnOpen(idx) {
    if (idx < 0 || learned.open === idx) return;
    learned.open = idx; learned.at = Date.now(); persistLearned();
  }

  let inputMode = 'auto';
  let realUsed = false;
  function setInputMethod(m) { inputMode = m === 'events' || m === 'real' ? m : 'auto'; }
  function textMethods() {
    if (inputMode === 'events') return ['events'];
    if (inputMode === 'real') return ['real'];
    return learned.text === 'real' ? ['real', 'editing'] : ['editing', 'real'];
  }
  function pickMethods() {
    if (inputMode === 'events') return ['events'];
    if (inputMode === 'real') return ['real'];
    return learned.pick === 'real' ? ['real', 'events'] : ['events', 'real'];
  }
  const canEscalate = () => inputMode !== 'events';

  function hitsElement(el, x, y) {
    const hit = document.elementFromPoint(x, y);
    if (!hit) return false;
    if (hit === el || el.contains(hit) || hit.contains(el)) return true;
    const lab = hit.closest('label');
    if (lab && el.id && lab.htmlFor === el.id) return true;
    const box = el.closest('[class*=FormControl],[class*=form-group],[class*=field]');
    return !!(box && box.contains(hit) && box.querySelectorAll('input,select,textarea').length <= 1);
  }
  async function pointFor(el) {
    let r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > window.innerHeight || r.left < 0 || r.right > window.innerWidth) {
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
      await sleep(40);
      r = el.getBoundingClientRect();
    }
    for (const fx of [0.5, 0.25, 0.75, 0.1]) {
      const x = Math.round(r.left + r.width * fx), y = Math.round(r.top + r.height / 2);
      if (hitsElement(el, x, y)) return { x, y };
    }
    return null;
  }
  async function realSend(ops) {
    realUsed = true;
    let res;
    try { res = await chrome.runtime.sendMessage({ type: 'PF_REAL', ops }); } catch (e) { throw new Error('real keyboard unavailable'); }
    if (!res || !res.ok) throw new Error((res && res.error) || 'real keyboard unavailable');
    return res;
  }
  PF.real = {
    async click(el) {
      let p = await pointFor(el);
      if (!p) throw new Error('field is covered');
      let res = await realSend([{ op: 'click', x: p.x, y: p.y }]);
      if (res.attachedNow) {
        await sleep(300); // Chrome's debugging bar can shift the page; measure again
        p = await pointFor(el);
        if (!p) throw new Error('field is covered');
        await realSend([{ op: 'click', x: p.x, y: p.y }]);
      }
    },
    async type(el, text, noClear) {
      await PF.real.click(el);
      await realSend(noClear ? [{ op: 'type', text }] : [{ op: 'clear' }, { op: 'type', text }]);
    },
    async key(k) { await realSend([{ op: 'key', key: k }]); },
    async end() {
      if (!realUsed) return;
      realUsed = false;
      try { await chrome.runtime.sendMessage({ type: 'PF_REAL', ops: [{ op: 'end' }] }); } catch (e) { /* ignore */ }
    },
  };

  async function typeWith(el, value, method) {
    if (method === 'real') {
      await PF.real.type(el, value);
      try { el.blur(); } catch (e) { /* ignore */ }
      return;
    }
    if (method === 'editing') {
      el.scrollIntoView({ block: 'center', inline: 'nearest' });
      el.focus();
      try { el.select(); } catch (e) { /* number inputs */ }
      let ok = false;
      try { ok = document.execCommand('insertText', false, value); } catch (e) { ok = false; }
      if (!ok) { await setText(el, value); return; }
      el.blur();
      return;
    }
    await setText(el, value);
  }

  async function realChoose(f, matcher, hint) {
    if (f.kind === 'select') return chooseNativeSelect(f.el, matcher);
    if (!PF.isPickEnabled(f.el)) return { ok: false, reason: 'disabled' };
    const anchor = f.el;
    const clickTarget = f.kind === 'comboInput' ? PF.controlWrapper(f) : f.el;
    closeMenus(anchor);
    try { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); } catch (e) { /* ignore */ }
    await sleep(60);
    const before = new Set(choiceElements(anchor));
    const beforeOpts = new Set(visibleOptions());
    const findPick = () => {
      const o = optionsFor(clickTarget, beforeOpts).find((e) => matcher(PF.collapse(e.textContent)));
      return o || freshChoices(anchor, before).find((e) => matcher(PF.collapse(e.textContent))) || nearbyMatch(anchor, matcher);
    };
    const sawAny = () => optionsFor(clickTarget, beforeOpts).length > 0 || looksLikeList(freshChoices(anchor, before), anchor);
    let typed = false;
    await PF.real.click(clickTarget);
    let pick = await waitFor(findPick, 1000, 30);
    if (!pick) { await PF.real.key('ArrowDown'); pick = await waitFor(findPick, 800, 30); }
    if (!pick && hint && (f.kind === 'textDropdown' || f.kind === 'comboInput')) {
      await PF.real.type(f.el, hint);
      typed = true;
      pick = await waitFor(findPick, 1000, 30);
    }
    if (!pick) {
      const saw = sawAny();
      if (typed) { try { await PF.real.click(f.el); await realSend([{ op: 'clear' }]); } catch (e) { /* ignore */ } }
      try { await PF.real.key('Escape'); } catch (e) { /* ignore */ }
      try { f.el.blur(); } catch (e) { /* ignore */ }
      return { ok: false, reason: saw ? 'not-available' : 'no-options' };
    }
    await PF.real.click(pick);
    await sleep(50);
    try { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur(); } catch (e) { /* ignore */ }
    return { ok: true };
  }

  async function chooseWith(f, matcher, hint, method) {
    if (method === 'real') return realChoose(f, matcher, hint);
    // When real input is available, don't type hints with script events: typed text could look
    // like a selection the page never recorded.
    return choose(f, matcher, canEscalate() ? null : hint);
  }

  /** A validation message the page shows for this field ("Name cannot be empty", "Invalid …"),
   *  or the field marked invalid. A message after filling means the page did not take the value. */
  const ERR_RE = /(cannot be (empty|blank)|can't be (empty|blank)|is required|required field|^required$|invalid|please (enter|select|provide)|enter (a )?valid|must (be|have|contain)|not valid)/i;
  function fieldError(f) {
    if (!f || !f.el) return null;
    const el = f.el;
    const described = (el.getAttribute('aria-describedby') || '').split(/\s+/).map((id) => id && document.getElementById(id)).filter(Boolean);
    for (const d of described) { const t = PF.collapse(d.textContent); if (t && ERR_RE.test(t) && PF.isRendered(d)) return t; }
    let box = el.parentElement, scope = null;
    for (let k = 0; k < 4 && box && box !== document.body; k++, box = box.parentElement) {
      if (box.querySelectorAll('input,select,textarea,[role=combobox]').length > 1) break;
      scope = box;
    }
    if (scope) {
      const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        const t = PF.collapse(n.nodeValue);
        if (t && t.length < 90 && ERR_RE.test(t) && n.parentElement && PF.isRendered(n.parentElement) && !n.parentElement.closest('label')) return t;
      }
    }
    if (el.getAttribute('aria-invalid') === 'true' && PF.collapse(readField(f)) !== '') return 'the field is marked invalid';
    return null;
  }
  PF.fieldError = fieldError;

  /** Sets one field, escalating through the input methods until the value sticks. */
  async function fieldStep(i, type, target, matcher, hint, methods) {
    const isPick = type === 'gender' || type === 'idType';
    methods = methods || (isPick ? pickMethods() : textMethods());
    let lastReason = 'did-not-stick';
    for (const m of methods) {
      const row = getRow(i);
      const f = row && row.fields[type];
      if (!f) return { ok: false, reason: 'missing' };
      if (sameValue(type, readField(f), target) && !fieldError(f)) return { ok: true };
      if (!isPick && !PF.isEnabled(f.el)) return { ok: false, reason: 'disabled' };
      try {
        if (isPick) {
          const r = await chooseWith(f, matcher, hint, m);
          if (!r.ok) {
            lastReason = r.reason;
            if (r.reason === 'not-available' || r.reason === 'disabled') return r; // shown without this choice / locked
            continue;
          }
        } else {
          await typeWith(f.el, target, m);
        }
      } catch (e) {
        lastReason = 'real-failed:' + (e && e.message ? e.message : 'error');
        continue;
      }
      // Give the page a moment to react (validation message, re-render), then move on as soon as it sticks.
      await sleep(isPick ? 60 : 30);
      await waitFor(() => { const x = getRow(i); return x && x.fields[type] && sameValue(type, readField(x.fields[type]), target) && !fieldError(x.fields[type]); }, isPick ? 350 : 200, 25);
      const rr = getRow(i);
      if (globalThis.__PF_DEBUG && !(rr && rr.fields[type] && sameValue(type, readField(rr.fields[type]), target))) console.log('PF field', i, type, m, 'not stuck, value=', rr && rr.fields[type] ? readField(rr.fields[type]).length : 'none');
      if (rr && rr.fields[type] && sameValue(type, readField(rr.fields[type]), target)) {
        const err = fieldError(rr.fields[type]);
        if (globalThis.__PF_DEBUG) console.log('PF field', i, type, m, err ? 'error:' + err : 'ok');
        if (!err) { remember(isPick ? 'pick' : 'text', m); return { ok: true, method: m }; }
        lastReason = 'page-error:' + err;
        if (m !== methods[methods.length - 1]) {
          // Clear what the page did not accept before trying the next method.
          if (!isPick) { try { await typeWith(rr.fields[type].el, '', m === 'real' ? 'editing' : m); } catch (e) { /* ignore */ } }
        }
      }
    }
    return { ok: false, reason: lastReason };
  }

  async function choose(f, matcher, hint) {
    if (f.kind === 'select') return chooseNativeSelect(f.el, matcher);
    if (f.kind === 'textDropdown') return chooseTextDropdown(f, matcher, hint);
    if (f.kind === 'text') return { ok: false, reason: 'not-a-dropdown' };
    return chooseCustom(f, matcher);
  }

  /* ------------------------------------------------------------------ */
  /* Rows                                                               */
  /* ------------------------------------------------------------------ */
  PF.memory = PF.memory || { filled: {}, userTouched: {}, flagged: {} };

  function pilgrimRows(scan) {
    // Rows with fewer than two core fields are not pilgrim rows (e.g. a contact name elsewhere).
    return scan.rows.filter((r) => PF.CORE_TYPES.filter((t) => r.fields[t]).length >= 2);
  }
  PF.pilgrimRows = pilgrimRows;

  function getRow(i) {
    const s = PF.scan({ light: true });
    return pilgrimRows(s)[i] || null;
  }

  function targetsFor(p) {
    return {
      name: PF.collapse(p.name),
      age: PF.normalizeAge(p.age),
      gender: PF.normalizeGender(p.gender),
      idType: (PF.normalizeIdType(p.idType) || 'Aadhaar').toLowerCase(),
      idNumber: canonId(PF.idNumberOf(p)),
    };
  }

  function isEmptyValue(type, v) {
    if (type === 'gender') return canonGender(v) === '';
    if (type === 'idType') return canonIdType(v) === '';
    return PF.collapse(v) === '';
  }

  function readRow(row) {
    const out = {};
    PF.FIELD_TYPES.forEach((t) => { out[t] = row && row.fields[t] ? readField(row.fields[t]) : null; });
    return out;
  }

  function conflictsIn(row, targets, i) {
    const out = [];
    const cur = readRow(row);
    PF.FIELD_TYPES.forEach((t) => {
      const v = cur[t];
      if (v === null || isEmptyValue(t, v)) return;
      if (sameValue(t, v, targets[t])) return;
      const ours = PF.memory.filled[i] && PF.memory.filled[i][t];
      out.push({ type: t, manual: ours !== undefined, otherProof: t === 'idType' ? canonIdType(v) : null });
    });
    return out;
  }

  function rowMessage(i, text) { return `Row ${i + 1} — ${text}`; }
  function fieldList(types) { return types.map((t) => L()[t]).join(', '); }

  async function fillRow(i, pilgrim, opts) {
    const res = { index: i, status: 'filled', messages: [] };
    const v = PF.validatePilgrim(pilgrim);
    if (!v.ok) {
      res.status = 'skipped';
      res.messages.push(rowMessage(i, `saved pilgrim ${i + 1} cannot be used: ${v.errors.join('; ')}. Row left untouched.`));
      return res;
    }
    const targets = targetsFor(pilgrim);
    let row = getRow(i);
    if (!row) { res.status = 'failed'; res.messages.push(rowMessage(i, 'row disappeared before it could be filled.')); return res; }
    if (opts.skipTouched && PF.memory.userTouched[i]) { res.status = 'preserved'; return res; }

    const conflicts = conflictsIn(row, targets, i);
    if (conflicts.length) {
      res.status = 'skipped';
      const pass = conflicts.find((c) => c.otherProof);
      const manual = conflicts.every((c) => c.manual);
      if (pass && !pass.manual) res.messages.push(rowMessage(i, `Photo ID Proof already shows ${ID_LABEL[pass.otherProof] || 'another ID type'}, but this pilgrim's saved proof is ${ID_LABEL[targets.idType]}. Row left untouched for review.`));
      else if (manual) res.messages.push(rowMessage(i, `${fieldList(conflicts.map((c) => c.type))} edited manually. Your edit was kept; row left untouched.`));
      else res.messages.push(rowMessage(i, `${fieldList(conflicts.map((c) => c.type))} already contains different details. Row left untouched for review.`));
      res.conflict = true;
      return res;
    }
    const missing = PF.CORE_TYPES.filter((t) => !row.fields[t]);
    if (missing.length || row.ambiguous.length) {
      res.status = 'failed';
      if (missing.length) res.messages.push(rowMessage(i, `${fieldList(missing)} field not recognised. Row left untouched.`));
      if (row.ambiguous.length) res.messages.push(rowMessage(i, `more than one ${fieldList(row.ambiguous)} field found in this row. Row left untouched.`));
      return res;
    }

    const mem = (PF.memory.filled[i] = PF.memory.filled[i] || {});

    // 1. Photo ID Proof first (this pilgrim's saved proof), so a row whose proof is not offered stays untouched.
    const want = targets.idType;
    const wantLabel = ID_LABEL[want];
    const curType = readField(row.fields.idType);
    if (canonIdType(curType) && canonIdType(curType) !== want) {
      res.status = 'skipped'; res.conflict = true;
      res.messages.push(rowMessage(i, `Photo ID Proof already set to ${ID_LABEL[canonIdType(curType)] || 'another ID type'}. Row left for review.`));
      return res;
    }
    const idMatcher = (txt) => ID_OPTION_RE[want].test(PF.collapse(txt));
    const failMsg = (type, r) => {
      if (r.reason === 'missing') return rowMessage(i, `${L()[type]} field disappeared.`);
      if (r.reason === 'disabled') return rowMessage(i, `${L()[type]} field is disabled.`);
      if (String(r.reason).startsWith('real-failed')) return rowMessage(i, `${L()[type]} did not keep the value, and real keyboard input could not run (${String(r.reason).slice(12)}).`);
      if (r.reason === 'no-options') return rowMessage(i, `${L()[type]} choices could not be read (list did not open or its items were not found).`);
      if (String(r.reason).startsWith('page-error:')) return rowMessage(i, `${L()[type]}: the page shows "${String(r.reason).slice(11)}".`);
      return rowMessage(i, `${L()[type]} did not keep the filled value.`);
    };
    // Name/Age and Gender steps (shared by both orders).
    const fillPersonal = async () => {
      for (const t of ['name', 'age']) {
        const r = await fieldStep(i, t, targets[t]);
        if (!r.ok) { res.status = 'failed'; res.messages.push(failMsg(t, r)); return false; }
        mem[t] = targets[t];
      }
      const r = await fieldStep(i, 'gender', targets.gender, (txt) => canonGender(txt) === targets.gender, targets.gender);
      if (!r.ok) {
        res.status = 'failed';
        res.messages.push(r.reason === 'not-available' ? rowMessage(i, `Gender option "${targets.gender}" is not offered.`) : failMsg('gender', r));
        return false;
      }
      mem.gender = targets.gender;
      return true;
    };

    // Some pages (e.g. Seva Electronic DIP) keep Photo ID Proof locked until Age is entered.
    // Then fill Name, Age and Gender first and wait for it to unlock; otherwise choose the
    // proof first, so a row whose proof is not offered stays untouched.
    const idField = row.fields.idType;
    const proofLocked = idField && !PF.isPickEnabled(idField.el) && canonIdType(curType) !== want;
    if (proofLocked) {
      if (!(await fillPersonal())) return res;
      const unlocked = await waitFor(() => { const rr = getRow(i); return rr && rr.fields.idType && PF.isPickEnabled(rr.fields.idType.el); }, 5000, 40);
      if (!unlocked) {
        res.status = 'failed';
        res.messages.push(rowMessage(i, 'Photo ID Proof stayed locked after Name, Age and Gender were filled.'));
        return res;
      }
    }

    if (canonIdType(curType) !== want) {
      const r = await fieldStep(i, 'idType', want, idMatcher, wantLabel);
      if (!r.ok) {
        res.status = r.reason === 'not-available' ? 'skipped' : 'failed';
        res.messages.push(r.reason === 'not-available'
          ? rowMessage(i, proofLocked ? `${wantLabel} is not offered in Photo ID Proof. No other ID type was substituted (Name, Age and Gender were filled first because this page unlocks Photo ID Proof only after Age).` : `${wantLabel} is not offered in Photo ID Proof. No other ID type was substituted; row left untouched.`)
          : r.reason === 'disabled' ? rowMessage(i, 'Photo ID Proof is locked on the page.') : failMsg('idType', r));
        return res;
      }
    }
    // Verify the selection persists.
    const stays = await waitFor(() => { const rr = getRow(i); return rr && rr.fields.idType && canonIdType(readField(rr.fields.idType)) === want ? rr : null; }, 900, 25);
    await sleep(120);
    const stays2 = getRow(i);
    if (!stays || !stays2 || !stays2.fields.idType || canonIdType(readField(stays2.fields.idType)) !== want) {
      res.status = 'failed';
      res.messages.push(rowMessage(i, 'Photo ID Proof did not stay selected.'));
      return res;
    }
    mem.idType = want;

    // Wait for this row's Photo ID Number to exist and be enabled, then enter this pilgrim's number.
    const numRow = await waitFor(() => {
      const rr = getRow(i);
      const nf = rr && rr.fields.idNumber;
      return nf && PF.isEnabled(nf.el) ? rr : null;
    }, 6000, 30);
    if (!numRow) {
      res.status = 'failed';
      res.messages.push(rowMessage(i, `Photo ID Number field did not become available after choosing ${wantLabel}.`));
      return res;
    }
    const curNum = readField(numRow.fields.idNumber);
    if (!isEmptyValue('idNumber', curNum) && !sameValue('idNumber', curNum, targets.idNumber)) {
      res.status = 'skipped'; res.conflict = true;
      res.messages.push(rowMessage(i, 'Photo ID Number already contains a different number. Row left for review.'));
      return res;
    }
    const rn = await fieldStep(i, 'idNumber', targets.idNumber);
    if (!rn.ok) { res.status = 'failed'; res.messages.push(failMsg('idNumber', rn)); return res; }
    mem.idNumber = targets.idNumber;

    if (!proofLocked && !(await fillPersonal())) return res;

    // 6. Settle: pages can drop values a moment later (e.g. when a dropdown re-renders the row).
    await repairRow(i, pilgrim);
    return res;
  }

  /** Re-enters values the page dropped after they were filled, using real keyboard & mouse. */
  async function repairRow(i, pilgrim) {
    await sleep(200);
    let v = verifyRow(i, pilgrim);
    if (v.ok) return true;
    const targets = targetsFor(pilgrim);
    const methods = canEscalate() ? ['real'] : null;
    const order = ['idType', 'idNumber', 'name', 'age', 'gender'];
    for (const t of order) {
      if (!v.bad.includes(t)) continue;
      const row = getRow(i);
      const f = row && row.fields[t];
      if (!f) continue;
      const cur = readField(f);
      if (!isEmptyValue(t, cur) && !sameValue(t, cur, targets[t])) continue; // someone else's value: leave it
      if (sameValue(t, cur, targets[t]) && v.errors[t] && t !== 'idType' && t !== 'gender') {
        // Text is visible but the page says it is missing/invalid: retype it for real.
        try { await typeWith(f.el, '', 'editing'); } catch (e) { /* ignore */ }
      }
      if (t === 'idType') await fieldStep(i, t, targets.idType, (txt) => ID_OPTION_RE[targets.idType].test(PF.collapse(txt)), ID_LABEL[targets.idType], methods || pickMethods());
      else if (t === 'gender') await fieldStep(i, t, targets.gender, (txt) => canonGender(txt) === targets.gender, targets.gender, methods || pickMethods());
      else {
        if (t === 'idNumber') await waitFor(() => { const rr = getRow(i); return rr && rr.fields.idNumber && PF.isEnabled(rr.fields.idNumber.el); }, 4000, 30);
        await fieldStep(i, t, targets[t], null, null, methods || textMethods());
      }
      await sleep(60);
      v = verifyRow(i, pilgrim);
      if (v.ok) return true;
    }
    await sleep(100);
    return verifyRow(i, pilgrim).ok;
  }

  /* ------------------------------------------------------------------ */
  /* General Details: filled once per booking, below the pilgrim rows    */
  /* ------------------------------------------------------------------ */
  const GL = () => PF.GENERAL_LABELS;
  function getGeneral(k) {
    const g = PF.scan({ light: true }).general || {};
    return g[k] && g[k] !== 'ambiguous' ? g[k] : null;
  }
  const placeMatcher = (target) => (txt) => {
    const a = canonPlace(txt), b = canonPlace(target);
    return !!b && (a === b || (b.length >= 4 && a.startsWith(b)));
  };
  /** Country / State / City may be a plain box or a list: open it; pick if a list shows,
   *  otherwise type the value and pick from any list that appears while typing. */
  async function chooseOrType(f, target, method) {
    const el = f.el;
    const matcher = placeMatcher(target);
    const before = new Set(choiceElements(el));
    const findPick = () => freshChoices(el, before).find((e) => matcher(PF.collapse(e.textContent))) || null;
    if (method === 'real') await PF.real.click(el);
    else { el.scrollIntoView({ block: 'nearest' }); mouseSeq(el, ['pointerdown', 'mousedown']); el.focus(); mouseSeq(el, ['pointerup', 'mouseup', 'click']); }
    let pick = await waitFor(findPick, 350, 30);
    const sawList = looksLikeList(freshChoices(el, before), el);
    if (!pick && sawList) { closeMenus(el); try { el.blur(); } catch (e) { /* ignore */ } return { ok: false, reason: 'not-available' }; }
    if (!pick) {
      if (method === 'real') await PF.real.type(el, target);
      else {
        el.focus();
        try { el.select(); } catch (e) { /* ignore */ }
        let ok = false;
        try { ok = document.execCommand('insertText', false, target); } catch (e) { ok = false; }
        if (!ok) { setNative(el, target); fire(el, 'input', { data: target }); }
      }
      pick = await waitFor(findPick, 400, 30);
    }
    if (pick) {
      if (method === 'real') await PF.real.click(pick);
      else mouseSeq(pick, ['pointerover', 'mouseover', 'pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
      await sleep(40);
    }
    try { el.blur(); } catch (e) { /* ignore */ }
    return { ok: true };
  }

  /** One General Details field, escalating input methods like the pilgrim fields. */
  async function generalStep(k, target, methods) {
    const type = 'g:' + k;
    let lastReason = 'did-not-stick';
    const first = getGeneral(k);
    if (!first) return { ok: false, reason: 'missing' };
    const place = k === 'country' || k === 'state' || k === 'city';
    const isPick = first.kind !== 'text' || place;
    methods = methods || (isPick ? pickMethods() : textMethods());
    for (const m of methods) {
      const f = getGeneral(k);
      if (!f) return { ok: false, reason: 'missing' };
      if (sameValue(type, readField(f), target) && !fieldError(f)) return { ok: true };
      if (!(isPick ? PF.isPickEnabled(f.el) : PF.isEnabled(f.el))) {
        // Dependent lists (e.g. State after Country) may unlock a moment later.
        const ready = await waitFor(() => { const x = getGeneral(k); return x && (isPick ? PF.isPickEnabled(x.el) : PF.isEnabled(x.el)); }, 2500, 50);
        if (!ready) return { ok: false, reason: 'disabled' };
      }
      try {
        if (place && (f.kind === 'text' || f.kind === 'textDropdown')) {
          const r = await chooseOrType(f, target, m === 'real' ? 'real' : 'events');
          if (!r.ok) { if (r.reason === 'not-available') return r; lastReason = r.reason; continue; }
        } else if (isPick) {
          const r = await chooseWith(f, placeMatcher(target), target, m);
          if (!r.ok) { if (r.reason === 'not-available') return r; lastReason = r.reason; continue; }
        } else {
          await typeWith(f.el, target, m);
        }
      } catch (e) { lastReason = 'real-failed:' + (e && e.message ? e.message : 'error'); continue; }
      await sleep(isPick ? 60 : 30);
      await waitFor(() => { const x = getGeneral(k); return x && sameValue(type, readField(x), target) && !fieldError(x); }, isPick ? 350 : 200, 25);
      const x = getGeneral(k);
      if (x && sameValue(type, readField(x), target)) {
        const err = fieldError(x);
        if (!err) { remember(isPick ? 'pick' : 'text', m); return { ok: true, method: m }; }
        lastReason = 'page-error:' + err;
      }
    }
    return { ok: false, reason: lastReason };
  }

  async function fillGeneral(general) {
    const out = { filled: 0, attempted: 0, failed: [], notes: [], keys: [] };
    if (!general) return out;
    const s = PF.scan({ light: true });
    for (const k of PF.GENERAL_FIELDS) {           // order matters: Country before State and City
      const target = general[k];
      if (!target) continue;
      const fRaw = (s.general || {})[k];
      if (fRaw === 'ambiguous') { out.notes.push(`General details — more than one ${GL()[k]} field found; left for you.`); continue; }
      const f = getGeneral(k);
      if (!f) continue;                             // this page doesn't ask for it
      const cur = readField(f);
      if (cur && !sameValue('g:' + k, cur, target)) { out.notes.push(`General details — ${GL()[k]} already has a different value; left as is.`); continue; }
      out.attempted++;
      out.keys.push(k);
      const r = await generalStep(k, target);
      if (r.ok) out.filled++;
      else {
        out.failed.push(k);
        const reason = String(r.reason);
        out.notes.push(reason === 'not-available' ? `General details — "${GL()[k]}" choice not offered; left for you.`
          : reason.startsWith('page-error:') ? `General details — ${GL()[k]}: the page shows "${reason.slice(11)}".`
          : reason === 'disabled' ? `General details — ${GL()[k]} is not editable yet.`
          : `General details — ${GL()[k]} did not keep the filled value.`);
      }
    }
    return out;
  }

  function verifyGeneral(general, keys) {
    const bad = [];
    if (!general) return bad;
    (keys || PF.GENERAL_FIELDS).forEach((k) => {
      if (!general[k]) return;
      const f = getGeneral(k);
      if (!f) return;
      if (!sameValue('g:' + k, readField(f), general[k]) || fieldError(f)) bad.push(k);
    });
    return bad;
  }

  function verifyRow(i, pilgrim) {
    const row = getRow(i);
    const targets = targetsFor(pilgrim);
    const bad = [];
    const errors = {};
    if (!row) return { ok: false, bad: PF.FIELD_TYPES.slice(), errors };
    PF.FIELD_TYPES.forEach((t) => {
      const f = row.fields[t];
      if (!f || !sameValue(t, readField(f), targets[t])) bad.push(t);
      else { const e = fieldError(f); if (e) { bad.push(t); errors[t] = e; } }
    });
    return { ok: bad.length === 0, bad, errors };
  }
  PF.verifyRow = verifyRow;

  /* ------------------------------------------------------------------ */
  /* Auto Continue guards                                               */
  /* ------------------------------------------------------------------ */
  function hasCaptcha() {
    const sel = 'img[src*=captcha i],img[alt*=captcha i],[id*=captcha i],[class*=captcha i],[name*=captcha i],iframe[src*=recaptcha],iframe[src*=hcaptcha],iframe[src*=turnstile],.g-recaptcha,.h-captcha';
    return Array.from(document.querySelectorAll(sel)).some((e) => !e.closest('[data-pf-ui]') && PF.isRendered(e));
  }
  function uncheckedDeclarations() {
    const boxes = Array.from(document.querySelectorAll('input[type=checkbox],[role=checkbox]')).filter((b) => !b.closest('[data-pf-ui]'));
    return boxes.filter((b) => {
      const visible = PF.isRendered(b) || (b.parentElement && PF.isRendered(b.parentElement));
      if (!visible) return false;
      const checked = b.tagName === 'INPUT' ? b.checked : b.getAttribute('aria-checked') === 'true';
      if (checked) return false;
      const lab = (b.labels && b.labels[0] && b.labels[0].textContent) || (b.closest('label') && b.closest('label').textContent) || (b.parentElement && b.parentElement.textContent) || '';
      return /declar|agree|accept|terms|undertak|acknowledg|confirm|consent|i have read|certify/i.test(lab);
    });
  }
  function otherRequiredEmpty(rows) {
    const inRows = (el) => rows.some((r) => r.container.contains(el));
    return Array.from(document.querySelectorAll('input[required],select[required],textarea[required],[aria-required=true]')).filter((el) => {
      if (el.closest('[data-pf-ui]') || inRows(el) || !PF.isVisibleControl(el)) return false;
      if (el.type === 'checkbox' || el.type === 'radio') return false;
      return !PF.collapse(el.value || el.textContent || '');
    });
  }
  function findContinueButton() {
    const cands = Array.from(document.querySelectorAll('button,[role=button],input[type=submit],input[type=button],a.btn,a[class*=button i]'))
      .filter((b) => !b.closest('[data-pf-ui]') && PF.isRendered(b));
    const label = (b) => PF.collapse(b.tagName === 'INPUT' ? b.value : (b.textContent || b.getAttribute('aria-label') || '')).replace(/[^\w\s&]/g, ' ').replace(/\s+/g, ' ').trim();
    const forward = cands.filter((b) => /^(continue|next|proceed|save\s*(&|and)\s*continue)$/i.test(label(b)));
    const final = cands.filter((b) => /\b(pay|payment|submit|confirm|book\s*now|make\s*payment|place\s*order)\b/i.test(label(b)));
    return { forward, final };
  }

  async function tryContinue(rows, profile) {
    const reasons = [];
    if (PF.hasOtp()) reasons.push('an OTP is requested');
    if (hasCaptcha()) reasons.push('a CAPTCHA is shown');
    if (PF.hasPayment()) reasons.push('payment details are shown');
    if (uncheckedDeclarations().length) reasons.push('a declaration needs your confirmation');
    const req = otherRequiredEmpty(rows);
    if (req.length) reasons.push(`${req.length} other required field(s) on the page are empty`);
    const { forward, final } = findContinueButton();
    if (!forward.length) reasons.push(final.length ? 'the next step is a final submission or payment' : 'no Continue button was found');
    else if (forward.length > 1) reasons.push('more than one Continue button was found');
    else if (forward[0].disabled || forward[0].getAttribute('aria-disabled') === 'true') reasons.push('Continue is disabled on the page');
    if (reasons.length) return { clicked: false, reasons };
    // Final re-verification right before clicking.
    for (let i = 0; i < rows.length; i++) {
      const v = verifyRow(i, profile.pilgrims[i]);
      if (!v.ok) return { clicked: false, reasons: [rowMessage(i, `${fieldList(v.bad)} changed before Continue`)] };
    }
    const btn = forward[0];
    btn.scrollIntoView({ block: 'center' });
    mouseSeq(btn, ['pointerdown', 'mousedown', 'pointerup', 'mouseup']);
    btn.click();
    return { clicked: true, reasons: [] };
  }

  /* ------------------------------------------------------------------ */
  /* Main entry                                                         */
  /* ------------------------------------------------------------------ */
  PF.fillForm = async function fillForm(opts) {
    setInputMethod(opts.inputMethod);
    const t0 = performance.now();
    await PF.loadLearned();
    PF.perf = { scans: 0, scanMs: 0 };
    let result;
    try { result = await fillFormInner(opts); } finally { await PF.real.end(); }
    result.ms = Math.round(performance.now() - t0);
    if (result.messages.length && /^Filled/.test(result.messages[0])) result.messages[0] = result.messages[0].replace(/\.$/, ` in ${(result.ms / 1000).toFixed(1)} s.`);
    result.perf = { scans: PF.perf.scans, scanMs: Math.round(PF.perf.scanMs) };
    return result;
  };
  async function fillFormInner(opts) {
    const mode = opts.mode === 'autoContinue' ? 'autoContinue' : 'fillOnly';
    const profile = opts.profile;
    const result = { at: Date.now(), trigger: opts.trigger, mode, messages: [], rows: [], status: 'paused', ticketCount: null, rowCount: 0, profileSize: profile ? profile.pilgrims.length : 0, continued: false };

    let s = PF.scan();
    if (s.excluded) {
      result.status = 'ignored';
      result.messages.push(`Not filling: this looks like a ${s.guards.excludedReasons.join(', ')}.`);
      return result;
    }
    if (!profile) { result.messages.push('No profile selected. Open Manage profiles to create one.'); return result; }

    // Wait for the form (direct loads, delayed rendering, in-page step changes).
    if (!pilgrimRows(s).length) {
      s = (await waitFor(() => { const x = PF.scan(); return pilgrimRows(x).length ? x : null; }, opts.waitForm || 8000, 250)) || PF.scan();
    }
    if (!pilgrimRows(s).length) {
      const c = s.counts || {};
      result.messages.push('Pilgrim Details form not found on this page.');
      if (s.fields.length) result.messages.push(`Recognised fields: Name ${c.name || 0}, Age ${c.age || 0}, Gender ${c.gender || 0}, Photo ID Proof ${c.idType || 0}, Photo ID Number ${c.idNumber || 0}.`);
      return result;
    }

    // Wait for all rows that the ticket count promises; otherwise for a stable row count.
    const settle = async () => {
      let last = -1, stableSince = Date.now();
      return waitFor(() => {
        const x = PF.scan();
        const rows = pilgrimRows(x);
        const complete = rows.filter((r) => r.complete).length;
        if (complete !== last) { last = complete; stableSince = Date.now(); return null; }
        // Rows decide how many pilgrims to fill (one ticket can cover two people, e.g. Kalyanam).
        // The ticket count is only a minimum: wait until at least that many rows are complete.
        const enough = !x.ticketCount || complete >= x.ticketCount;
        const stable = Date.now() - stableSince >= (x.ticketCount && complete === x.ticketCount ? 200 : 350);
        if (enough && complete === rows.length && stable) return x;
        return null;
      }, opts.waitRows || 10000, 60);
    };
    s = (await settle()) || PF.scan();
    const rows = pilgrimRows(s);
    result.ticketCount = s.ticketCount;
    result.rowCount = rows.filter((r) => r.complete).length;
    const incomplete = rows.filter((r) => !r.complete);

    if (incomplete.length) {
      incomplete.forEach((r) => {
        const missing = PF.CORE_TYPES.filter((t) => !r.fields[t]);
        result.messages.push(rowMessage(rows.indexOf(r), `${fieldList(missing.concat(r.ambiguous))} not recognised.`));
      });
      result.messages.push('Paused: not every pilgrim row could be read, so no rows were filled.');
      return result;
    }
    const n = rows.length;
    // The page's pilgrim rows decide how many pilgrims are filled. More rows than tickets is fine:
    // one ticket can cover two people (e.g. Kalyanam, couple sevas). Pause when rows are missing
    // (fewer rows than tickets) or the profile has fewer pilgrims than rows. A profile with MORE
    // pilgrims than rows uses the first ones in saved order.
    if (s.ticketCount && n < s.ticketCount) {
      result.status = 'mismatch';
      result.messages.push(`Paused: the page shows ${s.ticketCount} ticket(s) but only ${n} pilgrim row(s) appeared. Wait for the form to finish loading, then press Fill.`);
      return result;
    }
    if (profile.pilgrims.length < n) {
      result.status = 'mismatch';
      result.messages.push(`Paused: the page has ${n} pilgrim row(s)${s.ticketCount && s.ticketCount !== n ? ` for ${s.ticketCount} ticket(s)` : ''}, but profile "${profile.name}" has ${profile.pilgrims.length} pilgrim(s). Select a profile with at least ${n} pilgrim(s), then press Fill.`);
      return result;
    }
    const usedPilgrims = profile.pilgrims.slice(0, n);
    result.usedFirst = profile.pilgrims.length > n ? n : 0;

    // The same ID number for two pilgrims in the group is never filled.
    const dup = {};
    const idKey = (p) => { const n = PF.idNumberOf(p); return n ? PF.normalizeIdType(p.idType) + ':' + n : ''; };
    usedPilgrims.forEach((p, i) => { const d = idKey(p); if (d) (dup[d] = dup[d] || []).push(i); });

    for (let i = 0; i < n; i++) {
      const p = profile.pilgrims[i];
      const d = idKey(p);
      if (d && dup[d].length > 1) {
        result.rows.push({ index: i, status: 'skipped', messages: [rowMessage(i, `saved pilgrim ${i + 1} has the same ID number as another pilgrim in this profile. Row left untouched.`)] });
        continue;
      }
      if (opts.onProgress) opts.onProgress(i, n);
      let r;
      try { r = await fillRow(i, p, { skipTouched: opts.trigger === 'auto' }); } catch (e) {
        r = { index: i, status: 'failed', messages: [rowMessage(i, 'unexpected error while filling: ' + (e && e.message ? e.message.replace(/\d{4,}/g, '#') : 'unknown'))] };
      }
      result.rows.push(r);
    }

    // General Details: once for the whole booking, below the pilgrim rows.
    const general = PF.cleanGeneral(profile.general);
    const genTried = PF.GENERAL_FIELDS.filter((k) => general[k]);
    let gen = { filled: 0, attempted: 0, failed: [], notes: [], keys: [] };
    if (genTried.length) gen = await fillGeneral(general);

    // Final verification of every row; rows filled earlier get one more repair pass,
    // since filling later rows can make the page re-render earlier ones.
    await sleep(120);
    for (const r of result.rows) {
      if (r.status === 'filled' && !verifyRow(r.index, profile.pilgrims[r.index]).ok) await repairRow(r.index, profile.pilgrims[r.index]);
    }
    let allOk = true;
    result.rows.forEach((r) => {
      if (r.status !== 'filled') { allOk = false; return; }
      const v = verifyRow(r.index, profile.pilgrims[r.index]);
      r.verified = v.ok;
      if (!v.ok) {
        allOk = false;
        r.status = 'failed';
        v.bad.forEach((t) => r.messages.push(rowMessage(r.index, v.errors && v.errors[t] ? `${L()[t]}: the page shows "${v.errors[t]}".` : t === 'idType' ? 'Photo ID Proof did not stay selected.' : `${L()[t]} did not keep the filled value.`)));
      }
    });
    result.rows.forEach((r) => { if (r.status === 'preserved') allOk = false; });
    if (gen.attempted) {
      let gbad = verifyGeneral(general, gen.keys).filter((k) => !gen.failed.includes(k));
      for (const k of gbad) {
        const f = getGeneral(k);
        if (f && (!readField(f) || sameValue('g:' + k, readField(f), general[k]))) await generalStep(k, general[k], canEscalate() ? ['real'] : null);
      }
      gbad = verifyGeneral(general, gen.keys);
      gbad.forEach((k) => { if (!gen.failed.includes(k)) { gen.failed.push(k); gen.notes.push(`General details — ${GL()[k]} did not keep the filled value.`); } });
      gen.filled = gen.attempted - gen.failed.length;
      if (gen.failed.length) allOk = false;
    }
    result.general = { attempted: gen.attempted, filled: gen.filled, failed: gen.failed.length };
    result.rows.forEach((r) => result.messages.push(...r.messages));
    const filled = result.rows.filter((r) => r.status === 'filled').length;
    result.filled = filled;
    result.status = allOk ? 'filled' : filled ? 'partial' : 'paused';
    result.messages.unshift(allOk ? `Filled and verified ${filled} of ${n} row(s).` : filled === n && gen.failed.length ? `Filled ${filled} of ${n} row(s); review the general details listed below.` : `Filled ${filled} of ${n} row(s); review the rows listed below.`);
    if (result.usedFirst) result.messages.splice(1, 0, `The page has ${n} pilgrim row(s); used the first ${n} of ${profile.pilgrims.length} saved pilgrims.`);
    if (s.ticketCount && n > s.ticketCount) result.messages.splice(1, 0, `${s.ticketCount} ticket(s) cover ${n} pilgrims on this page; filled all ${n} rows.`);
    if (gen.attempted && !gen.failed.length) result.messages.splice(1, 0, `General details: filled ${gen.filled} field(s).`);
    result.messages.push(...gen.notes);

    if (allOk && mode === 'autoContinue') {
      const c = await tryContinue(pilgrimRows(PF.scan()), profile);
      result.continued = c.clicked;
      if (c.clicked) result.messages.push('All rows verified. Clicked Continue.');
      else result.messages.push('Auto Continue paused: ' + c.reasons.join('; ') + '.');
    } else if (allOk) {
      result.messages.push('Review the details, then click Continue yourself.');
    } else if (mode === 'autoContinue') {
      result.messages.push('Auto Continue paused because not every row was verified.');
    }
    return result;
  }

  PF._internals = { canonGender, canonIdType, sameValue, readRow, AADHAAR_OPTION_RE, findContinueButton, hasCaptcha };
})();
