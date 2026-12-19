import json, sys
ver = json.load(open('extension/manifest.json'))['version']
r = json.load(open('tests/results.json'))
L = [f'# TTD Pilgrim Forms {ver} — test results\n',
 f"**{r['passed']} of {r['passed']+r['failed']} tests passed** · {r['browser']} · run {r['ranAt'][:19].replace('T',' ')} UTC · console errors on simulated pages: {len(r['consoleErrors'])}\n",
 '## What was and was not tested live\n',
 '- **Live TTD verification: not done.** This build environment cannot reach ttdevasthanams.ap.gov.in, and the Pilgrim Details step requires your TTD login with an OTP. None of the results below comes from the live site.',
 '- **All results below are simulated.** The real extension was loaded unpacked into Chromium and the simulated pages were served at `https://ttdevasthanams.ap.gov.in/...`, so the manifest match pattern and content scripts ran exactly as they would on the real address.',
 '- The **Sri PAT tests (1–5)** use a page modelled on your screenshot, built with real Material UI. It reproduces the heading, the Darshan Details card with "No. of Tickets", and the five fields in the standard underline style with required asterisks. The dropdowns open their menus in a separate layer, as Material UI does. Two dropdown types are covered: Select menus and Autocomplete. This is a close imitation, but it is not TTD\'s actual code.',
 '- Alt+A: a headless browser cannot press Chrome\'s own shortcut keys. The tests cover the page-level Alt+A handler and the command handler that Chrome calls for the shortcut.',
 '- All pilgrim data is fictional. The Aadhaar-like numbers start with 0 or 1, which no real Aadhaar number does.\n',
 '## Results\n', '| # | Test | Result | Time |', '|---|---|---|---|']
for i, t in enumerate(r['results'], 1):
    L.append(f"| {i} | {t['name']} | {'PASS' if t['ok'] else 'FAIL'} | {t['ms']/1000:.1f}s |")
L.append('\n## Assertions per test\n')
for i, t in enumerate(r['results'], 1):
    L.append(f"### {i}. {t['name']} — {'PASS' if t['ok'] else 'FAIL'}")
    L += [f'- {c}' for c in t['checks']]
    if not t['ok']: L.append(f"- **Error:** {t['error']}")
    L.append('')
open('TEST-RESULTS.md', 'w').write('\n'.join(L))
