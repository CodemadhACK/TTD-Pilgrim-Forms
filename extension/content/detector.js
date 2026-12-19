/* TTD Pilgrim Forms — detector.
 * Finds pilgrim rows from visible fields only. No dependence on service
 * names, URL paths, query parameters or flow identifiers.
 */
(function () {
  'use strict';
  const PF = (globalThis.PF = globalThis.PF || {});

  const FIELD_TYPES = ['name', 'age', 'gender', 'idType', 'idNumber'];
  const CORE_TYPES = ['name', 'age', 'gender', 'idType'];
  const FIELD_LABELS = { name: 'Name', age: 'Age', gender: 'Gender', idType: 'Photo ID Proof', idNumber: 'Photo ID Number' };

  const collapse = (s) => String(s || '').replace(/[\s ​]+/g, ' ').trim();

  /* ------------------------------------------------------------------ */
  /* Visibility                                                         */
  /* ------------------------------------------------------------------ */
  function isRendered(el) {
    if (!el || !el.isConnected) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const st = getComputedStyle(el);
    if (st.visibility === 'hidden' || st.visibility === 'collapse') return false;
    // display:none anywhere above gives a zero rect, handled above.
    return true;
  }
  function isVisibleControl(el) {
    if (!isRendered(el)) return false;
    const st = getComputedStyle(el);
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      // Helper inputs that libraries hide (opacity 0 / aria-hidden) are not the user-facing control.
      if (el.getAttribute('aria-hidden') === 'true') return false;
      if (parseFloat(st.opacity) === 0 && !el.matches('[role=combobox]')) return false;
      if (el.tabIndex < 0 && parseFloat(st.opacity) < 0.05) return false;
    }
    if (tag === 'SELECT' && el.getAttribute('aria-hidden') === 'true') return false;
    return true;
  }
  PF.isRendered = isRendered;

  /* ------------------------------------------------------------------ */
  /* Text helpers                                                       */
  /* ------------------------------------------------------------------ */
  function textOf(root, excludeEls) {
    // Joins text nodes with spaces so "Name" + "Name" (floating label + legend)
    // becomes "Name Name" instead of "NameName".
    if (!root) return '';
    const parts = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        if (p.closest('script,style,noscript,template,option,select,datalist')) return NodeFilter.FILTER_REJECT;
        if (excludeEls && excludeEls.some((x) => x && x.contains(n))) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      },
    });
    let n;
    while ((n = walker.nextNode())) {
      const t = collapse(n.nodeValue);
      if (t) parts.push(t);
    }
    return collapse(parts.join(' '));
  }
  PF.textOf = textOf;

  function visibleText(root) {
    try { return collapse(root.innerText || ''); } catch (e) { return textOf(root); }
  }

  /* ------------------------------------------------------------------ */
  /* Classification                                                     */
  /* ------------------------------------------------------------------ */
  const RE = {
    idNumber: /\b(photo\s*id|id\s*proof|proof|id|aadha?a?r|passport|document|card|identity|uid)\s*(card\s*)?(number|no\b|no\.|num\b|#)/i,
    idType: /photo\s*id|id\s*proof|proof\s*(type|of\s*identity)?|\bid\s*type|identity\s*(proof|type|document)|document\s*type|\bid\s*card\b/i,
    gender: /\bgender\b|\bsex\b/i,
    age: /\bage\b|\bage\s*\(|^age/i,
    name: /\bname\b/i,
    notName: /father|husband|spouse|guardian|user\s*name|login|account|bank|holder|nominee|city|state|district|village|street|town|place|company|email|mail/i,
  };

  function classifyText(t) {
    t = collapse(t).replace(/\*/g, ' ');
    if (!t) return null;
    if (t.length > 80) return null;
    if (RE.idNumber.test(t)) return 'idNumber';
    if (RE.idType.test(t)) return 'idType';
    if (RE.gender.test(t)) return 'gender';
    if (RE.age.test(t)) return 'age';
    if (RE.name.test(t) && !RE.notName.test(t)) return 'name';
    return null;
  }
  PF.classifyText = classifyText;

  /* General Details (once per booking): Email, Country, State, City, Pincode. */
  const GEN_RE = {
    email: /\be-?mail\b/i,
    pincode: /pin\s*-?\s*code|\bpin\b|postal\s*code|zip\s*code|post\s*code/i,
    country: /\bcountry\b|\bnationality\b/i,
    state: /\bstate\b/i,
    city: /\bcity\b|\btown\b/i,
  };
  function classifyGeneralText(t) {
    t = collapse(t).replace(/\*/g, ' ');
    if (!t || t.length > 60) return null;
    for (const k of ['email', 'pincode', 'country', 'state', 'city']) if (GEN_RE[k].test(t)) return k;
    return null;
  }
  function hasAdornment(el) {
    let box = el.parentElement;
    for (let k = 0; k < 2 && box; k++, box = box.parentElement) {
      if (box.querySelectorAll('input,select,textarea').length > 1) break;
      if (box.querySelector('svg,[class*=adornment i],[class*=chevron i],[class*=arrow i],[class*=indicator i],[class*=caret i]')) return true;
    }
    return false;
  }

  function classifyAttr(s) {
    s = String(s || '');
    if (!s) return null;
    const t = s.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.\[\]]+/g, ' ').replace(/\d+/g, ' ').toLowerCase();
    if (/(aadha?ar|proof|photo ?id|id) ?(number|no|num)\b|\bid ?num|aadha?ar\b(?! ?type)/.test(t) && !/type/.test(t)) return 'idNumber';
    if (/proof|id ?type|photo ?id|document ?type/.test(t)) return 'idType';
    if (/\bgender\b|\bsex\b/.test(t)) return 'gender';
    if (/\bage\b/.test(t)) return 'age';
    if (/\bname\b/.test(t) && !RE.notName.test(t)) return 'name';
    return null;
  }

  function optionTexts(sel) {
    return Array.from(sel.options || []).map((o) => collapse(o.textContent));
  }
  function classifyByOptions(texts) {
    const all = texts.join(' | ').toLowerCase();
    if (/aadha?a?r/.test(all) || /passport/.test(all)) return 'idType';
    if (/\bfemale\b/.test(all) || /\bmale\b/.test(all)) return 'gender';
    return null;
  }

  /* ------------------------------------------------------------------ */
  /* Control discovery                                                  */
  /* ------------------------------------------------------------------ */
  const TEXT_INPUT_SEL = 'input:not([type]),input[type=text],input[type=number],input[type=tel],input[type=search],input[type=email],textarea';
  const CUSTOM_SEL = [
    '[role=combobox]',
    '[aria-haspopup=listbox]',
    '[aria-haspopup=true][class*=select i]',
    'mat-select', '.mat-mdc-select', '.mat-select',
    'ng-select', '.ng-select',
    '.p-dropdown', 'p-dropdown',
    '.MuiSelect-select',
    '.select__control', '.react-select__control',
    '.ant-select', '.v-select', '.dropdown-toggle[data-pf-dropdown]',
  ].join(',');

  function controlKind(el) {
    if (el.tagName === 'SELECT') return 'select';
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      if (el.getAttribute('role') === 'combobox' || el.getAttribute('aria-autocomplete') === 'list' || el.closest('.ng-select,.ant-select,.p-dropdown')) return 'comboInput';
      return 'text';
    }
    return 'custom';
  }

  function collectControls(root) {
    root = root || document;
    const raw = new Set();
    root.querySelectorAll(TEXT_INPUT_SEL + ',select').forEach((el) => raw.add(el));
    root.querySelectorAll(CUSTOM_SEL).forEach((el) => raw.add(el));
    let list = Array.from(raw).filter((el) => {
      if (el.closest('[data-pf-ui]')) return false;
      if (el.tagName === 'INPUT' && /^(hidden|checkbox|radio|submit|button|file|password|image|reset|range|color|date)$/i.test(el.type)) return false;
      return isVisibleControl(el);
    });
    // Drop controls nested inside another custom control (keep the outer trigger),
    // except comboInputs inside a plain wrapper.
    list = list.filter((el) => !list.some((o) => o !== el && o.contains(el) && controlKind(o) === 'custom'));
    // Listbox options rendered in a portal are not controls.
    list = list.filter((el) => !el.closest('[role=listbox],[role=menu]') || el.getAttribute('role') === 'combobox');
    return list.map((el) => ({ el, kind: controlKind(el) }));
  }

  function controlWrapper(c, allEls) {
    // The element that visually holds a combo input (react-select control etc.)
    if (c.kind !== 'comboInput') return c.el;
    const w = c.el.closest('[class*=control i],[class*=selector i],.ng-select,.ant-select,.p-dropdown,.MuiAutocomplete-root,.MuiInputBase-root');
    if (w && (!allEls || allEls.filter((o) => w.contains(o)).length === 1)) return w;
    return c.el.parentElement || c.el;
  }
  PF.controlWrapper = controlWrapper;

  /* Label sources in priority order. Each returns text or ''. */
  function labelSources(c, allEls) {
    const el = c.el;
    const wrap = controlWrapper(c, allEls);
    const out = [];
    const aria = el.getAttribute('aria-label');
    if (aria) out.push(['aria-label', aria]);
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      const t = lb.split(/\s+/).map((id) => document.getElementById(id)).filter((x) => x && x !== el)
        .map((x) => textOf(x, [el])).join(' ');
      if (t) out.push(['aria-labelledby', t]);
    }
    if (el.labels && el.labels.length) out.push(['label', Array.from(el.labels).map((l) => textOf(l, [el])).join(' ')]);
    else if (el.id) {
      try {
        const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (l) out.push(['label', textOf(l, [el])]);
      } catch (e) { /* ignore */ }
    }
    const wrapLabel = el.closest('label');
    if (wrapLabel) out.push(['label', textOf(wrapLabel, [el])]);

    // Floating labels and nearby captions: climb while the ancestor holds only this control.
    let a = wrap;
    for (let depth = 0; depth < 5 && a && a.parentElement && a.parentElement !== document.body; depth++) {
      const parent = a.parentElement;
      const holds = allEls.filter((o) => parent.contains(o)).length;
      if (holds > 1) {
        // Caption in a previous sibling (e.g. two-column label/input layouts)
        let sib = a.previousElementSibling;
        for (let k = 0; k < 2 && sib; k++, sib = sib.previousElementSibling) {
          if (allEls.some((o) => sib.contains(o))) break;
          const t = textOf(sib);
          if (t && t.length <= 60) { out.push(['caption', t]); break; }
        }
        break;
      }
      a = parent;
      const t = textOf(a, [wrap, ...a.querySelectorAll('[role=listbox],[role=menu],ul[class*=menu i]')]);
      if (t && t.length <= 60) { out.push(['caption', t]); break; }
    }

    const ph = el.getAttribute('placeholder') || (wrap && wrap !== el && wrap.querySelector('[class*=placeholder i]') ? textOf(wrap.querySelector('[class*=placeholder i]')) : '');
    if (ph) out.push(['placeholder', ph]);
    if (c.kind === 'custom') {
      const own = textOf(el);
      if (own && own.length <= 40) out.push(['own-text', own]);
    }
    // Column header for table layouts
    const cell = wrap.closest('td,[role=cell],[role=gridcell]');
    if (cell) {
      const table = cell.closest('table,[role=table],[role=grid]');
      const row = cell.parentElement;
      const idx = Array.from(row.children).indexOf(cell);
      if (table && idx >= 0) {
        const headRow = table.querySelector('thead tr, [role=row]:has([role=columnheader])');
        if (headRow && headRow.children[idx]) out.push(['column-header', textOf(headRow.children[idx])]);
      }
    }
    ['name', 'id', 'formcontrolname', 'data-testid', 'ng-reflect-name'].forEach((attr) => {
      const v = el.getAttribute(attr);
      if (v) out.push(['attr:' + attr, v]);
    });
    return out;
  }

  function classifyControl(c, allEls) {
    if (c.kind === 'select') {
      const byOpt = classifyByOptions(optionTexts(c.el));
      if (byOpt) return { type: byOpt, via: 'options' };
    }
    const sources = labelSources(c, allEls);
    for (const [src, text] of sources) {
      const t = src.startsWith('attr:') ? classifyAttr(text) : classifyText(text);
      if (!t) continue;
      // Choice fields must be dropdowns; text fields must be text.
      if ((t === 'gender' || t === 'idType') && c.kind === 'text') {
        // A text box labelled Gender / Photo ID Proof is a dropdown built from a text input
        // (as on TTD's live Sri PAT page): it opens its own list of choices.
        return { type: t, via: src, kind: 'textDropdown' };
      }
      if ((t === 'name' || t === 'age' || t === 'idNumber') && (c.kind === 'custom' || c.kind === 'select')) continue;
      return { type: t, via: src };
    }
    // General Details fields
    for (const [src, text] of sources) {
      if (src === 'own-text') continue;
      const g = src.startsWith('attr:') ? classifyGeneralText(String(text).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.\[\]]+/g, ' ')) : classifyGeneralText(text);
      if (!g) continue;
      let kind = c.kind;
      if (c.kind === 'text' && (g === 'country' || g === 'state' || g === 'city') && (hasAdornment(c.el) || c.el.readOnly)) kind = 'textDropdown';
      return { type: 'g:' + g, via: src, kind };
    }
    return { type: null, via: null };
  }

  /* ------------------------------------------------------------------ */
  /* Rows                                                               */
  /* ------------------------------------------------------------------ */
  function isEnabled(el) {
    if (el.disabled || el.readOnly) return false;
    if (el.getAttribute('aria-disabled') === 'true' || el.getAttribute('aria-readonly') === 'true') return false;
    if (el.closest('fieldset[disabled]')) return false;
    const cls = String(el.className || '') + ' ' + String((el.parentElement && el.parentElement.className) || '');
    if (/\b(Mui-disabled|disabled|is-disabled|ng-select-disabled|p-disabled)\b/.test(cls) && el.tagName !== 'INPUT') return false;
    return true;
  }
  PF.isEnabled = isEnabled;
  /** Dropdowns: read-only boxes that open a list (TTD's Gender, Photo ID Proof, State) are usable;
   *  only a disabled control is locked. */
  PF.isPickEnabled = function (el) {
    if (!el || el.disabled) return false;
    if (el.getAttribute('aria-disabled') === 'true' || el.closest('fieldset[disabled]')) return false;
    const cls = String(el.className || '') + ' ' + String((el.parentElement && el.parentElement.className) || '');
    if (/\b(Mui-disabled|is-disabled|ng-select-disabled|p-disabled)\b/.test(cls)) return false;
    return true;
  };

  function buildRows(fields) {
    const counts = {};
    FIELD_TYPES.forEach((t) => (counts[t] = fields.filter((f) => f.type === t).length));
    const order = ['name', 'gender', 'age', 'idType', 'idNumber'];
    let anchorType = order[0];
    order.forEach((t) => { if (counts[t] > counts[anchorType]) anchorType = t; });
    const anchors = fields.filter((f) => f.type === anchorType);
    if (!anchors.length) return { rows: [], anchorType, counts };

    const rows = anchors.map((anchor) => {
      const chain = [];
      let a = anchor.el.parentElement;
      while (a && a !== document.documentElement) {
        const n = anchors.filter((o) => a.contains(o.el)).length;
        if (n > 1) break;
        chain.push(a);
        a = a.parentElement;
      }
      const typesIn = (box) => new Set(fields.filter((f) => box.contains(f.el)).map((f) => f.type));
      let container = chain.find((box) => FIELD_TYPES.every((t) => typesIn(box).has(t))) ||
        chain.find((box) => CORE_TYPES.every((t) => typesIn(box).has(t))) ||
        chain[chain.length - 1] || anchor.el.parentElement;
      return { anchor, container };
    });

    const structural = rows.map((r, i) => {
        const inRow = fields.filter((f) => r.container.contains(f.el));
        const row = { index: i, container: r.container, fields: {}, ambiguous: [] };
        FIELD_TYPES.forEach((t) => {
          const list = inRow.filter((f) => f.type === t);
          if (list.length === 1) row.fields[t] = list[0];
          else if (list.length > 1) { row.ambiguous.push(t); row.fields[t] = null; }
        });
        row.missing = FIELD_TYPES.filter((t) => !row.fields[t] && !row.ambiguous.includes(t));
        row.complete = CORE_TYPES.every((t) => row.fields[t]) && !row.ambiguous.length;
        row.grouping = 'container';
        return row;
      });
    if (structural.every((r) => r.complete) || anchors.length < 2) return { anchorType, counts, rows: structural };
    // Fallback: all pilgrims share one grid (no per-pilgrim wrapper). Group fields by page
    // order, starting a new pilgrim at each anchor. Accepted only if every group is complete
    // and has no duplicated field type.
    const seq = sequenceRows(fields, anchors);
    if (seq && seq.every((r) => r.complete)) return { anchorType, counts, rows: seq };
    return { anchorType, counts, rows: structural };
  }

  function groupBox(els) {
    // Stand-in for a row container when the page has none.
    return {
      pfVirtual: true,
      elements: els,
      contains(n) { return els.some((e) => e === n || e.contains(n) || (e.parentElement && e.parentElement.contains(n))); },
      style: {}, setAttribute() {}, removeAttribute() {}, hasAttribute() { return false; },
    };
  }

  function sequenceRows(fields, anchors) {
    const ordered = fields.slice().sort((a, b) => (a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    const idx = anchors.map((a) => ordered.indexOf(a)).sort((x, y) => x - y);
    if (idx.some((k) => k < 0)) return null;
    return idx.map((start, i) => {
      const end = i + 1 < idx.length ? idx[i + 1] : ordered.length;
      const seg = ordered.slice(i === 0 ? 0 : start, end);
      const row = { index: i, container: groupBox(seg.filter((f) => FIELD_TYPES.includes(f.type)).map((f) => f.el)), fields: {}, ambiguous: [], grouping: 'page-order' };
      FIELD_TYPES.forEach((t) => {
        const list = seg.filter((f) => f.type === t);
        if (list.length === 1) row.fields[t] = list[0];
        else if (list.length > 1) { row.ambiguous.push(t); row.fields[t] = null; }
      });
      row.missing = FIELD_TYPES.filter((t) => !row.fields[t] && !row.ambiguous.includes(t));
      row.complete = CORE_TYPES.every((t) => row.fields[t]) && !row.ambiguous.length;
      return row;
    });
  }

  /* ------------------------------------------------------------------ */
  /* Page context                                                       */
  /* ------------------------------------------------------------------ */
  const TICKET_RE = /(no\.?\s*of\s*(tickets?|persons?|pilgrims?|devotees?|members?|seats?)|number\s*of\s*(tickets?|persons?|pilgrims?|devotees?|members?)|tickets?\s*count|total\s*(tickets?|persons?|pilgrims?))/i;

  function findTicketCount() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      if (!TICKET_RE.test(n.nodeValue)) continue;
      const el = n.parentElement;
      if (!el || el.closest('[data-pf-ui],script,style,option') || !isRendered(el)) continue;
      let box = el;
      for (let k = 0; k < 3 && box; k++, box = box.parentElement) {
        const t = textOf(box);
        const m = t.match(new RegExp(TICKET_RE.source + '\\s*[:\\-–=]?\\s*(\\d{1,2})\\b', 'i'));
        if (m) {
          const v = parseInt(m[m.length - 1], 10);
          if (v >= 1 && v <= 30) return v;
        }
        const ctl = box.querySelector('select,input');
        if (ctl && /^\d{1,2}$/.test(String(ctl.value || '').trim())) {
          const v = parseInt(ctl.value, 10);
          if (v >= 1 && v <= 30) return v;
        }
        if (t.length > 120) break;
      }
      // Label and value in separate rows/columns: take the number directly below or to the right.
      const v = numberNear(el);
      if (v) return v;
    }
    return null;
  }

  function numberNear(labelEl) {
    const r = labelEl.getBoundingClientRect();
    let best = null, bestD = Infinity;
    const leaves = document.body.querySelectorAll('p,span,div,td,b,strong,h4,h5,h6,dd,li');
    for (const e of leaves) {
      if (e.children.length || e === labelEl || e.closest('[data-pf-ui]')) continue;
      const t = collapse(e.textContent);
      if (!/^\d{1,2}$/.test(t)) continue;
      const c = e.getBoundingClientRect();
      if (!c.width || !c.height) continue;
      const below = c.top >= r.bottom - 2 && c.top - r.bottom < 60 && Math.abs(c.left - r.left) < 40;
      const right = c.left >= r.right - 2 && c.left - r.right < 160 && Math.abs(c.top - r.top) < 12;
      if (!below && !right) continue;
      const d = below ? c.top - r.bottom : c.left - r.right;
      if (d < bestD) { bestD = d; best = parseInt(t, 10); }
    }
    return best && best >= 1 && best <= 30 ? best : null;
  }

  const SERVICE_RE = /(special\s*entry\s*darshan|srivari\s*(darshan|seva|dharshan)|srivani(\s*trust)?(\s*darshan)?|senior\s*citizens?(\s*(&|and)\s*differently\s*abled)?(\s*darshan)?|differently\s*abled|arjitha\s*sevas?|virtual\s*(arjitha\s*)?sevas?|electronic\s*dip|e-?dip|lucky\s*dip|accommodation|angapradakshinam|kalyanotsavam|srivani|sri\s*vani|suprabhatam|tomala|archana|nijapada|sahasra\s*deepalankara|vastralankara|abhishekam|darshan|seva)/i;
  function findServiceName() {
    const cands = document.querySelectorAll('h1,h2,h3,h4,h5,[class*=title i],[class*=heading i],[class*=breadcrumb i] *,[aria-current]');
    for (const el of cands) {
      if (el.closest('[data-pf-ui],nav,header,footer')) continue;
      const t = collapse(el.textContent);
      if (!t || t.length > 70 || !isRendered(el)) continue;
      const m = t.match(SERVICE_RE);
      if (m) return t;
    }
    return null;
  }

  const EXCLUDED_HEADING_RE = /^(my\s+profile|edit\s+profile|profile|booking\s+history|my\s+bookings|login|log\s*in|sign\s*in|payment|make\s+payment|payment\s+details|select\s+payment\s+method)$/i;

  function pageGuards() {
    const reasons = [];
    // Page type is judged only from what is visible on the page, never from the URL.
    const pw = Array.from(document.querySelectorAll('input[type=password]')).some(isRendered);
    const otp = hasOtp();
    const payment = hasPayment();
    const headings = Array.from(document.querySelectorAll('h1,h2')).filter(isRendered).map((h) => collapse(h.textContent));
    const badHeading = headings.find((h) => EXCLUDED_HEADING_RE.test(h));
    const bodyText = visibleText(document.body).slice(0, 20000);
    const cue = /pilgrim|devotee|no\.?\s*of\s*(tickets?|persons?)|person\s*details|guest\s*details/i.test(bodyText);
    if (pw && !cue) reasons.push('login page');
    if (otp && !cue) reasons.push('OTP page');
    if (payment) reasons.push('payment page');
    if (badHeading && !cue) reasons.push('page heading indicates a non-booking page');
    return { excludedReasons: reasons, cue, otp, password: pw, payment };
  }

  function hasOtp() {
    return Array.from(document.querySelectorAll('input')).some((i) => {
      if (!isRendered(i) || i.closest('[data-pf-ui]')) return false;
      const s = [i.name, i.id, i.placeholder, i.getAttribute('aria-label'), i.autocomplete].join(' ');
      if (/otp|one[-\s]?time|verification\s*code/i.test(s)) return true;
      const lab = i.labels && i.labels[0] ? i.labels[0].textContent : '';
      return /\botp\b|one[-\s]?time\s*password/i.test(lab || '');
    });
  }
  function hasPayment() {
    const iframes = Array.from(document.querySelectorAll('iframe')).some((f) => /razorpay|payu|billdesk|ccavenue|paytm|sbiepay|cashfree|juspay|stripe|atom|hdfc.*pay/i.test(f.src || ''));
    const fields = Array.from(document.querySelectorAll('input')).some((i) => {
      if (!isRendered(i)) return false;
      const s = [i.name, i.id, i.placeholder, i.getAttribute('aria-label'), i.autocomplete].join(' ');
      return /card\s*number|cardnumber|cc-number|cvv|cvc|expiry|upi\s*id|vpa/i.test(s);
    });
    return iframes || fields;
  }
  PF.hasOtp = hasOtp;
  PF.hasPayment = hasPayment;

  /* ------------------------------------------------------------------ */
  /* Public: scan                                                       */
  /* ------------------------------------------------------------------ */
  /* Scan cache: a scan is reused until the page's DOM changes (or 800 ms pass, for layout-only
   * changes). Values typed into inputs don't change the DOM, so filling a row reuses one scan. */
  let domVersion = 0;
  const domObserver = new MutationObserver((recs) => { if (recs.some((r) => !(r.target.closest && r.target.closest('[data-pf-ui]')))) domVersion++; });
  try { domObserver.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); } catch (e) { /* ignore */ }
  let cache = null;
  function currentVersion() {
    const pending = domObserver.takeRecords();
    if (pending.some((r) => !(r.target.closest && r.target.closest('[data-pf-ui]')))) domVersion++;
    return domVersion;
  }
  PF.invalidateScan = () => { cache = null; };
  /** Full scan (rows + page context). opts.light = rows only (used while filling). */
  PF.scan = function scan(opts) {
    const light = !!(opts && opts.light);
    const v = currentVersion();
    const now = performance.now();
    if (cache && cache.v === v && now - cache.at < 800 && (light || !cache.light)) return cache.result;
    const _t = now;
    try {
      const result = scanInner(light);
      cache = { v, at: performance.now(), light, result };
      return result;
    } finally { if (PF.perf) { PF.perf.scans++; PF.perf.scanMs += performance.now() - _t; } }
  };
  function scanInner(light) {
    const controls = collectControls(document);
    const allEls = controls.map((c) => c.el);
    const fields = [];
    const unclassified = [];
    controls.forEach((c) => {
      const cls = classifyControl(c, allEls);
      if (cls.type) fields.push({ el: c.el, kind: cls.kind || c.kind, type: cls.type, via: cls.via });
      else unclassified.push(c);
    });
    const { rows, anchorType, counts } = buildRows(fields);
    const general = generalFields(fields, rows);
    if (light) return { at: Date.now(), light: true, controlsTotal: controls.length, fields, counts, anchorType, rows, general, isPilgrimForm: rows.some((r) => r.complete) };
    const guards = pageGuards();
    const ticketCount = findTicketCount();
    const completeRows = rows.filter((r) => r.complete);
    const isPilgrimForm = completeRows.length > 0;
    return {
      at: Date.now(),
      controlsTotal: controls.length,
      fields,
      counts,
      anchorType,
      rows,
      completeRows: completeRows.length,
      ticketCount,
      serviceName: isPilgrimForm ? findServiceName() : null,
      isPilgrimForm,
      guards,
      general,
      excluded: guards.excludedReasons.length > 0,
    };
  }

  /** General Details fields: page-level fields outside every pilgrim row (a row's own State or
   *  Email is never used). One field per kind; two of the same kind outside rows = ambiguous. */
  function generalFields(fields, rows) {
    const pilgrimRows = rows.filter((r) => CORE_TYPES.filter((t) => r.fields[t]).length >= 2);
    const inRow = (el) => pilgrimRows.some((r) => r.container.contains(el));
    // Backstop for pages where one wrapper holds both the single pilgrim row and General Details:
    // fields after a "General / Contact Details" heading that follows the last pilgrim field.
    const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const coreEls = [];
    pilgrimRows.forEach((r) => CORE_TYPES.concat(['idNumber']).forEach((t) => { if (r.fields[t]) coreEls.push(r.fields[t].el); }));
    const lastCore = coreEls.sort((a, b) => (after(a, b) ? -1 : 1))[coreEls.length - 1] || null;
    let heading = null;
    if (lastCore) {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      let n;
      while ((n = walker.nextNode())) {
        if (!/^(general|contact|communication|correspondence)\s*(details|information|info)?$/i.test(collapse(n.nodeValue))) continue;
        if (n.parentElement && after(lastCore, n.parentElement) && isRendered(n.parentElement)) { heading = n.parentElement; break; }
      }
    }
    const out = {};
    PF.GENERAL_FIELDS.forEach((k) => {
      const all = fields.filter((f) => f.type === 'g:' + k);
      let list = all.filter((f) => !inRow(f.el));
      if (!list.length && heading) list = all.filter((f) => after(heading, f.el));
      out[k] = list.length === 1 ? list[0] : list.length > 1 ? 'ambiguous' : null;
    });
    return out;
  }

  PF.FIELD_TYPES = FIELD_TYPES;
  PF.CORE_TYPES = CORE_TYPES;
  PF.FIELD_LABELS = FIELD_LABELS;
  PF.collapse = collapse;
  PF.isVisibleControl = isVisibleControl;
})();
