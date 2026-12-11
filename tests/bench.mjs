/* Fill-time benchmark: measures the extension's own fill duration (result.ms). */
const { chromium } = await import('playwright').catch(() => import('/opt/npm-tools/node_modules/playwright/index.mjs'));
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
const HERE = path.dirname(new URL(import.meta.url).pathname);
const EXT = path.resolve(HERE, '../extension');
const MUI = fs.readFileSync(path.join(HERE, 'mock-mui/app.bundle.js'), 'utf8');
const P3 = [
  { name: 'Ravi Kumar', age: '45', gender: 'Male', aadhaar: '0123 4567 8901' },
  { name: 'Lakshmi Devi', age: '41', gender: 'Female', aadhaar: '0987 6543 2109' },
  { name: 'Arjun Rao', age: '17', gender: 'Male', aadhaar: '1029 3847 5610' }];
const base = { mui: true, loadDelayMs: 0, dropdown: 'ttd', ddAlwaysRendered: true, idOptions: ['Aadhaar Card', 'Passport'] };
const cases = [
  ['Sri PAT live-style, 1 ticket', { ...base, tickets: 1 }],
  ['Sri PAT live-style, 3 tickets', { ...base, tickets: 3 }],
  ['Strict page (real typing needed), 1 ticket', { ...base, tickets: 1, strict: true }],
  ['Strict page + real clicks only, 3 tickets', { ...base, tickets: 3, strict: true, strictClicks: true }],
  ['Srivari-style, 3 tickets', { ...base, tickets: 3, title: 'Srivari Darshan', rowTitles: true, extraFields: true, labels: { name: 'Pilgrim Name', idType: 'ID Proof Type', idNumber: 'ID Proof Number' } }],
];
const runs = parseInt(process.argv[2] || '2', 10);
const c = await chromium.launchPersistentContext(fs.mkdtempSync(path.join(os.tmpdir(), 'pf-bench-')), { channel: 'chromium', headless: true, viewport: { width: 1280, height: 900 }, args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`] });
let cfgNow = {};
await c.route(/^https?:\/\//, (r) => { const u = new URL(r.request().url()); if (u.hostname !== 'ttdevasthanams.ap.gov.in') return r.abort();
  if (u.pathname.endsWith('.js')) return r.fulfill({ contentType: 'application/javascript', body: MUI });
  return r.fulfill({ contentType: 'text/html', body: `<!doctype html><html><body><div id=root></div><script>window.__CFG=${JSON.stringify(cfgNow)}</script><script src="/m.js"></script></body></html>` }); });
let w = c.serviceWorkers()[0]; if (!w) w = await c.waitForEvent('serviceworker');
for (let k = 0; k < 50; k++) { if (await w.evaluate(async () => !!(await chrome.storage.local.get('pf_schema')).pf_schema)) break; await new Promise((r) => setTimeout(r, 100)); }
await new Promise((r) => setTimeout(r, 500));
for (const p of c.pages()) if (p.url().startsWith('chrome-extension')) await p.close();
const extId = new URL(w.url()).host;
const out = [];
for (const [label, cfg] of cases) {
  const times = [];
  for (let k = 0; k < runs; k++) {
    const pil = P3.slice(0, cfg.tickets);
    await w.evaluate(async (pil) => { await chrome.storage.local.set({ pf_profiles: [{ id: 'a', name: 'B', pilgrims: pil }], pf_activeProfileId: 'a', pf_settings: { autoFill: false, continueMode: 'fillOnly', showBanner: true, inputMethod: 'auto' } }); }, pil);
    cfgNow = cfg;
    const page = await c.newPage(); await page.goto('https://ttdevasthanams.ap.gov.in/x'); await page.waitForTimeout(800);
    await page.bringToFront();
    const tabId = await w.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0].id);
    const res = await w.evaluate(async (tabId) => chrome.tabs.sendMessage(tabId, { type: 'PF_FILL', trigger: 'button' }), tabId);
    const ok = /Filled and verified/.test(res.messages[0]);
    times.push({ ms: res.ms, ok, scans: res.perf && res.perf.scans, scanMs: res.perf && res.perf.scanMs });
    await page.close();
  }
  out.push({ label, runs: times });
  console.log(label.padEnd(46), times.map((t) => `${t.ok ? '' : 'FAILED '}${(t.ms / 1000).toFixed(2)}s (scans ${t.scans}, ${t.scanMs}ms)`).join('  |  '));
}
fs.writeFileSync(path.join(HERE, process.argv[3] || 'bench.json'), JSON.stringify(out, null, 2));
await c.close();
