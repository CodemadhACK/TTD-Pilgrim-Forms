/* Pilgrim Forms — automated tests in Chromium with the real extension loaded.
 * Simulated TTD pages are served at https://ttdevasthanams.ap.gov.in/... by request
 * interception, so the extension's real match pattern and content scripts are used.
 * All pilgrim data is fictional. Aadhaar-like numbers start with 0 or 1, which no
 * real Aadhaar number does.
 */
const { chromium } = await import('playwright').catch(() => import('/opt/npm-tools/node_modules/playwright/index.mjs'));
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const EXT = process.env.PF_EXT || path.resolve(HERE, '../extension');
const BUNDLE = fs.readFileSync(path.join(HERE, 'mock/app.bundle.js'), 'utf8');
const MUI_BUNDLE = fs.readFileSync(path.join(HERE, 'mock-mui/app.bundle.js'), 'utf8');
const DIP_BUNDLE = fs.readFileSync(path.join(HERE, 'mock-dip/app.bundle.js'), 'utf8');
const CSS = fs.readFileSync(path.join(HERE, 'mock/style.css'), 'utf8');
const TTD = 'https://ttdevasthanams.ap.gov.in';
const ONLY = process.argv[2] ? new RegExp(process.argv[2], 'i') : null;

const P3 = [
  { name: 'Ravi Kumar', age: '45', gender: 'Male', aadhaar: '0123 4567 8901' },
  { name: 'Lakshmi Devi', age: '41', gender: 'Female', aadhaar: '0987 6543 2109' },
  { name: 'Arjun Rao', age: '17', gender: 'Male', aadhaar: '1029 3847 5610' },
];
const P1 = [{ name: 'Sita Ramaiah', age: '68', gender: 'Female', aadhaar: '0000 1111 2222' }];
const digits = (s) => s.replace(/\s/g, '');
const isPassport = (p) => /passport/i.test(p.idType || '') || (!p.aadhaar && !!p.passport);
const expectRow = (p) => ({ name: p.name, age: p.age, gender: p.gender, idType: isPassport(p) ? 'Passport' : 'Aadhaar', idNumber: isPassport(p) ? digits(p.passport).toUpperCase() : digits(p.aadhaar) });

const scenarios = new Map();
const results = [];
const consoleErrors = [];
let ctx, sw;

function html(cfg) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>TTD Simulated</title><style>${CSS}</style></head>
<body><noscript>You need to enable JavaScript to run this app.</noscript><div id="root"></div>
<script>window.__CFG=${JSON.stringify(cfg)};</script><script src="/static/js/${cfg.dip ? 'dip' : cfg.mui ? 'mui' : 'app'}.bundle.js"></script></body></html>`;
}

async function launch(userDir) {
  const c = await chromium.launchPersistentContext(userDir, {
    channel: 'chromium', headless: true, viewport: { width: 1280, height: 900 },
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
  });
  await c.route(/^https?:\/\//, async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'ttdevasthanams.ap.gov.in' || u.hostname === 'example.org') {
      if (u.pathname.endsWith('/app.bundle.js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: BUNDLE });
      if (u.pathname.endsWith('/mui.bundle.js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: MUI_BUNDLE });
      if (u.pathname.endsWith('/dip.bundle.js')) return route.fulfill({ status: 200, contentType: 'application/javascript', body: DIP_BUNDLE });
      if (u.pathname === '/favicon.ico') return route.fulfill({ status: 204, body: '' });
      const cfg = scenarios.get(u.hostname + u.pathname) || {};
      return route.fulfill({ status: 200, contentType: 'text/html', body: html(cfg) });
    }
    return route.abort();
  });
  let w = c.serviceWorkers()[0];
  if (!w) w = await c.waitForEvent('serviceworker');
  // Let the install handler finish its first storage write before tests seed data.
  for (let k = 0; k < 50; k++) {
    if (await w.evaluate(async () => (await chrome.storage.local.get('pf_schema')).pf_schema >= 2)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  await new Promise((r) => setTimeout(r, 500));
  for (const p of c.pages()) if (p.url().startsWith('chrome-extension://')) await p.close();
  return { c, w };
}

async function setStorage(profiles, settings, extra) {
  await sw.evaluate(async ([profiles, settings, extra]) => {
    await chrome.storage.local.clear();
    const st = {
      pf_schema: 2,
      pf_profiles: profiles.map((p, i) => ({ id: 'prof' + i, name: p.name, general: p.general, pilgrims: p.pilgrims.map((x, j) => Object.assign({ id: `pl${i}_${j}` }, x)) })),
      pf_activeProfileId: 'prof0',
      pf_settings: Object.assign({ autoFill: true, continueMode: 'fillOnly', showBanner: true }, settings || {}),
    };
    await chrome.storage.local.set(Object.assign(st, extra || {})); // (pf_learned cleared above: each test starts without memory)
  }, [profiles, settings || {}, extra || {}]);
}

async function open(pathname, cfg, host) {
  host = host || 'ttdevasthanams.ap.gov.in';
  scenarios.set(host + pathname.split('?')[0].split('#')[0], cfg);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 200)); if (process.env.PF_DEBUG && /^PF /.test(m.text())) console.log('   dbg', m.text()); });
  page.on('pageerror', (e) => consoleErrors.push('pageerror: ' + String(e.stack || e.message).slice(0, 600)));
  await page.goto(`https://${host}${pathname}`);
  await page.bringToFront();
  return page;
}

async function bannerText(page) {
  return page.evaluate(() => {
    const h = document.querySelector('[data-pf-ui]');
    return h && h.shadowRoot ? h.shadowRoot.querySelector('.m').innerText : null;
  });
}
async function waitResult(page, timeout = 30000) {
  const end = Date.now() + timeout;
  let last = null, stableSince = 0;
  while (Date.now() < end) {
    const t = await bannerText(page);
    if (t && !/^Filling/.test(t)) {
      if (t === last) { if (Date.now() - stableSince > 1500) return t; } else { last = t; stableSince = Date.now(); }
    }
    await page.waitForTimeout(200);
  }
  return last;
}
const storeRows = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__store.rows)));
const continued = (page) => page.evaluate(() => window.__store.continued);
async function tabIdOfFront(page) {
  await page.bringToFront();
  return sw.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id);
}
async function openPopup(page) {
  const id = await tabIdOfFront(page);
  const extId = new URL(sw.url()).host;
  const pop = await ctx.newPage();
  await pop.goto(`chrome-extension://${extId}/popup/popup.html?tabId=${id}`);
  await pop.waitForFunction(() => document.getElementById('sTtd').textContent !== 'Checking…');
  return pop;
}

function assertEq(actual, expected, label) {
  const a = JSON.stringify(actual), e = JSON.stringify(expected);
  if (a !== e) throw new Error(`${label}\n   expected ${e}\n   actual   ${a}`);
}
function assert(cond, label) { if (!cond) throw new Error(label); }

async function test(name, kind, fn) {
  if (ONLY && !ONLY.test(name)) return;
  const t0 = Date.now();
  const checks = [];
  try {
    await fn(checks);
    results.push({ name, kind, ok: true, ms: Date.now() - t0, checks });
    console.log(`PASS  ${name}  (${Date.now() - t0} ms)`);
  } catch (e) {
    results.push({ name, kind, ok: false, ms: Date.now() - t0, checks, error: e.message });
    console.log(`FAIL  ${name}\n   ${e.message}`);
  }
  for (const p of ctx.pages()) await p.close().catch(() => {});
}

function check15(rows, profile, checks) {
  profile.forEach((p, i) => {
    const exp = expectRow(p);
    for (const k of Object.keys(exp)) {
      assertEq(rows[i][k], exp[k], `row ${i + 1} ${k}`);
      checks.push(`row ${i + 1} ${k} = ${k === 'idNumber' ? exp[k] : JSON.stringify(exp[k])}`);
    }
  });
}

/* ====================================================================== */
async function main() {
  const userDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-test-'));
  ({ c: ctx, w: sw } = await launch(userDir));
  const browserVersion = ctx.browser() ? ctx.browser().version() : (await sw.evaluate(() => navigator.userAgent)).match(/Chrome\/([\d.]+)/)[1];
  console.log('Chromium', browserVersion, 'extension', new URL(sw.url()).host);

  /* ---------- Sri PAT page modelled on the user's screenshot (real Material UI) ---------- */
  const SRIPAT = '/sed/sri-pat/pilgrim-details';
  const sriPat = (o) => Object.assign({ mui: true }, o);
  async function popupStatus(page) {
    const pop = await openPopup(page);
    const st = await pop.evaluate(() => ({ ttd: sTtd.textContent, form: sForm.textContent, service: sService.textContent, tickets: sTickets.textContent, rows: sRows.textContent }));
    await pop.close();
    return st;
  }

  /* ---------- Live-page finding (11 Dec): Photo ID Proof / Gender are text-input dropdowns ---------- */
  const TTD_DD = { dropdown: 'ttd', ddAlwaysRendered: true, idOptions: ['Aadhaar Card', 'Passport'] };
  await test('Sri PAT live-style dropdowns (text input + plain list, "Aadhaar Card"), 1 ticket: auto-fill', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1 }]);
    const page = await open('/spat/pilgrim-details?flow=spat&flowIdentifier=spat&section=slot-booking', sriPat(Object.assign({ tickets: 1 }, TTD_DD)));
    const msg = await waitResult(page);
    assert(/Filled and verified 1 of 1/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    assertEq(rows[0], Object.assign(expectRow(P1[0]), { idType: 'Aadhaar Card' }), 'row 1');
    checks.push('row 1: name, age, gender, Photo ID Proof = "Aadhaar Card", 12-digit number');
    assertEq(await continued(page), false, 'Continue untouched');
  });

  await test('Sri PAT live-style dropdowns, 1 ticket: Fill only button', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1 }], { autoFill: false });
    const page = await open('/spat/pilgrim-details?flow=spat&flowIdentifier=spat&section=slot-booking', sriPat(Object.assign({ tickets: 1 }, TTD_DD)));
    await page.waitForTimeout(2500);
    const pop = await openPopup(page);
    const rowsTxt = await pop.$eval('#sRows', (e) => e.textContent);
    assertEq(rowsTxt, '1 · profile has 1', 'popup recognises the row (was "0 of 1" on the live page)'); checks.push('popup: Rows recognised 1 · profile has 1');
    await pop.click('#fillBtn');
    await pop.waitForFunction(() => /verified|Row|Paused/.test(document.getElementById('resultList').textContent), null, { timeout: 30000 });
    const list = await pop.$eval('#resultList', (u) => u.innerText);
    assert(/Filled and verified 1 of 1/.test(list), 'popup: ' + list);
    assertEq((await storeRows(page))[0], Object.assign(expectRow(P1[0]), { idType: 'Aadhaar Card' }), 'row 1');
  });

  await test('Sri PAT live-style dropdowns, 3 tickets, Photo Id Number disabled until a proof is chosen', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/spat/pilgrim-details', sriPat(Object.assign({ tickets: 3, idGate: 'disabled' }, TTD_DD)));
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    P3.forEach((p, i) => { assertEq(rows[i], Object.assign(expectRow(p), { idType: 'Aadhaar Card' }), 'row ' + (i + 1)); });
    assertEq(new Set(rows.map((r) => r.idNumber)).size, 3, 'distinct numbers');
    checks.push('15 values correct; 3 separate "Aadhaar Card" selections; 3 distinct numbers');
  });

  await test('Sri PAT live-style dropdowns with only Passport offered → row untouched', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1 }]);
    const page = await open('/spat/pilgrim-details', sriPat({ tickets: 1, dropdown: 'ttd', idOptions: ['Passport'] }));
    const msg = await waitResult(page);
    assert(/Row 1 — Aadhaar is not offered/.test(msg), 'banner: ' + msg);
    assertEq((await storeRows(page))[0], { name: '', age: '', gender: '', idType: '', idNumber: '' }, 'row untouched');
    checks.push('Passport never chosen; row left untouched');
  });

  /* ---------- Live finding (11 Dec 09:46): page keeps only real typing/clicks ---------- */
  const STRICT = { mui: true, dropdown: 'ttd', ddAlwaysRendered: true, idOptions: ['Aadhaar Card', 'Passport'], strict: true };
  await test('Strict Sri PAT page (keeps only real typing): 1 ticket — text values stay after the form redraws', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1 }]);
    const page = await open('/spat/pilgrim-details', Object.assign({ tickets: 1 }, STRICT));
    const msg = await waitResult(page, 45000);
    assert(/Filled and verified 1 of 1/.test(msg), 'banner: ' + msg);
    await page.waitForTimeout(1500);
    assertEq((await storeRows(page))[0], Object.assign(expectRow(P1[0]), { idType: 'Aadhaar Card' }), 'values recorded by the page');
    checks.push('page recorded all 5 values (it ignores script-generated typing)');
  });

  await test('Strict Sri PAT page, list items accept only real clicks: 3 tickets', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/spat/pilgrim-details', Object.assign({ tickets: 3, strictClicks: true, idGate: 'disabled' }, STRICT));
    const msg = await waitResult(page, 90000);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    await page.waitForTimeout(1500);
    const rows = await storeRows(page);
    P3.forEach((p, i) => assertEq(rows[i], Object.assign(expectRow(p), { idType: 'Aadhaar Card' }), 'row ' + (i + 1)));
    checks.push('15 values recorded by the page; dropdown choices made with real clicks');
    assertEq(await continued(page), false, 'Continue untouched');
  });

  await test('Strict page, "Always real keyboard & mouse": fills, then releases Chrome\'s debugger', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1 }], { inputMethod: 'real' });
    const page = await open('/spat/pilgrim-details', Object.assign({ tickets: 1, strictClicks: true }, STRICT));
    const msg = await waitResult(page, 60000);
    assert(/Filled and verified 1 of 1/.test(msg), 'banner: ' + msg);
    assertEq((await storeRows(page))[0], Object.assign(expectRow(P1[0]), { idType: 'Aadhaar Card' }), 'values recorded by the page');
    const tabId = await tabIdOfFront(page);
    const attached = await sw.evaluate(async (tabId) => (await chrome.debugger.getTargets()).filter((t) => t.tabId === tabId && t.attached && t.extensionId === chrome.runtime.id).length, tabId);
    assertEq(attached, 0, 'debugger detached after the fill');
    checks.push('all 5 values typed/clicked with real input; debugger released right after');
  });

  await test('Strict page with "Page events only": values are dropped (shows why the new methods are needed)', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1 }], { inputMethod: 'events' });
    const page = await open('/spat/pilgrim-details', Object.assign({ tickets: 1 }, STRICT));
    const msg = await waitResult(page, 45000);
    assert(/Row 1 — (Name|Age|Photo ID Number)(: the page shows "[^"]+ cannot be empty"| did not keep the filled value)/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    assertEq([rows[0].name, rows[0].age], ['', ''], 'page did not record script-typed text');
    checks.push('page-events typing is rejected and reported: ' + msg.split('\n').slice(0, 2).join(' / '));
  });

  await test('Real keyboard & mouse refuses non-TTD tabs', 'simulated', async (checks) => {
    const r = await sw.evaluate(async () => { try { await self.PF_runReal({ id: 1, url: 'https://example.org/x' }, [{ op: 'type', text: 'a' }]); return 'ran'; } catch (e) { return e.message; } });
    assertEq(r, 'not a TTD tab', 'refused');
    checks.push('debugger input only for https://ttdevasthanams.ap.gov.in tabs');
  });

  /* ---------- One ticket for two people (Kalyanam / couple sevas, 22 Dec live report) ---------- */
  const COUPLE = { mui: true, dropdown: 'ttd', ddAlwaysRendered: true, idOptions: ['Aadhaar Card', 'Passport'], general: true,
    title: 'Abhishekam on Saturday', countLabel: 'No. of Tickets', padCount: true };
  const CGEN = { email: 'family@example.com', country: 'India', state: 'Telangana', city: 'Hyderabad', pincode: '500084' };
  const DAD = [{ name: 'Narayana Rao', age: '61', gender: 'Male', aadhaar: '0851 1523 3561' }, { name: 'Sarada Devi', age: '57', gender: 'Female', aadhaar: '1222 3333 4444' }];
  await test('Couple seva: "No. of Tickets 01" with 2 pilgrim rows → both rows filled', 'simulated', async (checks) => {
    await setStorage([{ name: 'dad', pilgrims: DAD, general: CGEN }]);
    const page = await open('/seva/couple', Object.assign({ tickets: 2, ticketsShown: 1 }, COUPLE));
    const msg = await waitResult(page);
    assert(/Filled and verified 2 of 2/.test(msg) && /1 ticket\(s\) cover 2 pilgrims/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    DAD.forEach((p, i) => assertEq(rows[i], Object.assign(expectRow(p), { idType: 'Aadhaar Card' }), 'row ' + (i + 1)));
    const pop = await openPopup(page);
    const st = await pop.evaluate(() => ({ tickets: sTickets.textContent, rows: sRows.textContent, cls: sRows.className }));
    assertEq(st, { tickets: '1', rows: '2 · profile has 2', cls: 'yes' }, 'popup');
    checks.push('banner: "1 ticket(s) cover 2 pilgrims on this page; filled all 2 rows"; popup tickets 1, rows 2 (green)');
  });

  await test('Couple seva with row 1 already filled (as in the live screenshot) → row 1 kept, row 2 filled', 'simulated', async (checks) => {
    await setStorage([{ name: 'dad', pilgrims: DAD, general: CGEN }]);
    const pre = { name: 'Narayana Rao', age: '61', gender: 'Male', idType: 'Aadhaar Card', idNumber: '085115233561' };
    const page = await open('/seva/couple', Object.assign({ tickets: 2, ticketsShown: 1, prefill: { 0: pre } }, COUPLE));
    const msg = await waitResult(page);
    assert(/Filled and verified 2 of 2/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    assertEq(rows[0], pre, 'row 1 unchanged');
    assertEq(rows[1], Object.assign(expectRow(DAD[1]), { idType: 'Aadhaar Card' }), 'row 2');
    checks.push('row 1 already matched pilgrim 1 and was left as is; row 2 filled with pilgrim 2');
  });

  await test('Rows really missing (3 tickets, only 2 rows ever appear) → pause with a clear message', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3, general: CGEN }]);
    const page = await open('/seva/missing', Object.assign({ tickets: 2, ticketsShown: 3 }, COUPLE));
    const msg = await waitResult(page, 40000);
    assert(/shows 3 ticket\(s\) but only 2 pilgrim row\(s\) appeared/.test(msg), 'banner: ' + msg);
    assert((await storeRows(page)).every((r) => !r.name), 'nothing filled');
    checks.push('paused: ' + msg.split('\n')[0]);
  });

  /* ---------- Replica of the live Seva Electronic DIP form (inspected 19 Dec) ---------- */
  const DIP_URL = '/seva-dip/seva-dip-form?flow=seva-dip&flowIdentifier=seva-dip&section=seva-dip-process';
  const DIP_GEN = { email: 'family@example.com', country: 'India', state: 'Andhra Pradesh', city: 'Punganur', pincode: '517247' };
  await test('Seva Electronic DIP replica, 1 person: Photo ID Proof locked until Age, read-only State, real clicks only', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1, general: DIP_GEN }]);
    const page = await open(DIP_URL, { dip: true, persons: 1 });
    const msg = await waitResult(page, 60000);
    assert(/Filled and verified 1 of 1/.test(msg) && /General details: filled/.test(msg), 'banner: ' + msg);
    const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__store)));
    assertEq(st.rows[0], Object.assign(expectRow(P1[0]), { idType: 'Aadhaar Card' }), 'pilgrim row');
    assertEq(st.general, DIP_GEN, 'general details (Country was already India; State chosen from its list)');
    assert(await page.evaluate(() => !document.querySelector('.nav button:last-child').disabled), 'Continue enabled by the page');
    assertEq(st.continued, false, 'Continue not clicked');
    checks.push('Name, Age, Gender filled first; Photo ID Proof unlocked and set to "Aadhaar Card"; number entered; State picked from read-only list; page enabled Continue (not clicked)');
  });

  await test('Seva Electronic DIP replica, 2 persons from a 3-pilgrim profile, with stray "Auto" badges', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3, general: DIP_GEN }]);
    const page = await open(DIP_URL, { dip: true, persons: 2, badges: true });
    const msg = await waitResult(page, 60000);
    assert(/Filled and verified 2 of 2/.test(msg) && /used the first 2 of 3/.test(msg), 'banner: ' + msg);
    const st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__store)));
    [0, 1].forEach((i) => assertEq(st.rows[i], Object.assign(expectRow(P3[i]), { idType: 'Aadhaar Card' }), 'row ' + (i + 1)));
    assertEq(st.general, DIP_GEN, 'general details');
    checks.push('rows 1–2 = saved pilgrims 1–2; badges did not confuse the dropdown handling');
  });

  await test('Seva Electronic DIP replica: pilgrim saved with Passport gets Passport (list items need real clicks)', 'simulated', async (checks) => {
    await setStorage([{ name: 'P', pilgrims: [{ name: 'Meera Nair', age: '34', gender: 'Female', idType: 'Passport', passport: 'K1234567' }], general: DIP_GEN }]);
    const page = await open(DIP_URL, { dip: true, persons: 1 });
    const msg = await waitResult(page, 60000);
    assert(/Filled and verified 1 of 1/.test(msg), 'banner: ' + msg);
    const r = await page.evaluate(() => window.__store.rows[0]);
    assertEq([r.idType, r.idNumber], ['Passport', 'K1234567'], 'passport row');
    checks.push('Photo ID Proof = Passport, number K1234567');
  });

  /* ---------- General Details (once per booking) and partial groups (19 Dec) ---------- */
  const GEN = { email: 'family@example.com', country: 'India', state: 'Andhra Pradesh', city: 'Tirupati', pincode: '517501' };
  const LIVE = { mui: true, dropdown: 'ttd', ddAlwaysRendered: true, idOptions: ['Aadhaar Card', 'Passport'], general: true };
  await test('General Details filled once below the pilgrim rows (1 ticket)', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1, general: GEN }]);
    const page = await open('/spat/pilgrim-details', Object.assign({ tickets: 1 }, LIVE));
    const msg = await waitResult(page);
    assert(/Filled and verified 1 of 1/.test(msg) && /General details: filled 5 field\(s\)/.test(msg), 'banner: ' + msg);
    assertEq(await page.evaluate(() => window.__store.general), GEN, 'general details recorded by the page');
    assertEq((await storeRows(page))[0], Object.assign(expectRow(P1[0]), { idType: 'Aadhaar Card' }), 'pilgrim row');
    const st = await (async () => { const pop = await openPopup(page); const t = await pop.$eval('#sGeneral', (e) => e.textContent); await pop.close(); return t; })();
    assertEq(st, '5 field(s) on page · 5 saved', 'popup');
    checks.push('Email, Country (dropdown), State, City, Pincode filled once; popup: ' + st);
  });

  await test('General Details on the strict page (real typing/clicks needed), 3 tickets', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3, general: GEN }]);
    const page = await open('/spat/pilgrim-details', Object.assign({ tickets: 3, strict: true, strictClicks: true }, LIVE));
    const msg = await waitResult(page, 90000);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    await page.waitForTimeout(800);
    assertEq(await page.evaluate(() => window.__store.general), GEN, 'general details recorded by the page');
    const rows = await storeRows(page);
    P3.forEach((p, i) => assertEq(rows[i], Object.assign(expectRow(p), { idType: 'Aadhaar Card' }), 'row ' + (i + 1)));
    checks.push('15 pilgrim values + 5 general details recorded by a page that accepts only real input');
  });

  await test('2 pilgrims selected on TTD, 3 saved in the profile → first 2 filled', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3, general: GEN }]);
    const page = await open('/spat/pilgrim-details', Object.assign({ tickets: 2 }, LIVE));
    const msg = await waitResult(page);
    assert(/Filled and verified 2 of 2/.test(msg) && /used the first 2 of 3 saved pilgrims/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    assertEq(rows.length, 2, 'two rows');
    [0, 1].forEach((i) => assertEq(rows[i], Object.assign(expectRow(P3[i]), { idType: 'Aadhaar Card' }), 'row ' + (i + 1)));
    const pop = await openPopup(page);
    const r = await pop.$eval('#sRows', (e) => e.textContent);
    assertEq(r, '2 · profile has 3 (first 2 used)', 'popup rows');
    checks.push('rows 1–2 = saved pilgrims 1–2; pilgrim 3 not used; popup: ' + r);
  });

  await test('General Details: a value TTD already filled (different email) is kept', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1, general: GEN }]);
    const page = await open('/spat/pilgrim-details', Object.assign({ tickets: 1, prefillGeneral: { email: 'account@example.org' } }, LIVE));
    const msg = await waitResult(page);
    assert(/Filled and verified 1 of 1/.test(msg) && /Email Address already has a different value; left as is/.test(msg), 'banner: ' + msg);
    const g = await page.evaluate(() => window.__store.general);
    assertEq(g, Object.assign({}, GEN, { email: 'account@example.org' }), 'email kept, others filled');
    checks.push('existing email kept; Country/State/City/Pincode filled');
  });

  await test('Profile without General Details: those fields are left empty, rows still fill', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1 }]);
    const page = await open('/spat/pilgrim-details', Object.assign({ tickets: 1 }, LIVE));
    const msg = await waitResult(page);
    assert(/Filled and verified 1 of 1/.test(msg) && !/General details/.test(msg), 'banner: ' + msg);
    assertEq(await page.evaluate(() => window.__store.general), { email: '', country: '', state: '', city: '', pincode: '' }, 'general untouched');
    checks.push('general details untouched; no warnings');
  });

  await test('Srivari: per-pilgrim State fields untouched, General Details State filled', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3, general: GEN }]);
    const page = await open('/srivari/pilgrim-info', Object.assign({ tickets: 3, title: 'Srivari Darshan', rowTitles: true, extraFields: true,
      labels: { name: 'Pilgrim Name', idType: 'ID Proof Type', idNumber: 'ID Proof Number' } }, LIVE));
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    assert(rows.every((r) => !r.state && !r.mobile), 'per-row State/Mobile untouched');
    assertEq(await page.evaluate(() => window.__store.general), GEN, 'general details');
    checks.push('row-level State and Mobile untouched; General Details all 5 filled');
  });

  await test('Manage profiles: General Details saved per profile; diagnostics never include them', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: [P3[0]] }]);
    const opt = await ctx.newPage();
    await opt.goto(`chrome-extension://${new URL(sw.url()).host}/options/options.html`);
    await opt.waitForSelector('#gEmail');
    await opt.fill('#gEmail', 'family@example.com'); await opt.fill('#gCountry', 'India'); await opt.fill('#gState', 'Andhra Pradesh');
    await opt.fill('#gCity', 'Tirupati'); await opt.fill('#gPincode', '5175');
    await opt.waitForTimeout(600);
    assert(/Pincode must have 6 digits/.test(await opt.$eval('#generalErr', (e) => e.textContent)), 'pincode validation shown');
    await opt.fill('#gPincode', '517501'); await opt.waitForTimeout(700);
    const g = await sw.evaluate(async () => (await chrome.storage.local.get('pf_profiles')).pf_profiles[0].general);
    assertEq(Object.fromEntries(Object.keys(GEN).map((k) => [k, g[k]])), GEN, 'saved');
    const page = await open('/spat/pilgrim-details', Object.assign({ tickets: 1 }, LIVE));
    await waitResult(page);
    const pop = await openPopup(page);
    await pop.click('#diag');
    await pop.waitForFunction(() => document.body.hasAttribute('data-diagnostics'));
    const text = await pop.evaluate(() => document.body.getAttribute('data-diagnostics'));
    for (const bad of ['family@example.com', 'Tirupati', '517501', 'Andhra']) assert(!text.includes(bad), 'diagnostics leaked ' + bad);
    assert(/"generalDetails"/.test(text) && /"email": \{/.test(text), 'diagnostics list general fields');
    checks.push('saved per profile with validation; diagnostics show field types only');
  });

  /* ---------- Speed (fill time measured by the extension itself) ---------- */
  async function timedFill(page) {
    const tabId = await tabIdOfFront(page);
    return sw.evaluate(async (tabId) => chrome.tabs.sendMessage(tabId, { type: 'PF_FILL', trigger: 'button' }), tabId);
  }
  await test('Speed: Sri PAT live-style 1 ticket fills in under 2 s, 3 tickets under 5 s', 'simulated', async (checks) => {
    for (const n of [1, 3]) {
      await setStorage([{ name: 'F', pilgrims: P3.slice(0, n) }], { autoFill: false });
      const page = await open('/spat/pilgrim-details', sriPat({ tickets: n, loadDelayMs: 0, dropdown: 'ttd', ddAlwaysRendered: true, idOptions: ['Aadhaar Card', 'Passport'] }));
      await page.waitForTimeout(800);
      const r = await timedFill(page);
      assert(/Filled and verified/.test(r.messages[0]), r.messages.join(' | '));
      assert(r.ms < (n === 1 ? 2000 : 5000), `${n} ticket(s) took ${r.ms} ms`);
      checks.push(`${n} ticket(s): ${(r.ms / 1000).toFixed(2)} s — banner: "${r.messages[0]}"`);
      await page.close();
    }
  });

  await test('Memory: a site that needs real clicks is remembered, so the next fill is faster', 'simulated', async (checks) => {
    await setStorage([{ name: 'F', pilgrims: P3 }], { autoFill: false });
    await sw.evaluate(() => chrome.storage.local.remove('pf_learned'));
    const cfg = sriPat({ tickets: 3, loadDelayMs: 0, dropdown: 'ttd', ddAlwaysRendered: true, strict: true, strictClicks: true, idOptions: ['Aadhaar Card', 'Passport'] });
    const times = [];
    for (let k = 0; k < 2; k++) {
      const page = await open('/spat/pilgrim-details', cfg);
      await page.waitForTimeout(800);
      const r = await timedFill(page);
      assert(/Filled and verified 3 of 3/.test(r.messages[0]), r.messages.join(' | '));
      const rows = await storeRows(page);
      P3.forEach((p, i) => assertEq(rows[i], Object.assign(expectRow(p), { idType: 'Aadhaar Card' }), 'row ' + (i + 1)));
      times.push(r.ms);
      await page.close();
      await new Promise((res) => setTimeout(res, 500));
    }
    const learned = await sw.evaluate(async () => (await chrome.storage.local.get('pf_learned')).pf_learned);
    assertEq(learned.pick, 'real', 'learned that dropdowns need real clicks');
    assert(times[1] <= times[0], `second fill not faster: ${times.join(' ms, ')} ms`);
    checks.push(`first fill ${(times[0] / 1000).toFixed(2)} s, second fill ${(times[1] / 1000).toFixed(2)} s; remembered: dropdowns need real clicks`);
    await sw.evaluate(() => chrome.storage.local.remove('pf_learned'));
  });

  /* ---------- Not only Sri PAT: Srivari-style forms ---------- */
  const SRIVARI = { mui: true, dropdown: 'ttd', ddAlwaysRendered: true, idOptions: ['Aadhaar Card', 'Passport'], title: 'Srivari Darshan',
    countLabel: 'No. of Persons', rowTitles: true, extraFields: true,
    labels: { name: 'Pilgrim Name', age: 'Age', gender: 'Gender', idType: 'ID Proof Type', idNumber: 'ID Proof Number' } };
  await test('Srivari Darshan (different labels, "No. of Persons", Pilgrim 1/2/3 titles, extra Mobile/State fields) 3 tickets', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/srivari/pilgrim-info', Object.assign({ tickets: 3 }, SRIVARI));
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    P3.forEach((p, i) => assertEq({ name: rows[i].name, age: rows[i].age, gender: rows[i].gender, idType: rows[i].idType, idNumber: rows[i].idNumber }, Object.assign(expectRow(p), { idType: 'Aadhaar Card' }), 'row ' + (i + 1)));
    assert(rows.every((r) => !r.mobile && !r.state), 'extra fields untouched'); checks.push('15 pilgrim values correct; Mobile Number and State left untouched');
    const st = await popupStatus(page);
    assertEq([st.service, st.tickets, st.rows], ['Srivari Darshan', '3', '3 · profile has 3'], 'popup');
    checks.push('popup: service "Srivari Darshan", tickets 3 (from "No. of Persons"), 3 rows');
  });

  await test('Srivari Darshan 2 tickets with mixed proofs: pilgrim 1 Aadhaar, pilgrim 2 Passport', 'simulated', async (checks) => {
    const mixed = [P3[0], { name: 'Meera Nair', age: '34', gender: 'Female', idType: 'Passport', passport: 'k1234567' }];
    await setStorage([{ name: 'Pair', pilgrims: mixed }]);
    const page = await open('/srivari/pilgrim-info', Object.assign({ tickets: 2 }, SRIVARI));
    const msg = await waitResult(page);
    assert(/Filled and verified 2 of 2/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    assertEq([rows[0].idType, rows[0].idNumber, rows[1].idType, rows[1].idNumber], ['Aadhaar Card', '012345678901', 'Passport', 'K1234567'], 'proofs per row');
    checks.push('row 1: Aadhaar Card + 12 digits; row 2: Passport + passport number');
  });

  await test('Sri PAT: pilgrim saved with Passport but the form offers only Aadhaar → row untouched', 'simulated', async (checks) => {
    await setStorage([{ name: 'P', pilgrims: [{ name: 'Meera Nair', age: '34', gender: 'Female', idType: 'Passport', passport: 'K1234567' }] }]);
    const page = await open('/spat/pilgrim-details', sriPat({ tickets: 1, dropdown: 'ttd', ddAlwaysRendered: true, idOptions: ['Aadhaar Card'] }));
    const msg = await waitResult(page);
    assert(/Row 1 — Passport is not offered in Photo ID Proof. No other ID type was substituted/.test(msg), 'banner: ' + msg);
    assertEq((await storeRows(page))[0], { name: '', age: '', gender: '', idType: '', idNumber: '' }, 'row untouched');
    checks.push('Aadhaar not substituted; row untouched');
  });

  await test('Manage profiles: Photo ID Proof per pilgrim; switching keeps both numbers', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: [P3[0]] }]);
    const opt = await ctx.newPage();
    await opt.goto(`chrome-extension://${new URL(sw.url()).host}/options/options.html`);
    await opt.waitForSelector('#pilgrimRows select[data-key=idType]');
    assertEq(await opt.$eval('#pilgrimRows select[data-key=idType]', (s) => Array.from(s.options).map((o) => o.value)), ['Aadhaar', 'Passport'], 'choices');
    await opt.selectOption('#pilgrimRows select[data-key=idType]', 'Passport');
    assertEq(await opt.$eval('#pilgrimRows input[data-key=idNumber]', (i) => i.value), '', 'passport box empty');
    await opt.fill('#pilgrimRows input[data-key=idNumber]', 'K7654321');
    await opt.waitForTimeout(700);
    let saved = await sw.evaluate(async () => (await chrome.storage.local.get('pf_profiles')).pf_profiles[0].pilgrims[0]);
    assertEq([saved.idType, saved.ids.Passport, saved.ids.Aadhaar], ['Passport', 'K7654321', '0123 4567 8901'], 'saved after switching to Passport');
    await opt.selectOption('#pilgrimRows select[data-key=idType]', 'Aadhaar');
    assertEq(await opt.$eval('#pilgrimRows input[data-key=idNumber]', (i) => i.value), '0123 4567 8901', 'Aadhaar number still there');
    await opt.waitForTimeout(700);
    saved = await sw.evaluate(async () => (await chrome.storage.local.get('pf_profiles')).pf_profiles[0].pilgrims[0]);
    assertEq([saved.idType, saved.ids.Passport], ['Aadhaar', 'K7654321'], 'passport kept after switching back');
    checks.push('Photo ID Proof dropdown (Aadhaar, Passport); each proof keeps its own number when switching');
  });

  await test('Sri PAT live-style dropdown hidden by clipping (max-height 0) instead of transparency', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/spat/pilgrim-details', sriPat({ tickets: 3, dropdown: 'ttd', ddAlwaysRendered: true, ddHide: 'clip', idOptions: ['Aadhaar Card', 'Passport'] }));
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    P3.forEach((p, i) => assertEq(rows[i], Object.assign(expectRow(p), { idType: 'Aadhaar Card' }), 'row ' + (i + 1)));
    checks.push('15 values correct');
  });

  await test('Sri PAT (MUI) 1 ticket: auto-fills on open after the page loads', 'simulated', async (checks) => {
    await setStorage([{ name: 'Solo', pilgrims: P1 }]);
    const page = await open(SRIPAT, sriPat({ tickets: 1 }));
    const msg = await waitResult(page);
    assert(/Filled and verified 1 of 1/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P1, checks);
    const st = await popupStatus(page);
    assertEq(st, { ttd: 'Detected', form: 'Found', service: 'Special Entry Darshan (Sri PAT)', tickets: '1', rows: '1 · profile has 1' }, 'popup status');
    checks.push('popup: ' + JSON.stringify(st));
    assertEq(await continued(page), false, 'Continue untouched'); checks.push('Continue not clicked');
  });

  await test('Sri PAT (MUI) 1 ticket: Fill only button with auto-fill off', 'simulated', async (checks) => {
    await setStorage([{ name: 'Solo', pilgrims: P1 }], { autoFill: false });
    const page = await open(SRIPAT, sriPat({ tickets: 1, idOptions: ['Passport', 'Aadhaar'] }));
    await page.waitForTimeout(2500);
    assertEq((await storeRows(page))[0].name, '', 'not filled before clicking');
    const pop = await openPopup(page);
    await pop.click('#fillBtn');
    await pop.waitForFunction(() => /verified|Row|Paused|not found/.test(document.getElementById('resultList').textContent), null, { timeout: 30000 });
    const list = await pop.$eval('#resultList', (u) => u.innerText);
    assert(/Filled and verified 1 of 1/.test(list), 'popup: ' + list);
    check15(await storeRows(page), P1, checks);
    assertEq(await continued(page), false, 'Continue untouched');
  });

  await test('URL is ignored: Sri PAT form at an address containing payment/profile/login still fills', 'simulated', async (checks) => {
    await setStorage([{ name: 'Solo', pilgrims: P1 }]);
    const page = await open('/payment/my-profile/login/checkout?pay=1&step=otp#/booking-history', sriPat({ tickets: 1 }));
    const msg = await waitResult(page);
    assert(/Filled and verified 1 of 1/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P1, checks);
    checks.push('address words had no effect; detection used visible fields only');
  });

  await test('Sri PAT (MUI) 3 tickets, one grid per pilgrim, Passport listed first', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open(SRIPAT, sriPat({ tickets: 3, idOptions: ['Passport', 'Aadhaar'] }));
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P3, checks);
  });

  await test('Sri PAT (MUI) 3 tickets, all 15 fields in one flat grid', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open(SRIPAT, sriPat({ tickets: 3, layout: 'flat', countLayout: 'columns' }));
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P3, checks);
    const st = await popupStatus(page);
    assertEq(st.tickets, '3', 'ticket count read from a label/value column layout'); checks.push('ticket count 3 read from column layout');
  });

  await test('Sri PAT (MUI Autocomplete dropdowns) 3 tickets, Photo Id Number disabled until a proof is chosen', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open(SRIPAT, sriPat({ tickets: 3, dropdown: 'autocomplete', idGate: 'disabled' }));
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P3, checks);
  });

  await test('1 ticket: native selects, auto-fill, 5 fields, Continue untouched', 'simulated', async (checks) => {
    await setStorage([{ name: 'Solo', pilgrims: P1 }]);
    const page = await open('/darshan/pilgrim-details', { tickets: 1, variant: 'native', floatingName: false, idOptions: ['Passport', 'Aadhaar'] });
    const msg = await waitResult(page);
    assert(/Filled and verified 1 of 1/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    assertEq(rows.length, 1, 'row count');
    check15(rows, P1, checks);
    assertEq(await continued(page), false, 'Continue must not be clicked'); checks.push('Continue not clicked');
  });

  await test('3 tickets: custom dropdown (Passport first), floating Name label, ID number disabled until Aadhaar — all 15 values', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom', floatingName: true, idGate: 'disabled', idOptions: ['Passport', 'Aadhaar'] });
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    check15(rows, P3, checks);
    assertEq(rows.map((r) => r.idType), ['Aadhaar', 'Aadhaar', 'Aadhaar'], '3 separate Aadhaar selections');
    assertEq(new Set(rows.map((r) => r.idNumber)).size, 3, '3 distinct Aadhaar numbers');
    checks.push('3 separate Aadhaar selections; 3 distinct numbers; leading zeros kept');
    // DOM agrees with React state
    const dom = await page.evaluate(() => Array.from(document.querySelectorAll('.pilgrim-row')).map((r) => ({
      name: r.querySelector('.fl-wrap input').value,
      type: r.querySelectorAll('[role=combobox]')[1].textContent,
      num: r.querySelector('input[id^=idn]').value,
    })));
    assertEq(dom.map((d) => d.type), ['Aadhaar', 'Aadhaar', 'Aadhaar'], 'visible Photo ID Proof');
    assertEq(dom.map((d) => d.num), P3.map((p) => digits(p.aadhaar)), 'visible Photo ID Number');
    assertEq(await continued(page), false, 'Continue must not be clicked'); checks.push('Continue not clicked');
  });

  await test('Unfamiliar route, no service name, no ticket count, step change without URL change', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/zz-new-flow/step?flow=abc123#/booking', { tickets: 3, variant: 'custom', service: '', showCount: false, spaStep: true });
    const before = page.url();
    await page.waitForTimeout(1500);
    assertEq((await storeRows(page)).length, 0, 'slot step has no rows yet');
    await page.click('#slotNext');
    const msg = await waitResult(page);
    assertEq(page.url(), before, 'URL unchanged by step change'); checks.push('URL did not change between steps');
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P3, checks);
  });

  await test('Delayed rows: 3 tickets rendered one by one (900 ms apart)', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/seva/pilgrims', { tickets: 3, variant: 'custom', delayRowsMs: 900, service: 'Arjitha Seva' });
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P3, checks);
  });

  await test('react-select-style dropdowns; Photo ID Number appears only after choosing Aadhaar', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/edip/details', { tickets: 3, variant: 'combo', floatingName: false, idGate: 'hidden', service: 'Electronic DIP' });
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P3, checks);
  });

  await test('Table layout: column headers only, no field labels', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/accommodation/guests', { tickets: 3, variant: 'table', service: 'Accommodation' });
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P3, checks);
  });

  await test('Aadhaar option text variants ("PASSPORT", "aadhar card")', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/virtual-seva/x', { tickets: 3, variant: 'custom', idOptions: ['PASSPORT', 'aadhar card'] });
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    assertEq(rows.map((r) => r.idType), ['aadhar card', 'aadhar card', 'aadhar card'], 'selected option');
    checks.push('selected "aadhar card" in all 3 rows');
  });

  await test('Profile size mismatch: 3 tickets, profile with 2 pilgrims → pause, nothing filled', 'simulated', async (checks) => {
    await setStorage([{ name: 'Couple', pilgrims: P3.slice(0, 2) }]);
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom' });
    const msg = await waitResult(page);
    assert(/the page has 3 pilgrim row\(s\), but profile "Couple" has 2 pilgrim\(s\)/.test(msg), 'banner: ' + msg);
    checks.push('message: ' + msg.split('\n')[0]);
    const rows = await storeRows(page);
    assert(rows.every((r) => !r.name && !r.idType && !r.idNumber), 'no row may be filled');
    checks.push('no row filled');
  });

  await test('Mismatch resolved by choosing the right profile in the popup', 'simulated', async (checks) => {
    await setStorage([{ name: 'Couple', pilgrims: P3.slice(0, 2) }, { name: 'Family', pilgrims: P3 }]);
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom' });
    await waitResult(page);
    const pop = await openPopup(page);
    const opts = await pop.$$eval('#profileSel option', (o) => o.map((x) => x.textContent));
    assertEq(opts, ['Couple (2 pilgrims)', 'Family (3 pilgrims)'], 'profile list shows counts'); checks.push('popup lists: ' + opts.join(', '));
    await pop.selectOption('#profileSel', 'prof1');
    await page.bringToFront();
    await page.waitForTimeout(800);
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner after switching profile: ' + msg);
    check15(await storeRows(page), P3, checks);
  });

  await test('Existing passport data in row 2 → row 2 untouched, rows 1 and 3 filled', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom', prefill: { 1: { idType: 'Passport', idNumber: 'Z1234567' } } });
    const msg = await waitResult(page);
    assert(/Row 2 — Photo ID Proof already shows Passport/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    assertEq(rows[1], { name: '', age: '', gender: '', idType: 'Passport', idNumber: 'Z1234567' }, 'row 2 unchanged');
    assertEq(expectRow(P3[0]), rows[0], 'row 1'); assertEq(expectRow(P3[2]), rows[2], 'row 3');
    checks.push('row 2 kept Passport and its number; rows 1 & 3 filled');
    assert(await page.evaluate(() => !!document.querySelector('[data-pf-review="2"]')), 'row 2 outlined for review');
    checks.push('row 2 outlined for review');
  });

  await test('Per-pilgrim proof: row 2 saved with Passport gets Passport; row 3 with an invalid Aadhaar is left untouched', 'simulated', async (checks) => {
    const prof = [P3[0], { name: 'Old Entry', age: '60', gender: 'Male', idType: 'Passport', passport: 'z7654321' }, Object.assign({}, P3[2], { aadhaar: '1029 3847 561' })];
    await setStorage([{ name: 'Mixed', pilgrims: prof }]);
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom' });
    const msg = await waitResult(page);
    assert(/Row 3 — saved pilgrim 3 cannot be used: Aadhaar number must have exactly 12 digits \(found 11\)/.test(msg), 'row 3 reason: ' + msg);
    const rows = await storeRows(page);
    assertEq(rows[0], expectRow(P3[0]), 'row 1 Aadhaar');
    assertEq(rows[1], { name: 'Old Entry', age: '60', gender: 'Male', idType: 'Passport', idNumber: 'Z7654321' }, 'row 2 Passport');
    assertEq(rows[2], { name: '', age: '', gender: '', idType: '', idNumber: '' }, 'row 3 untouched');
    checks.push('row 1 Aadhaar; row 2 Passport with its own number; row 3 untouched with reason');
  });

  await test('Aadhaar not offered (only Passport) → rows untouched, no substitution', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom', idOptions: ['Passport'] });
    const msg = await waitResult(page);
    assert(/Row 1 — Aadhaar is not offered/.test(msg) && /Row 3 — Aadhaar is not offered/.test(msg), 'banner: ' + msg);
    const rows = await storeRows(page);
    assert(rows.every((r) => !r.name && !r.age && !r.gender && !r.idType && !r.idNumber), 'rows untouched: ' + JSON.stringify(rows));
    checks.push('all 3 rows untouched; Passport never chosen');
  });

  await test('Form re-renders (new DOM nodes) after row 1 is filled', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom', rerenderAfterFirstRow: true });
    const msg = await waitResult(page);
    assert(await page.evaluate(() => window.__store.formKey >= 1), 'form actually re-rendered');
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P3, checks);
    checks.push('form re-mounted during fill');
  });

  await test('Manual edit is preserved when the form re-renders, and by a later Fill', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom' });
    await waitResult(page);
    // User edits row 2 Age with real (trusted) key presses.
    const age2 = page.locator('#age-1');
    await age2.click(); await page.keyboard.press('Control+A'); await page.keyboard.type('52');
    await page.locator('.page h2').click();
    await page.evaluate(() => window.__remount());
    await page.waitForTimeout(3000);
    let rows = await storeRows(page);
    assertEq(rows[1].age, '52', 'manual age kept after re-render'); checks.push('row 2 Age stays 52 after re-render');
    // Re-render that also loses a value in row 3 → auto re-fill restores row 3 only.
    await page.evaluate(() => { window.__store.rows; });
    const pop = await openPopup(page);
    await pop.click('#fillBtn');
    await pop.waitForFunction(() => /Row 2/.test(document.getElementById('resultList').textContent), null, { timeout: 30000 });
    const list = await pop.$eval('#resultList', (u) => u.innerText);
    assert(/Row 2 — Age edited manually. Your edit was kept/.test(list), 'popup: ' + list);
    checks.push('Fill only reports: Row 2 — Age edited manually. Your edit was kept');
    rows = await storeRows(page);
    assertEq(rows[1].age, '52', 'manual age kept after Fill only');
    assertEq(rows[0], expectRow(P3[0]), 'row 1 intact'); assertEq(rows[2], expectRow(P3[2]), 'row 3 intact');
  });

  await test('Fill & Auto Continue (popup) clicks Continue only after all rows verify', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }], { autoFill: false });
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom' });
    await page.waitForTimeout(1200);
    assertEq((await storeRows(page))[0].name, '', 'auto-fill off: nothing filled yet');
    const pop = await openPopup(page);
    const status = await pop.evaluate(() => ({ ttd: sTtd.textContent, form: sForm.textContent, service: sService.textContent, tickets: sTickets.textContent, rows: sRows.textContent }));
    assertEq(status, { ttd: 'Detected', form: 'Found', service: 'Special Entry Darshan', tickets: '3', rows: '3 · profile has 3' }, 'popup status');
    checks.push('popup status: ' + JSON.stringify(status));
    await pop.click('#fillContinueBtn');
    await pop.waitForFunction(() => /Clicked Continue|paused/i.test(document.getElementById('resultList').textContent), null, { timeout: 30000 });
    assertEq(await continued(page), true, 'Continue clicked'); checks.push('Continue clicked after verification');
    assert(await page.evaluate(() => /Review page/.test(document.body.innerText)), 'moved to next step');
  });

  await test('Auto Continue pauses at CAPTCHA', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }], { continueMode: 'autoContinue' });
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom', captcha: true });
    const msg = await waitResult(page);
    assert(/Auto Continue paused: .*CAPTCHA/.test(msg), 'banner: ' + msg);
    assertEq(await continued(page), false, 'not continued'); checks.push('filled, Continue not clicked (CAPTCHA)');
    check15(await storeRows(page), P3, checks);
  });

  await test('Auto Continue pauses at an unchecked declaration', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }], { continueMode: 'autoContinue' });
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'native', declaration: true });
    const msg = await waitResult(page);
    assert(/Auto Continue paused: .*declaration/.test(msg), 'banner: ' + msg);
    assertEq(await continued(page), false, 'not continued'); checks.push('Continue not clicked (declaration)');
  });

  await test('Auto Continue setting with auto-fill advances on a clean form', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }], { continueMode: 'autoContinue' });
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'native' });
    await page.waitForFunction(() => window.__store.continued === true, null, { timeout: 30000 });
    check15(await storeRows(page), P3, checks);
    checks.push('Continue clicked once all 15 fields verified');
  });

  await test('Alt+A (page key press) fills with auto-fill off', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }], { autoFill: false });
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom' });
    await page.waitForTimeout(1000);
    await page.locator('.page h2').click();
    await page.keyboard.press('Alt+KeyA');
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P3, checks);
    assertEq(await continued(page), false, 'Continue untouched');
  });

  await test('Alt+A command handler (service worker path) fills the active TTD tab', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }], { autoFill: false });
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'native' });
    await page.waitForTimeout(800);
    const cmd = await sw.evaluate(async () => (await chrome.commands.getAll()).find((c) => c.name === 'fill-form'));
    checks.push(`registered command "fill-form", suggested shortcut: ${cmd.shortcut || '(none assigned in headless)'}`);
    await page.bringToFront();
    const r = await sw.evaluate(() => self.PF_handleCommand('fill-form'));
    assert(r.sent, 'message delivered to TTD tab');
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), P3, checks);
  });

  await test('No access on another domain (example.org): no script, nothing filled, Alt+A ignored', 'simulated', async (checks) => {
    await setStorage([{ name: 'Family', pilgrims: P3 }]);
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'native' }, 'example.org');
    await page.waitForTimeout(2500);
    assertEq(await page.evaluate(() => document.documentElement.getAttribute('data-pilgrim-forms')), null, 'content script absent');
    await page.keyboard.press('Alt+KeyA');
    const r = await sw.evaluate(() => self.PF_handleCommand('fill-form'));
    assertEq(r.sent, false, 'command cannot reach a non-TTD tab');
    await page.waitForTimeout(1500);
    assert((await storeRows(page)).every((x) => !x.name && !x.idType), 'nothing filled');
    const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
    assertEq(manifest.permissions, ['storage', 'scripting', 'debugger'], 'permissions'); assertEq(manifest.host_permissions, ['https://ttdevasthanams.ap.gov.in/*'], 'host permission limited to TTD');
    assertEq(manifest.content_scripts[0].matches, ['https://ttdevasthanams.ap.gov.in/*'], 'match pattern');
    checks.push('content script not injected; command not delivered; permissions = storage + scripting, host access only https://ttdevasthanams.ap.gov.in/*');
  });

  // Served at a pilgrim-details address on purpose: these pages must be recognised from what they show, not from the URL.
  for (const [p, page, label] of [['/sed/pilgrim-details-a', 'profile', 'account profile'], ['/sed/pilgrim-details-b', 'login', 'login'], ['/sed/pilgrim-details-c', 'payment', 'payment']]) {
    await test(`Leaves ${label} page untouched at a pilgrim-details URL (auto and manual)`, 'simulated', async (checks) => {
      await setStorage([{ name: 'Solo', pilgrims: P1 }]);
      const pg = await open(p, { page });
      await pg.waitForTimeout(2000);
      const pop = await openPopup(pg);
      await pop.click('#fillBtn');
      await pop.waitForFunction(() => document.getElementById('resultList').textContent.length > 8 && !/Filling/.test(document.getElementById('resultList').textContent));
      const list = await pop.$eval('#resultList', (u) => u.innerText);
      assert(/Not filling/.test(list), 'popup: ' + list);
      const vals = await pg.evaluate(() => Array.from(document.querySelectorAll('input,select')).map((e) => e.value).filter(Boolean));
      assertEq(vals, [], 'no values entered');
      checks.push(list.split('\n')[0]);
    });
  }

  await test('Copy diagnostics: field types and counts, no personal data or query string', 'simulated', async (checks) => {
    await setStorage([{ name: 'Ravi family', pilgrims: P3 }]);
    const page = await open('/darshan/pilgrim-details?token=SECRET99&mobile=9999999999', { tickets: 3, variant: 'custom' });
    await waitResult(page);
    const pop = await openPopup(page);
    await pop.click('#diag');
    await pop.waitForFunction(() => document.body.hasAttribute('data-diagnostics'));
    const text = await pop.evaluate(() => document.body.getAttribute('data-diagnostics'));
    const d = JSON.parse(text);
    assertEq(d.detection.rows.length, 3, 'rows in diagnostics');
    assertEq(d.detection.rows[0].fields.name.labelSource, 'caption', 'floating Name recognised via caption');
    for (const bad of ['Ravi', 'Lakshmi', 'Arjun', '0123', '012345678901', '098765432109', 'SECRET99', '9999999999', 'token', '<input', 'Ravi family']) {
      assert(!text.includes(bad), 'diagnostics leaked: ' + bad);
    }
    checks.push('3 rows, field kinds and label sources present; no names, ID numbers, query params, HTML or profile name');
  });

  /* ----------------------- Importers and profiles ----------------------- */
  const extId = new URL(sw.url()).host;
  await test('Import parsers: CSV, TXT (tab, no header), XLSX; validation errors by row', 'simulated', async (checks) => {
    const xlsxPath = path.join(os.tmpdir(), 'pf-import.xlsx');
    execFileSync('python3', ['-c', `
import openpyxl
wb=openpyxl.Workbook(); ws=wb.active
ws.append(['Name','Age','Gender','Aadhaar'])
ws.append(['Ravi Kumar',45,'M','0123 4567 8901'])
ws.append(['Lakshmi Devi',41,'Female',98765432109])
ws.append(['Arjun Rao',17,'male',102938475610])
ws['D2'].number_format='@'
wb.save('${xlsxPath}')`]);
    const xlsxB64 = fs.readFileSync(xlsxPath).toString('base64');
    const opt = await ctx.newPage();
    await opt.goto(`chrome-extension://${extId}/options/options.html`);
    const r = await opt.evaluate(async (xlsxB64) => {
      const out = {};
      out.csv = PF.parseImportText(PF.SAMPLE_CSV);
      out.txt = PF.parseImportText('Ravi Kumar\t45\tMale\t012345678901\nLakshmi Devi\t41\tF\t0987 6543 2109\n');
      out.bad = PF.parseImportText('Name,Age,Gender,Photo ID Proof,Aadhaar\nA One,45,Male,Aadhaar,0123 4567 890\nB Two,200,Male,Aadhaar,012345678901\nC Three,30,X,Aadhaar,0987-6543-2109\nD Four,30,Female,Passport,Z1234567\nE Five,30,Female,Aadhaar,012345678901\n"Six, Quoted",22,Male,Aadhaar,1111 2222 3333\n');
      out.mixed = PF.parseImportText('Name,Age,Gender,Photo ID Proof,ID Number\nA One,45,Male,Aadhaar Card,0123 4567 8901\nB Two,30,F,Passport,k1234567\nC Three,30,M,Driving Licence,X1\n');
      out.mixed.view = out.mixed.pilgrims.map((p) => [p.idType, PF.idNumberOf(p)]);
      const bytes = Uint8Array.from(atob(xlsxB64), (c) => c.charCodeAt(0));
      out.xlsx = await PF.parseImportFile(new File([bytes], 'group.xlsx'));
      return out;
    }, xlsxB64);
    assertEq(r.csv.pilgrims.map((p) => [p.idType, p.ids.Aadhaar]), [['Aadhaar', '0123 4567 8901'], ['Aadhaar', '0987 6543 2109'], ['Aadhaar', '1029 3847 5610']], 'CSV keeps Aadhaar as text');
    assertEq(r.csv.errors, [], 'CSV no errors');
    assertEq(r.txt.pilgrims.map((p) => [p.name, p.gender, p.ids.Aadhaar]), [['Ravi Kumar', 'Male', '012345678901'], ['Lakshmi Devi', 'Female', '0987 6543 2109']], 'TXT');
    checks.push('CSV: 3 pilgrims, leading zeros kept; TXT tab-separated without header: 2 pilgrims');
    const errs = r.bad.errors.map((e) => `Row ${e.row}: ${e.message}`);
    const expectErrs = [
      'Row 2: Aadhaar number must have exactly 12 digits (found 11)',
      'Row 3: Age must be a whole number from 1 to 120',
      'Row 4: Gender must be Male, Female or Transgender',
      'Row 4: Aadhaar number may contain only digits and spaces',
      'Row 5: Passport number is missing',
      'Row 6: Same Aadhaar number as row 3',
    ];
    // Row 3 is invalid (age) so row 6 is the first valid use of that number: no duplicate error expected.
    const expected = expectErrs.filter((e) => !/Row 6/.test(e));
    assertEq(errs, expected, 'row errors');
    assertEq(r.bad.pilgrims.map((p) => p.name), ['E Five', 'Six, Quoted'], 'valid rows imported');
    checks.push('errors by row: ' + errs.length + ' messages; quoted comma field parsed');
    assertEq(r.mixed.view, [['Aadhaar', '012345678901'], ['Passport', 'K1234567']], 'Photo ID Proof + ID Number columns');
    assertEq(r.mixed.errors.map((e) => `Row ${e.row}: ${e.message}`), ['Row 4: Photo ID Proof "Driving Licence" is not supported; use Aadhaar or Passport'], 'unsupported proof');
    checks.push('Photo ID Proof + ID Number columns: Aadhaar and Passport rows imported; other proofs rejected by row');
    assertEq(r.xlsx.pilgrims.map((p) => p.ids.Aadhaar), ['0123 4567 8901', '102938475610'], 'XLSX valid rows');
    assert(r.xlsx.errors.length === 1 && r.xlsx.errors[0].row === 3 && /found 11.*format the column as Text/.test(r.xlsx.errors[0].message), 'XLSX numeric-leading-zero error: ' + JSON.stringify(r.xlsx.errors));
    checks.push('XLSX: text cell kept; numeric cell that lost its leading zero rejected at row 3 with advice');
  });

  await test('Profile manager: import CSV via file picker, reorder, count shown, used by fill', 'simulated', async (checks) => {
    await sw.evaluate(() => chrome.storage.local.clear());
    const opt = await ctx.newPage();
    await opt.goto(`chrome-extension://${extId}/options/options.html`);
    const csv = path.join(os.tmpdir(), 'family.csv');
    fs.writeFileSync(csv, 'Name,Age,Gender,Aadhaar\n' + P3.map((p) => [p.name, p.age, p.gender, p.aadhaar].join(',')).join('\n') + '\n');
    await opt.setInputFiles('#importFile', csv);
    await opt.waitForSelector('#doImport:not([disabled])');
    await opt.click('#doImport');
    await opt.waitForFunction(() => document.querySelectorAll('#pilgrimRows tr:not(.errrow)').length === 3);
    const li = await opt.$eval('#profileList li', (l) => l.innerText.replace(/\s+/g, ' '));
    assert(/family ACTIVE 3/.test(li), 'list item: ' + li); checks.push('profile list shows: ' + li);
    // Move pilgrim 3 to the top (↑ twice)
    await opt.locator('#pilgrimRows tr:not(.errrow)').nth(2).locator('button[title="Move up"]').click();
    await opt.locator('#pilgrimRows tr:not(.errrow)').nth(1).locator('button[title="Move up"]').click();
    await opt.waitForTimeout(500);
    const order = await sw.evaluate(async () => (await chrome.storage.local.get('pf_profiles')).pf_profiles[0].pilgrims.map((p) => p.name));
    assertEq(order, ['Arjun Rao', 'Ravi Kumar', 'Lakshmi Devi'], 'saved order'); checks.push('reordered and saved: 3,1,2');
    const page = await open('/darshan/pilgrim-details', { tickets: 3, variant: 'custom' });
    const msg = await waitResult(page);
    assert(/Filled and verified 3 of 3/.test(msg), 'banner: ' + msg);
    check15(await storeRows(page), [P3[2], P3[0], P3[1]], checks);
    checks.push('rows follow the saved order');
  });

  await test('Storage migration from an earlier version keeps legacy data', 'simulated', async (checks) => {
    const legacy = { profiles: [{ id: 'f1', name: 'Family', pilgrims: [{ name: 'Ravi Kumar', age: 45, gender: 'male', idType: 'Aadhaar', idNumber: '012345678901' }, { name: 'Old Entry', age: 60, gender: 'M', idType: 'Passport', idNumber: 'Z7654321' }] }], activeProfile: 'f1', autoContinue: false };
    await sw.evaluate(async (legacy) => { await chrome.storage.local.clear(); await chrome.storage.local.set(legacy); }, legacy);
    const st = await sw.evaluate(async () => { await PF.loadState(); return chrome.storage.local.get(null); });
    assert(st.profiles && st.activeProfile === 'f1', 'legacy keys kept');
    const pr = st.pf_profiles[0];
    assertEq([pr.name, pr.pilgrims.length, pr.pilgrims[0].idType, pr.pilgrims[0].ids.Aadhaar, pr.pilgrims[0].gender, pr.pilgrims[1].idType, pr.pilgrims[1].ids.Passport], ['Family', 2, 'Aadhaar', '012345678901', 'Male', 'Passport', 'Z7654321'], 'converted profile');
    assertEq(st.pf_activeProfileId, pr.id, 'active profile carried over');
    checks.push('legacy keys untouched; profile converted; a passport-only pilgrim becomes Photo ID Proof = Passport');
  });

  /* ---- Tabs opened before the extension was installed/reloaded (the "Not detected" report) ---- */
  await test('Popup connects a TTD tab that has no running script, using the base URL only', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1 }], { autoFill: false });
    const page = await open('/spat/pilgrim-details?flow=spat&flowIdentifier=spat&section=slot-booking', sriPat({ tickets: 1 }));
    await page.waitForTimeout(2500);
    const tabId = await tabIdOfFront(page);
    // Remove the running copy so the tab looks like one opened before installation.
    await sw.evaluate(async (tabId) => {
      await chrome.scripting.executeScript({ target: { tabId }, func: () => { globalThis.PF.__instance.shutdown(); globalThis.PF.__instance = null; } });
    }, tabId);
    const pop = await openPopup(page);
    const ttd = await pop.$eval('#sTtd', (e) => e.textContent);
    assertEq(ttd, 'Detected', 'popup connected the tab'); checks.push('popup injected the script on demand and shows Detected');
    await pop.click('#fillBtn');
    await pop.waitForFunction(() => /verified|Row|Paused|connect/.test(document.getElementById('resultList').textContent), null, { timeout: 30000 });
    check15(await storeRows(page), P1, checks);
    const urls = await sw.evaluate(() => ['https://ttdevasthanams.ap.gov.in/a/b?c=1#x', 'https://ttdevasthanams.ap.gov.in', 'http://ttdevasthanams.ap.gov.in/x', 'https://ttdevasthanams.ap.gov.in.evil.example/x', 'https://example.org/ttdevasthanams.ap.gov.in'].map((u) => PF.isTtdUrl(u)));
    assertEq(urls, [true, true, false, false, false], 'base URL check'); checks.push('base URL check: any path/query on https://ttdevasthanams.ap.gov.in accepted; look-alike hosts rejected');
  });

  await test('TTD tab opened before the extension was reloaded: popup shows Detected and Fill only works', 'simulated', async (checks) => {
    await setStorage([{ name: 'Gowtham', pilgrims: P1 }], { autoFill: false });
    const page = await open('/spat/pilgrim-details?flow=spat&flowIdentifier=spat&section=slot-booking', sriPat({ tickets: 1 }));
    await page.waitForTimeout(2500);
    const tabId = await tabIdOfFront(page);
    // Reload the extension from chrome://extensions while the tab stays open — what happens
    // when you click the reload icon after updating. The old content script is orphaned.
    const extPage = await ctx.newPage();
    await extPage.goto('chrome://extensions');
    await extPage.waitForTimeout(500);
    const extIdNow = new URL(sw.url()).host;
    // Developer mode is on in a normal Chrome that loads unpacked extensions; turn it on here too.
    await extPage.evaluate(() => new Promise((res) => chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true }, res)));
    assertEq(await extPage.evaluate((id) => new Promise((res) => chrome.developerPrivate.reload(id, { failQuietly: true }, () => res(chrome.runtime.lastError ? chrome.runtime.lastError.message : 'ok'))), extIdNow), 'ok', 'extension reloaded');
    await extPage.close();
    checks.push('extension reloaded from chrome://extensions with the TTD tab left open');
    await page.waitForTimeout(2500);
    // The test tool loses the service worker after a reload, so drive the popup page directly.
    const pop0 = await ctx.newPage();
    await pop0.goto(`chrome-extension://${extIdNow}/popup/popup.html?tabId=${tabId}`);
    await pop0.waitForFunction(() => document.getElementById('sTtd').textContent !== 'Checking…');
    const st = await pop0.evaluate(() => ({ ttd: sTtd.textContent, form: sForm.textContent, service: sService.textContent, tickets: sTickets.textContent, rows: sRows.textContent }));
    await pop0.close();
    assertEq([st.ttd, st.form, st.tickets, st.rows], ['Detected', 'Found', '1', '1 · profile has 1'], 'popup after reload');
    checks.push('after extension reload, the already-open tab is connected: ' + JSON.stringify(st));
    const pop = await ctx.newPage();
    await pop.goto(`chrome-extension://${extIdNow}/popup/popup.html?tabId=${tabId}`);
    await pop.waitForFunction(() => document.getElementById('sTtd').textContent !== 'Checking…');
    await pop.click('#fillBtn');
    await pop.waitForFunction(() => /verified|Row|Paused|connect/.test(document.getElementById('resultList').textContent), null, { timeout: 30000 });
    const list = await pop.$eval('#resultList', (u) => u.innerText);
    assert(/Filled and verified 1 of 1/.test(list), 'popup: ' + list);
    check15(await storeRows(page), P1, checks);
    const hosts = await page.evaluate(() => document.querySelectorAll('[data-pf-ui]').length);
    assert(hosts <= 1, 'only one live copy shows a banner (found ' + hosts + ')'); checks.push('one live copy of the script (no duplicate banner)');
  });

  await ctx.close();

  /* ------------------ Update in place (same folder, same ID) ------------------ */
  if (!ONLY || ONLY.test('update')) {
    const t0 = Date.now();
    try {
      const work = fs.mkdtempSync(path.join(os.tmpdir(), 'pf-upd-'));
      const extCopy = path.join(work, 'pilgrim-forms');
      fs.cpSync(EXT, extCopy, { recursive: true });
      const m = JSON.parse(fs.readFileSync(path.join(extCopy, 'manifest.json'), 'utf8'));
      const newVersion = m.version;
      m.version = '0.3.0';
      fs.writeFileSync(path.join(extCopy, 'manifest.json'), JSON.stringify(m));
      const prof = path.join(work, 'profile');
      const launchCopy = async () => {
        const c = await chromium.launchPersistentContext(prof, { channel: 'chromium', headless: true, args: [`--disable-extensions-except=${extCopy}`, `--load-extension=${extCopy}`] });
        let w = c.serviceWorkers()[0]; if (!w) w = await c.waitForEvent('serviceworker');
        for (let k = 0; k < 50; k++) {
          if (await w.evaluate(async () => (await chrome.storage.local.get('pf_schema')).pf_schema >= 2)) break;
          await new Promise((r) => setTimeout(r, 100));
        }
        await new Promise((r) => setTimeout(r, 500));
        for (const p of c.pages()) if (p.url().startsWith('chrome-extension://')) await p.close();
        await new Promise((r) => setTimeout(r, 300));
        return { c, w };
      };
      let { c, w } = await launchCopy();
      const id1 = new URL(w.url()).host;
      await w.evaluate(async () => {
        await chrome.storage.local.clear();
        await chrome.storage.local.set({ pf_schema: 2, pf_profiles: [{ id: 'a', name: 'Family', pilgrims: [{ id: 'x', name: 'Ravi Kumar', age: '45', gender: 'Male', aadhaar: '0123 4567 8901' }] }], pf_activeProfileId: 'a', pf_settings: { autoFill: false, continueMode: 'autoContinue', showBanner: true } });
      });
      const seeded = await w.evaluate(async () => (await chrome.storage.local.get('pf_profiles')).pf_profiles.length);
      assertEq(seeded, 1, 'seeded before update');
      await new Promise((r) => setTimeout(r, 2000)); // let Chrome flush storage to disk before closing
      await c.close();
      m.version = newVersion;
      fs.writeFileSync(path.join(extCopy, 'manifest.json'), JSON.stringify(m));
      ({ c, w } = await launchCopy());
      const id2 = new URL(w.url()).host;
      const ver = await w.evaluate(() => chrome.runtime.getManifest().version);
      await new Promise((r) => setTimeout(r, 800));
      const st = await w.evaluate(() => chrome.storage.local.get(null));
      await c.close();
      assertEq(id1, id2, 'same extension ID after update');
      assertEq(ver, newVersion, 'new version loaded');
      assertEq([st.pf_profiles[0].pilgrims[0].idType, st.pf_profiles[0].pilgrims[0].ids.Aadhaar], ['Aadhaar', '0123 4567 8901'], 'profile preserved and converted');
      assertEq([st.pf_settings.autoFill, st.pf_settings.continueMode], [false, 'autoContinue'], 'settings preserved');
      results.push({ name: `Update in place: 0.3.0 → ${newVersion} in the same folder keeps profiles and settings`, kind: 'simulated', ok: true, ms: Date.now() - t0, checks: ['same extension ID', 'profile and Aadhaar text preserved', 'settings preserved'] });
      console.log('PASS  update in place');
    } catch (e) {
      results.push({ name: 'Update in place keeps profiles and settings', kind: 'simulated', ok: false, ms: Date.now() - t0, checks: [], error: e.message });
      console.log('FAIL  update in place\n   ' + e.message);
    }
  }

  const pass = results.filter((r) => r.ok).length;
  const summary = { consoleErrors, browser: 'Chromium ' + browserVersion + ' (headless, Playwright)', ranAt: new Date().toISOString(), passed: pass, failed: results.length - pass, results };
  fs.writeFileSync(path.join(HERE, 'results.json'), JSON.stringify(summary, null, 2));
  console.log(`\n${pass}/${results.length} passed; console errors on simulated pages: ${consoleErrors.length}`);
  consoleErrors.slice(0, 10).forEach((e) => console.log('  console: ' + e));
  process.exit(pass === results.length ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(2); });
