/* Pilgrim Forms — service worker: storage migration, connecting open TTD tabs, Alt+A. */
importScripts('lib/common.js');

async function connectOpenTtdTabs() {
  // Tabs opened before the extension was installed, updated or reloaded have no
  // content script yet. Connect every open TTD tab (base URL match only).
  let tabs = [];
  try { tabs = await chrome.tabs.query({ url: PF.TTD_ORIGIN + '/*' }); } catch (e) { return 0; }
  const files = chrome.runtime.getManifest().content_scripts[0].js;
  let n = 0;
  for (const t of tabs) {
    if (!PF.isTtdUrl(t.url)) continue;
    try { await chrome.scripting.executeScript({ target: { tabId: t.id }, files }); n++; } catch (e) { /* tab not ready; the popup retries */ }
  }
  return n;
}
self.PF_connectOpenTtdTabs = connectOpenTtdTabs; // exposed for automated tests

chrome.runtime.onInstalled.addListener(async (details) => {
  // Loading normalises the schema and migrates older data. Existing data is never cleared.
  try { await PF.loadState(); } catch (e) { console.warn('Pilgrim Forms: state load failed', e); }
  await connectOpenTtdTabs();
  if (details.reason === 'install') {
    const s = await PF.loadState();
    if (!s.profiles.length) chrome.runtime.openOptionsPage();
  }
});

async function handleCommand(command) {
  if (command !== 'fill-form') return { sent: false };
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (!tab || tab.id === undefined) return { sent: false };
  const r = await PF.sendToTtdTab(tab.id, { type: 'PF_FILL', trigger: 'shortcut' });
  return { sent: r.ok, res: r.res };
}
self.PF_handleCommand = handleCommand; // exposed for automated tests
chrome.commands.onCommand.addListener((command) => { handleCommand(command); });

/* ------------------------------------------------------------------ */
/* Real keyboard & mouse (Chrome debugger), TTD tabs only.            */
/* Pages see this input exactly as if a person typed and clicked.     */
/* Chrome shows "Pilgrim Forms started debugging this browser" while  */
/* attached; we attach for one fill and detach right after.           */
/* ------------------------------------------------------------------ */
const realTabs = new Map(); // tabId -> idle timer
function realBump(tabId) {
  clearTimeout(realTabs.get(tabId));
  realTabs.set(tabId, setTimeout(() => realDetach(tabId), 20000));
}
async function realDetach(tabId) {
  clearTimeout(realTabs.get(tabId));
  realTabs.delete(tabId);
  try { await chrome.debugger.detach({ tabId }); } catch (e) { /* already detached */ }
}
chrome.debugger.onDetach.addListener((src) => { if (src.tabId !== undefined) { clearTimeout(realTabs.get(src.tabId)); realTabs.delete(src.tabId); } });

const KEYS = {
  Backspace: { code: 'Backspace', vk: 8 }, Tab: { code: 'Tab', vk: 9 }, Enter: { code: 'Enter', vk: 13, text: '\r' },
  Escape: { code: 'Escape', vk: 27 }, ArrowDown: { code: 'ArrowDown', vk: 40 }, ArrowUp: { code: 'ArrowUp', vk: 38 }, Delete: { code: 'Delete', vk: 46 },
};
const cdp = (tabId, method, params) => chrome.debugger.sendCommand({ tabId }, method, params || {});
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function realKey(tabId, key, modifiers, commands) {
  const k = KEYS[key];
  await cdp(tabId, 'Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: modifiers || 0, text: k.text, commands });
  await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key, code: k.code, windowsVirtualKeyCode: k.vk, nativeVirtualKeyCode: k.vk, modifiers: modifiers || 0 });
}
async function realChar(tabId, ch) {
  const up = ch.toUpperCase();
  const letter = /[A-Z]/.test(up) && up !== ch.toLowerCase();
  const digit = /[0-9]/.test(ch);
  const vk = letter || digit ? up.charCodeAt(0) : ch === ' ' ? 32 : 0;
  const code = letter ? 'Key' + up : digit ? 'Digit' + ch : ch === ' ' ? 'Space' : '';
  const modifiers = letter && ch === up ? 8 : 0; // Shift for capitals
  await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyDown', key: ch, code, text: ch, unmodifiedText: ch, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
  await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: ch, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers });
}

async function runReal(tab, ops) {
  const tabId = tab.id;
  if (!PF.isTtdUrl(tab.url)) throw new Error('not a TTD tab');
  for (const op of ops) {
    if (op.op === 'end') { await realDetach(tabId); continue; }
    if (!realTabs.has(tabId)) {
      await chrome.debugger.attach({ tabId }, '1.3');
      realBump(tabId);
      return { ok: true, attachedNow: true, remaining: ops.slice(ops.indexOf(op)) }; // page re-measures after Chrome's bar appears
    }
    realBump(tabId);
    if (op.op === 'click') {
      await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseMoved', x: op.x, y: op.y });
      await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mousePressed', x: op.x, y: op.y, button: 'left', buttons: 1, clickCount: 1 });
      await pause(30);
      await cdp(tabId, 'Input.dispatchMouseEvent', { type: 'mouseReleased', x: op.x, y: op.y, button: 'left', buttons: 0, clickCount: 1 });
    } else if (op.op === 'clear') {
      const mod = /Mac/i.test(navigator.platform || navigator.userAgent) ? 4 : 2; // Cmd on Mac, Ctrl elsewhere
      await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'rawKeyDown', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: mod, commands: ['selectAll'] });
      await cdp(tabId, 'Input.dispatchKeyEvent', { type: 'keyUp', key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65, nativeVirtualKeyCode: 65, modifiers: mod });
      await realKey(tabId, 'Backspace');
    } else if (op.op === 'type') {
      for (const ch of String(op.text)) { await realChar(tabId, ch); await pause(12); }
    } else if (op.op === 'key') {
      await realKey(tabId, op.key);
    }
  }
  return { ok: true };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || msg.type !== 'PF_REAL' || !sender.tab) return false;
  runReal(sender.tab, msg.ops || []).then(sendResponse, (e) => sendResponse({ ok: false, error: String((e && e.message) || e) }));
  return true;
});
self.PF_runReal = runReal; // exposed for automated tests
