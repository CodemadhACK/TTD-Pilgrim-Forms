/* Benchmark for TTD Pilgrim Forms: fill time measured by the extension itself (result.ms),
 * on simulated TTD pages in Chromium. Run 1 starts with no learned memory (cold); runs 2-3 warm. */
const { chromium } = await import('playwright').catch(() => import('/opt/npm-tools/node_modules/playwright/index.mjs'));
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const EXT = process.env.PF_EXT || path.resolve(HERE, '../extension');
const MUI = fs.readFileSync(path.join(HERE, 'mock-mui/app.bundle.js'), 'utf8');
const DIP = fs.readFileSync(path.join(HERE, 'mock-dip/app.bundle.js'), 'utf8');
const P = [
  { name: 'Ravi Kumar', age: '45', gender: 'Male', aadhaar: '0123 4567 8901' },
  { name: 'Lakshmi Devi', age: '41', gender: 'Female', aadhaar: '0987 6543 2109' },
  { name: 'Arjun Rao', age: '17', gender: 'Male', aadhaar: '1029 3847 5610' },
  { name: 'Meera Nair', age: '34', gender: 'Female', aadhaar: '1111 2222 3333' },
  { name: 'Suresh Babu', age: '62', gender: 'Male', aadhaar: '0444 5555 6666' },
  { name: 'Kamala Rani', age: '58', gender: 'Female', aadhaar: '1777 8888 9999' }];
const GEN = { email: 'family@example.com', country: 'India', state: 'Andhra Pradesh', city: 'Tirupati', pincode: '517501' };
const live = { mui: true, loadDelayMs: 0, dropdown: 'ttd', ddAlwaysRendered: true, idOptions: ['Aadhaar Card', 'Passport'] };
const cases = [
  ['Sri PAT (live-style), 1 ticket', { ...live, tickets: 1 }, 1, false],
  ['Sri PAT (live-style), 3 tickets', { ...live, tickets: 3 }, 3, false],
  ['Sri PAT (live-style), 6 tickets', { ...live, tickets: 6 }, 6, false],
  ['Sri PAT + General Details, 3 tickets', { ...live, tickets: 3, general: true }, 3, true],
  ['Strict page (real input needed), 1 ticket', { ...live, tickets: 1, strict: true, strictClicks: true }, 1, false],
  ['Strict page (real input needed), 3 tickets', { ...live, tickets: 3, strict: true, strictClicks: true }, 3, false],
  ['Srivari-style, 3 tickets', { ...live, tickets: 3, title: 'Srivari Darshan', rowTitles: true, extraFields: true, labels: { name: 'Pilgrim Name', idType: 'ID Proof Type', idNumber: 'ID Proof Number' } }, 3, false],
  ['Seva Electronic DIP replica + General, 1 person', { dip: true, persons: 1 }, 1, true],
  ['Seva Electronic DIP replica + General, 2 persons', { dip: true, persons: 2 }, 2, true],
];
const runs = parseInt(process.argv[2] || '3', 10);
const c = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-b2-')), { channel: 'chromium', headless: true, viewport: { width: 1366, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let cfgNow = {};
await c.route(/^https?:\/\//, (r) => { const u = new URL(r.request().url()); if (u.hostname !== 'ttdevasthanams.ap.gov.in') return r.abort();
  if (u.pathname.endsWith('.js')) return r.fulfill({ contentType: 'application/javascript', body: cfgNow.dip ? DIP : MUI });
  return r.fulfill({ contentType: 'text/html', body: `<!doctype html><html><body><div id=root></div><script>window.__CFG=${JSON.stringify(cfgNow)}</script><script src="/m.js"></script></body></html>` }); });
let w = c.serviceWorkers()[0]; if (!w) w = await c.waitForEvent('serviceworker');
for (let k = 0; k < 50; k++) { if (await w.evaluate(async () => !!(await chrome.storage.local.get('pf_schema')).pf_schema)) break; await new Promise((r) => setTimeout(r, 100)); }
await new Promise((r) => setTimeout(r, 600));
for (const p of c.pages()) if (p.url().startsWith('chrome-extension')) await p.close();
const out = [];
for (const [label, cfg, n, withGen] of cases) {
  await w.evaluate(() => chrome.storage.local.remove('pf_learned'));
  const times = [];
  for (let k = 0; k < runs; k++) {
    await w.evaluate(async ([pil, gen]) => { await chrome.storage.local.set({ pf_profiles: [{ id: 'a', name: 'B', pilgrims: pil, general: gen }], pf_activeProfileId: 'a', pf_settings: { autoFill: false, continueMode: 'fillOnly', showBanner: true, inputMethod: 'auto' } }); }, [P.slice(0, n), withGen ? GEN : undefined]);
    cfgNow = cfg;
    const page = await c.newPage(); await page.goto('https://ttdevasthanams.ap.gov.in/booking'); await page.waitForTimeout(900);
    await page.bringToFront();
    const tabId = await w.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id);
    const res = await w.evaluate(async (tabId) => chrome.tabs.sendMessage(tabId, { type: 'PF_FILL', trigger: 'button' }), tabId);
    const store = await page.evaluate(() => JSON.parse(JSON.stringify(window.__store)));
    const ok = /Filled and verified/.test(res.messages[0]) && store.rows.slice(0, n).every((r) => r.name && r.idType && r.idNumber) && (!withGen || Object.values(store.general).every(Boolean));
    times.push({ ms: res.ms, ok, scans: res.perf && res.perf.scans, scanMs: res.perf && res.perf.scanMs });
    await page.close();
  }
  const fields = n * 5 + (withGen ? 5 : 0);
  out.push({ label, fields, runs: times });
  console.log(label.padEnd(50), times.map((t) => `${t.ok ? '' : 'FAILED '}${(t.ms / 1000).toFixed(2)}s`).join(' | '), ` scans ${times.map((t) => t.scans).join('/')}`);
}
fs.writeFileSync(path.join(HERE, process.argv[3] || 'bench-1.0.10.json'), JSON.stringify(out, null, 2));
await c.close();
