/* TTD Pilgrim Forms — shared helpers (storage schema, validation, migration).
 * Loaded as a classic script by the content script, popup, options page and
 * service worker. Exposes everything on globalThis.PF.
 */
(function () {
  'use strict';
  const PF = (globalThis.PF = globalThis.PF || {});

  PF.SCHEMA_VERSION = 3; // 3: per-pilgrim Photo ID Proof (Aadhaar or Passport)
  PF.KEYS = {
    schema: 'pf_schema',
    profiles: 'pf_profiles',
    active: 'pf_activeProfileId',
    settings: 'pf_settings',
    migratedFrom: 'pf_migratedFrom',
  };
  PF.DEFAULT_SETTINGS = Object.freeze({
    autoFill: true, // fill automatically when Pilgrim Details opens
    continueMode: 'fillOnly', // 'fillOnly' | 'autoContinue' for auto-fill and Alt+A
    showBanner: true, // on-page status banner
    inputMethod: 'auto', // 'auto' (page-trusted typing, then real keyboard & mouse if a value doesn't stick) | 'real' | 'events'
  });

  PF.uid = function uid() {
    return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  };

  /* ------------------------------------------------------------------ */
  /* Value normalisation                                                */
  /* ------------------------------------------------------------------ */
  PF.aadhaarDigits = function (v) {
    // Text in, text out: leading zeros are preserved. Only spaces are accepted
    // as separators; anything else makes the number invalid.
    if (v === null || v === undefined) return '';
    return String(v).replace(/\s+/g, '');
  };

  PF.validateAadhaar = function (v) {
    const s = PF.aadhaarDigits(v);
    if (!s) return { ok: false, reason: 'Aadhaar number is missing' };
    if (!/^\d+$/.test(s)) return { ok: false, reason: 'Aadhaar number may contain only digits and spaces' };
    if (s.length !== 12) return { ok: false, reason: `Aadhaar number must have exactly 12 digits (found ${s.length})` };
    return { ok: true, value: s };
  };

  PF.normalizeGender = function (v) {
    const s = String(v || '').trim().toLowerCase();
    if (!s) return '';
    if (/^(m|male|man|boy|purush)$/.test(s)) return 'Male';
    if (/^(f|female|woman|girl|stree)$/.test(s)) return 'Female';
    if (/^(t|tg|trans|transgender|third\s*gender|other|others)$/.test(s)) return 'Transgender';
    return '';
  };

  PF.normalizeAge = function (v) {
    const s = String(v === undefined || v === null ? '' : v).trim();
    if (!/^\d{1,3}$/.test(s)) return '';
    const n = parseInt(s, 10);
    return n >= 1 && n <= 120 ? String(n) : '';
  };

  /* Photo ID Proof types a pilgrim can use. */
  PF.ID_TYPES = ['Aadhaar', 'Passport'];
  PF.normalizeIdType = function (v) {
    const s = String(v || '').trim().toLowerCase();
    if (/aadha?a?r|^uid/.test(s)) return 'Aadhaar';
    if (/passport/.test(s)) return 'Passport';
    return '';
  };
  PF.validatePassport = function (v) {
    const s = String(v === undefined || v === null ? '' : v).replace(/\s+/g, '').toUpperCase();
    if (!s) return { ok: false, reason: 'Passport number is missing' };
    if (!/^[A-Z0-9]+$/.test(s)) return { ok: false, reason: 'Passport number may contain only letters and digits' };
    if (s.length < 6 || s.length > 15) return { ok: false, reason: `Passport number must have 6 to 15 letters or digits (found ${s.length})` };
    return { ok: true, value: s };
  };
  /** The number to fill for this pilgrim's chosen Photo ID Proof, normalised for the form. */
  PF.idNumberOf = function (p) {
    const t = PF.normalizeIdType(p && p.idType) || 'Aadhaar';
    const raw = p && p.ids ? p.ids[t] : '';
    return t === 'Aadhaar' ? PF.aadhaarDigits(raw) : String(raw || '').replace(/\s+/g, '').toUpperCase();
  };
  PF.validateIdNumber = function (type, v) {
    return PF.normalizeIdType(type) === 'Passport' ? PF.validatePassport(v) : PF.validateAadhaar(v);
  };

  /** Validates one pilgrim. Messages never contain the pilgrim's data. */
  PF.validatePilgrim = function (p) {
    p = cleanPilgrim(p);
    const errors = [];
    if (!p.name) errors.push('Name is missing');
    else if (/\d/.test(p.name)) errors.push('Name must not contain digits');
    if (!PF.normalizeAge(p.age)) errors.push('Age must be a whole number from 1 to 120');
    if (!PF.normalizeGender(p.gender)) errors.push('Gender must be Male, Female or Transgender');
    if (!PF.normalizeIdType(p.idType)) errors.push('Photo ID Proof must be Aadhaar or Passport');
    else {
      const v = PF.validateIdNumber(p.idType, p.ids[p.idType]);
      if (!v.ok) errors.push(v.reason);
    }
    return { ok: errors.length === 0, errors };
  };

  /* ------------------------------------------------------------------ */
  /* Storage                                                            */
  /* ------------------------------------------------------------------ */
  /* Pilgrim: { id, name, age, gender, idType: 'Aadhaar'|'Passport', ids: { Aadhaar, Passport } }
   * Numbers are kept as text (leading zeros preserved). Both numbers are kept, so switching
   * the proof in Manage profiles never loses the other number. Older shapes ({aadhaar},
   * {passport}, {idType, idNumber}) are converted. */
  function cleanPilgrim(p) {
    p = p || {};
    const str = (v) => (v === undefined || v === null ? '' : String(v));
    const ids = { Aadhaar: '', Passport: '' };
    if (p.ids && typeof p.ids === 'object') { ids.Aadhaar = str(p.ids.Aadhaar); ids.Passport = str(p.ids.Passport); }
    if (!ids.Aadhaar && p.aadhaar !== undefined) ids.Aadhaar = str(p.aadhaar);
    if (!ids.Passport && p.passport !== undefined) ids.Passport = str(p.passport);
    let idType = PF.normalizeIdType(p.idType);
    if (p.idNumber !== undefined && p.idNumber !== null && str(p.idNumber) !== '') {
      const t = idType || 'Aadhaar';
      if (!ids[t]) ids[t] = str(p.idNumber);
    }
    if (!idType) idType = ids.Aadhaar.trim() ? 'Aadhaar' : ids.Passport.trim() ? 'Passport' : 'Aadhaar';
    return {
      id: p.id || PF.uid(),
      name: str(p.name).replace(/\s+/g, ' ').trim(),
      age: str(p.age).trim(),
      gender: PF.normalizeGender(p.gender) || str(p.gender).trim(),
      idType,
      ids,
    };
  }
  PF.cleanPilgrim = cleanPilgrim;

  /* General Details: one set per profile, filled once per booking below the pilgrim rows. */
  PF.GENERAL_FIELDS = ['email', 'country', 'state', 'city', 'pincode'];
  PF.GENERAL_LABELS = { email: 'Email Address', country: 'Country', state: 'State', city: 'City', pincode: 'Pincode' };
  PF.cleanGeneral = function (g) {
    g = g || {};
    const out = {};
    PF.GENERAL_FIELDS.forEach((k) => { out[k] = String(g[k] === undefined || g[k] === null ? '' : g[k]).replace(/\s+/g, ' ').trim(); });
    return out;
  };
  /** All fields are optional; an empty field is simply not filled. Messages contain no data. */
  PF.validateGeneral = function (g) {
    g = PF.cleanGeneral(g);
    const errors = [];
    if (g.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(g.email)) errors.push('Email Address does not look like an email address');
    const india = !g.country || /^india$/i.test(g.country);
    if (g.pincode && india && !/^\d{6}$/.test(g.pincode.replace(/\s+/g, ''))) errors.push('Pincode must have 6 digits');
    if (g.pincode && !india && !/^[A-Za-z0-9 -]{3,10}$/.test(g.pincode)) errors.push('Pincode / postal code looks invalid');
    ['country', 'state', 'city'].forEach((k) => { if (g[k] && /\d/.test(g[k])) errors.push(`${PF.GENERAL_LABELS[k]} must not contain digits`); });
    return { ok: errors.length === 0, errors };
  };

  function cleanProfile(pr, i) {
    return {
      id: (pr && pr.id) || PF.uid(),
      name: String((pr && pr.name) || `Profile ${i + 1}`).trim() || `Profile ${i + 1}`,
      general: PF.cleanGeneral(pr && pr.general),
      pilgrims: Array.isArray(pr && pr.pilgrims) ? pr.pilgrims.map(cleanPilgrim) : [],
    };
  }

  /* --- Migration from earlier versions (e.g. 0.3) ----------------------
   * The new schema uses pf_* keys. If they are absent, we look through
   * whatever an earlier version stored and convert anything that looks like
   * pilgrim profiles. Legacy keys are never deleted, so nothing is lost.
   */
  const NAME_KEYS = ['name', 'fullname', 'full_name', 'pilgrimname', 'pilgrim_name', 'devoteename'];
  const AGE_KEYS = ['age', 'pilgrimage', 'years'];
  const GENDER_KEYS = ['gender', 'sex'];
  const AADHAAR_KEYS = ['aadhaar', 'aadhar', 'aadhaarnumber', 'aadharnumber', 'aadhaarno', 'aadharno', 'aadhaar_no', 'aadhar_no', 'aadhaar_number', 'aadhar_number', 'uid', 'uidai'];
  const IDTYPE_KEYS = ['idtype', 'id_type', 'prooftype', 'proof_type', 'photoidtype', 'photoidproof', 'photo_id_proof', 'idproof', 'id_proof', 'proof'];
  const IDNUM_KEYS = ['idnumber', 'id_number', 'proofnumber', 'proof_number', 'photoidnumber', 'photo_id_number', 'idno', 'id_no', 'number'];
  const PASSPORT_KEYS = ['passport', 'passportnumber', 'passport_number', 'passportno'];

  function pick(obj, keys) {
    for (const k of Object.keys(obj)) {
      if (keys.includes(k.toLowerCase().replace(/[\s-]/g, ''))) return obj[k];
      if (keys.includes(k.toLowerCase())) return obj[k];
    }
    return undefined;
  }
  function looksLikePilgrim(o) {
    return o && typeof o === 'object' && !Array.isArray(o) && pick(o, NAME_KEYS) !== undefined &&
      (pick(o, AGE_KEYS) !== undefined || pick(o, GENDER_KEYS) !== undefined || pick(o, AADHAAR_KEYS) !== undefined || pick(o, IDNUM_KEYS) !== undefined);
  }
  function legacyPilgrim(o) {
    let aadhaar = pick(o, AADHAAR_KEYS);
    let passport = pick(o, PASSPORT_KEYS);
    const t = String(pick(o, IDTYPE_KEYS) || '').toLowerCase();
    const num = pick(o, IDNUM_KEYS);
    if ((aadhaar === undefined || aadhaar === '') && num !== undefined && num !== null) {
      if (/passport/.test(t)) passport = passport || num;
      else if (!t || /aadha?ar/.test(t)) aadhaar = num;
    }
    return cleanPilgrim({
      name: pick(o, NAME_KEYS),
      age: pick(o, AGE_KEYS),
      gender: pick(o, GENDER_KEYS),
      idType: /passport/.test(t) ? 'Passport' : /aadha?ar/.test(t) ? 'Aadhaar' : '',
      aadhaar: aadhaar === undefined || aadhaar === null ? '' : String(aadhaar),
      passport: passport ? String(passport) : undefined,
    });
  }
  function findPilgrimArray(o) {
    if (!o || typeof o !== 'object') return null;
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (Array.isArray(v) && v.length && v.every(looksLikePilgrim)) return v;
    }
    return null;
  }

  PF.migrateLegacy = function (raw) {
    const profiles = [];
    let activeHint = null;
    const settings = {};
    for (const key of Object.keys(raw || {})) {
      if (key.startsWith('pf_')) continue;
      const v = raw[key];
      const lk = key.toLowerCase();
      if (/active|selected|current/.test(lk) && (typeof v === 'string' || typeof v === 'number')) activeHint = v;
      if (/^auto[-_]?fill/.test(lk) && typeof v === 'boolean') settings.autoFill = v;
      if (/auto[-_]?continue/.test(lk) && typeof v === 'boolean') settings.continueMode = v ? 'autoContinue' : 'fillOnly';
      if (lk === 'settings' && v && typeof v === 'object') {
        if (typeof v.autoFill === 'boolean') settings.autoFill = v.autoFill;
        if (typeof v.autoContinue === 'boolean') settings.continueMode = v.autoContinue ? 'autoContinue' : 'fillOnly';
      }
      if (Array.isArray(v)) {
        if (v.length && v.every(looksLikePilgrim)) {
          profiles.push({ id: PF.uid(), name: key, pilgrims: v.map(legacyPilgrim), _legacyId: null });
        } else if (v.length && v.every((x) => x && typeof x === 'object')) {
          v.forEach((pr, i) => {
            const arr = findPilgrimArray(pr);
            if (arr) profiles.push({ id: PF.uid(), name: String(pr.name || pr.title || pr.label || `Profile ${i + 1}`), pilgrims: arr.map(legacyPilgrim), _legacyId: pr.id !== undefined ? pr.id : null });
          });
        }
      } else if (v && typeof v === 'object') {
        // { "Family": [pilgrims], "Friends": [pilgrims] } or { id: {name, pilgrims} }
        for (const sub of Object.keys(v)) {
          const sv = v[sub];
          if (Array.isArray(sv) && sv.length && sv.every(looksLikePilgrim)) {
            profiles.push({ id: PF.uid(), name: sub, pilgrims: sv.map(legacyPilgrim), _legacyId: sub });
          } else if (sv && typeof sv === 'object' && !Array.isArray(sv)) {
            const arr = findPilgrimArray(sv);
            if (arr) profiles.push({ id: PF.uid(), name: String(sv.name || sub), pilgrims: arr.map(legacyPilgrim), _legacyId: sv.id !== undefined ? sv.id : sub });
          }
        }
      }
    }
    let activeId = null;
    if (activeHint !== null) {
      const hit = profiles.find((p) => p._legacyId === activeHint || p.name === activeHint) ||
        (typeof activeHint === 'number' ? profiles[activeHint] : null);
      if (hit) activeId = hit.id;
    }
    profiles.forEach((p) => delete p._legacyId);
    return { profiles, activeId, settings };
  };

  /** Returns a normalised state from raw storage, plus whether it changed. */
  PF.normalizeState = function (raw) {
    raw = raw || {};
    let changed = false;
    let profiles = Array.isArray(raw[PF.KEYS.profiles]) ? raw[PF.KEYS.profiles] : null;
    let activeId = raw[PF.KEYS.active] || null;
    let settings = Object.assign({}, PF.DEFAULT_SETTINGS, raw[PF.KEYS.settings] || {});
    let migratedFrom = raw[PF.KEYS.migratedFrom] || null;
    if (!profiles) {
      changed = true;
      const legacy = PF.migrateLegacy(raw);
      profiles = legacy.profiles;
      if (legacy.activeId) activeId = legacy.activeId;
      settings = Object.assign({}, PF.DEFAULT_SETTINGS, legacy.settings, raw[PF.KEYS.settings] || {});
      if (profiles.length) migratedFrom = 'legacy';
    }
    profiles = profiles.map(cleanProfile);
    if (!profiles.find((p) => p.id === activeId)) {
      activeId = profiles.length ? profiles[0].id : null;
      changed = true;
    }
    if (raw[PF.KEYS.schema] !== PF.SCHEMA_VERSION) changed = true;
    return { state: { profiles, activeId, settings, migratedFrom }, changed };
  };

  PF.hasChromeStorage = function () {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local;
  };

  PF.loadState = async function () {
    const raw = await chrome.storage.local.get(null);
    const { state, changed } = PF.normalizeState(raw);
    if (changed) await PF.saveState(state);
    return state;
  };

  PF.saveState = async function (state) {
    const out = {};
    out[PF.KEYS.schema] = PF.SCHEMA_VERSION;
    out[PF.KEYS.profiles] = state.profiles;
    out[PF.KEYS.active] = state.activeId;
    out[PF.KEYS.settings] = state.settings;
    if (state.migratedFrom) out[PF.KEYS.migratedFrom] = state.migratedFrom;
    await chrome.storage.local.set(out);
  };

  /* ---------------- TTD tab connection (base URL only) ---------------- */
  PF.TTD_ORIGIN = 'https://ttdevasthanams.ap.gov.in';
  /** True for any page on the TTD site. Only the base URL (scheme + host) is compared. */
  PF.isTtdUrl = function (url) {
    try { return new URL(url).origin === PF.TTD_ORIGIN; } catch (e) { return false; }
  };
  /** Sends a message to the tab; if the page was opened before the extension was
   *  installed or reloaded (so no content script is running), connects it first. */
  PF.sendToTtdTab = async function (tabId, msg) {
    try { return { ok: true, res: await chrome.tabs.sendMessage(tabId, msg) }; } catch (e) { /* not connected */ }
    let tab;
    try { tab = await chrome.tabs.get(tabId); } catch (e) { return { ok: false, reason: 'no-tab' }; }
    if (!tab || !PF.isTtdUrl(tab.url)) return { ok: false, reason: 'not-ttd' };
    try {
      const files = chrome.runtime.getManifest().content_scripts[0].js;
      await chrome.scripting.executeScript({ target: { tabId }, files });
    } catch (e) {
      return { ok: false, reason: 'inject-failed' };
    }
    for (let k = 0; k < 10; k++) {
      try { return { ok: true, injected: true, res: await chrome.tabs.sendMessage(tabId, msg) }; } catch (e) { await new Promise((r) => setTimeout(r, 150)); }
    }
    return { ok: false, reason: 'no-response' };
  };

  PF.activeProfile = function (state) {
    return (state.profiles || []).find((p) => p.id === state.activeId) || null;
  };
})();
