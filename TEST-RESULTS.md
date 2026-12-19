# TTD Pilgrim Forms 1.0.10 — test results

**63 of 63 tests passed** · Chromium 158.0.8127.107 (headless, Playwright) · run 2026-12-19 07:25:25 UTC · console errors on simulated pages: 0

## What was and was not tested live

- **Live inspection (19 Dec):** with your permission I opened the real Seva Electronic DIP form in your Chrome. I accepted its instructions, typed a test age and made a test choice, and submitted nothing. What I confirmed:
  - Photo ID Proof starts disabled and unlocks when Age is typed; Photo ID Number unlocks after a proof is chosen.
  - Gender, Photo ID Proof, State and Number of Persons are read-only boxes that open `<li>` lists.
  - A script-generated click on "Aadhaar Card" is ignored; a real click selects it.
  - Chrome's text insertion is accepted (the page's own record of Name changed).
- The "Seva Electronic DIP replica" tests reproduce that form. With 1.0.9 the replica gives the same messages as the live page ("Photo ID Proof choices could not be read", "State is not editable yet"); 1.0.10 fills it completely. Version 1.0.10 itself has not been run on the live page yet.

- **Live TTD verification: not done.** This build environment cannot reach ttdevasthanams.ap.gov.in, and the Pilgrim Details step requires your TTD login with an OTP. None of the results below comes from the live site.
- **All results below are simulated.** The real extension was loaded unpacked into Chromium and the simulated pages were served at `https://ttdevasthanams.ap.gov.in/...`, so the manifest match pattern and content scripts ran exactly as they would on the real address.
- The **Sri PAT tests (1–5)** use a page modelled on your screenshot, built with real Material UI. It reproduces the heading, the Darshan Details card with "No. of Tickets", and the five fields in the standard underline style with required asterisks. The dropdowns open their menus in a separate layer, as Material UI does. Two dropdown types are covered: Select menus and Autocomplete. This is a close imitation, but it is not TTD's actual code.
- Alt+A: a headless browser cannot press Chrome's own shortcut keys. The tests cover the page-level Alt+A handler and the command handler that Chrome calls for the shortcut.
- All pilgrim data is fictional. The Aadhaar-like numbers start with 0 or 1, which no real Aadhaar number does.

## Fill time (measured by the extension, average of 2 runs)

| Simulated page | 1.0.6 | 1.0.7 |
|---|---|---|
| Sri PAT live-style, 1 ticket | 3.8 s | 0.8 s |
| Sri PAT live-style, 3 tickets | 10.9 s | 2.3 s |
| Strict page (real typing needed), 1 ticket | 3.8 s | 0.8 s |
| Strict page + real clicks only, 3 tickets | 19.0 s | 3.6 s |
| Srivari-style, 3 tickets | 11.0 s | 3.5 s |

## Results

| # | Test | Result | Time |
|---|---|---|---|
| 1 | Sri PAT live-style dropdowns (text input + plain list, "Aadhaar Card"), 1 ticket: auto-fill | PASS | 4.0s |
| 2 | Sri PAT live-style dropdowns, 1 ticket: Fill only button | PASS | 5.5s |
| 3 | Sri PAT live-style dropdowns, 3 tickets, Photo Id Number disabled until a proof is chosen | PASS | 5.6s |
| 4 | Sri PAT live-style dropdowns with only Passport offered → row untouched | PASS | 4.2s |
| 5 | Strict Sri PAT page (keeps only real typing): 1 ticket — text values stay after the form redraws | PASS | 5.7s |
| 6 | Strict Sri PAT page, list items accept only real clicks: 3 tickets | PASS | 8.6s |
| 7 | Strict page, "Always real keyboard & mouse": fills, then releases Chrome's debugger | PASS | 4.9s |
| 8 | Strict page with "Page events only": values are dropped (shows why the new methods are needed) | PASS | 3.9s |
| 9 | Real keyboard & mouse refuses non-TTD tabs | PASS | 0.0s |
| 10 | Seva Electronic DIP replica, 1 person: Photo ID Proof locked until Age, read-only State, real clicks only | PASS | 6.9s |
| 11 | Seva Electronic DIP replica, 2 persons from a 3-pilgrim profile, with stray "Auto" badges | PASS | 7.8s |
| 12 | Seva Electronic DIP replica: pilgrim saved with Passport gets Passport (list items need real clicks) | PASS | 7.1s |
| 13 | General Details filled once below the pilgrim rows (1 ticket) | PASS | 6.1s |
| 14 | General Details on the strict page (real typing/clicks needed), 3 tickets | PASS | 10.1s |
| 15 | 2 pilgrims selected on TTD, 3 saved in the profile → first 2 filled | PASS | 7.0s |
| 16 | General Details: a value TTD already filled (different email) is kept | PASS | 6.1s |
| 17 | Profile without General Details: those fields are left empty, rows still fill | PASS | 4.2s |
| 18 | Srivari: per-pilgrim State fields untouched, General Details State filled | PASS | 7.7s |
| 19 | Manage profiles: General Details saved per profile; diagnostics never include them | PASS | 7.7s |
| 20 | Speed: Sri PAT live-style 1 ticket fills in under 2 s, 3 tickets under 5 s | PASS | 5.1s |
| 21 | Memory: a site that needs real clicks is remembered, so the next fill is faster | PASS | 10.1s |
| 22 | Srivari Darshan (different labels, "No. of Persons", Pilgrim 1/2/3 titles, extra Mobile/State fields) 3 tickets | PASS | 5.7s |
| 23 | Srivari Darshan 2 tickets with mixed proofs: pilgrim 1 Aadhaar, pilgrim 2 Passport | PASS | 4.9s |
| 24 | Sri PAT: pilgrim saved with Passport but the form offers only Aadhaar → row untouched | PASS | 4.2s |
| 25 | Manage profiles: Photo ID Proof per pilgrim; switching keeps both numbers | PASS | 1.6s |
| 26 | Sri PAT live-style dropdown hidden by clipping (max-height 0) instead of transparency | PASS | 5.7s |
| 27 | Sri PAT (MUI) 1 ticket: auto-fills on open after the page loads | PASS | 4.4s |
| 28 | Sri PAT (MUI) 1 ticket: Fill only button with auto-fill off | PASS | 3.7s |
| 29 | URL is ignored: Sri PAT form at an address containing payment/profile/login still fills | PASS | 4.2s |
| 30 | Sri PAT (MUI) 3 tickets, one grid per pilgrim, Passport listed first | PASS | 5.7s |
| 31 | Sri PAT (MUI) 3 tickets, all 15 fields in one flat grid | PASS | 5.8s |
| 32 | Sri PAT (MUI Autocomplete dropdowns) 3 tickets, Photo Id Number disabled until a proof is chosen | PASS | 5.7s |
| 33 | 1 ticket: native selects, auto-fill, 5 fields, Continue untouched | PASS | 2.7s |
| 34 | 3 tickets: custom dropdown (Passport first), floating Name label, ID number disabled until Aadhaar — all 15 values | PASS | 6.6s |
| 35 | Unfamiliar route, no service name, no ticket count, step change without URL change | PASS | 8.3s |
| 36 | Delayed rows: 3 tickets rendered one by one (900 ms apart) | PASS | 9.0s |
| 37 | react-select-style dropdowns; Photo ID Number appears only after choosing Aadhaar | PASS | 4.4s |
| 38 | Table layout: column headers only, no field labels | PASS | 4.0s |
| 39 | Aadhaar option text variants ("PASSPORT", "aadhar card") | PASS | 6.6s |
| 40 | Profile size mismatch: 3 tickets, profile with 2 pilgrims → pause, nothing filled | PASS | 2.2s |
| 41 | Mismatch resolved by choosing the right profile in the popup | PASS | 8.8s |
| 42 | Existing passport data in row 2 → row 2 untouched, rows 1 and 3 filled | PASS | 5.2s |
| 43 | Per-pilgrim proof: row 2 saved with Passport gets Passport; row 3 with an invalid Aadhaar is left untouched | PASS | 5.2s |
| 44 | Aadhaar not offered (only Passport) → rows untouched, no substitution | PASS | 2.8s |
| 45 | Form re-renders (new DOM nodes) after row 1 is filled | PASS | 6.6s |
| 46 | Manual edit is preserved when the form re-renders, and by a later Fill | PASS | 10.6s |
| 47 | Fill & Auto Continue (popup) clicks Continue only after all rows verify | PASS | 6.0s |
| 48 | Auto Continue pauses at CAPTCHA | PASS | 6.6s |
| 49 | Auto Continue pauses at an unchecked declaration | PASS | 4.0s |
| 50 | Auto Continue setting with auto-fill advances on a clean form | PASS | 2.2s |
| 51 | Alt+A (page key press) fills with auto-fill off | PASS | 7.3s |
| 52 | Alt+A command handler (service worker path) fills the active TTD tab | PASS | 4.3s |
| 53 | No access on another domain (example.org): no script, nothing filled, Alt+A ignored | PASS | 4.1s |
| 54 | Leaves account profile page untouched at a pilgrim-details URL (auto and manual) | PASS | 2.2s |
| 55 | Leaves login page untouched at a pilgrim-details URL (auto and manual) | PASS | 2.2s |
| 56 | Leaves payment page untouched at a pilgrim-details URL (auto and manual) | PASS | 2.3s |
| 57 | Copy diagnostics: field types and counts, no personal data or query string | PASS | 6.7s |
| 58 | Import parsers: CSV, TXT (tab, no header), XLSX; validation errors by row | PASS | 0.2s |
| 59 | Profile manager: import CSV via file picker, reorder, count shown, used by fill | PASS | 7.1s |
| 60 | Storage migration from an earlier version keeps legacy data | PASS | 0.0s |
| 61 | Popup connects a TTD tab that has no running script, using the base URL only | PASS | 3.6s |
| 62 | TTD tab opened before the extension was reloaded: popup shows Detected and Fill only works | PASS | 6.9s |
| 63 | Update in place: 0.3.0 → 1.0.10 in the same folder keeps profiles and settings | PASS | 4.9s |

## Assertions per test

### 1. Sri PAT live-style dropdowns (text input + plain list, "Aadhaar Card"), 1 ticket: auto-fill — PASS
- row 1: name, age, gender, Photo ID Proof = "Aadhaar Card", 12-digit number

### 2. Sri PAT live-style dropdowns, 1 ticket: Fill only button — PASS
- popup: Rows recognised 1 · profile has 1

### 3. Sri PAT live-style dropdowns, 3 tickets, Photo Id Number disabled until a proof is chosen — PASS
- 15 values correct; 3 separate "Aadhaar Card" selections; 3 distinct numbers

### 4. Sri PAT live-style dropdowns with only Passport offered → row untouched — PASS
- Passport never chosen; row left untouched

### 5. Strict Sri PAT page (keeps only real typing): 1 ticket — text values stay after the form redraws — PASS
- page recorded all 5 values (it ignores script-generated typing)

### 6. Strict Sri PAT page, list items accept only real clicks: 3 tickets — PASS
- 15 values recorded by the page; dropdown choices made with real clicks

### 7. Strict page, "Always real keyboard & mouse": fills, then releases Chrome's debugger — PASS
- all 5 values typed/clicked with real input; debugger released right after

### 8. Strict page with "Page events only": values are dropped (shows why the new methods are needed) — PASS
- page-events typing is rejected and reported: Filled 0 of 1 row(s); review the rows listed below in 0.6 s. / Row 1 — Photo ID Number: the page shows "Photo Id Number cannot be empty".

### 9. Real keyboard & mouse refuses non-TTD tabs — PASS
- debugger input only for https://ttdevasthanams.ap.gov.in tabs

### 10. Seva Electronic DIP replica, 1 person: Photo ID Proof locked until Age, read-only State, real clicks only — PASS
- Name, Age, Gender filled first; Photo ID Proof unlocked and set to "Aadhaar Card"; number entered; State picked from read-only list; page enabled Continue (not clicked)

### 11. Seva Electronic DIP replica, 2 persons from a 3-pilgrim profile, with stray "Auto" badges — PASS
- rows 1–2 = saved pilgrims 1–2; badges did not confuse the dropdown handling

### 12. Seva Electronic DIP replica: pilgrim saved with Passport gets Passport (list items need real clicks) — PASS
- Photo ID Proof = Passport, number K1234567

### 13. General Details filled once below the pilgrim rows (1 ticket) — PASS
- Email, Country (dropdown), State, City, Pincode filled once; popup: 5 field(s) on page · 5 saved

### 14. General Details on the strict page (real typing/clicks needed), 3 tickets — PASS
- 15 pilgrim values + 5 general details recorded by a page that accepts only real input

### 15. 2 pilgrims selected on TTD, 3 saved in the profile → first 2 filled — PASS
- rows 1–2 = saved pilgrims 1–2; pilgrim 3 not used; popup: 2 · profile has 3 (first 2 used)

### 16. General Details: a value TTD already filled (different email) is kept — PASS
- existing email kept; Country/State/City/Pincode filled

### 17. Profile without General Details: those fields are left empty, rows still fill — PASS
- general details untouched; no warnings

### 18. Srivari: per-pilgrim State fields untouched, General Details State filled — PASS
- row-level State and Mobile untouched; General Details all 5 filled

### 19. Manage profiles: General Details saved per profile; diagnostics never include them — PASS
- saved per profile with validation; diagnostics show field types only

### 20. Speed: Sri PAT live-style 1 ticket fills in under 2 s, 3 tickets under 5 s — PASS
- 1 ticket(s): 0.83 s — banner: "Filled and verified 1 of 1 row(s) in 0.8 s."
- 3 ticket(s): 2.27 s — banner: "Filled and verified 3 of 3 row(s) in 2.3 s."

### 21. Memory: a site that needs real clicks is remembered, so the next fill is faster — PASS
- first fill 3.78 s, second fill 3.34 s; remembered: dropdowns need real clicks

### 22. Srivari Darshan (different labels, "No. of Persons", Pilgrim 1/2/3 titles, extra Mobile/State fields) 3 tickets — PASS
- 15 pilgrim values correct; Mobile Number and State left untouched
- popup: service "Srivari Darshan", tickets 3 (from "No. of Persons"), 3 rows

### 23. Srivari Darshan 2 tickets with mixed proofs: pilgrim 1 Aadhaar, pilgrim 2 Passport — PASS
- row 1: Aadhaar Card + 12 digits; row 2: Passport + passport number

### 24. Sri PAT: pilgrim saved with Passport but the form offers only Aadhaar → row untouched — PASS
- Aadhaar not substituted; row untouched

### 25. Manage profiles: Photo ID Proof per pilgrim; switching keeps both numbers — PASS
- Photo ID Proof dropdown (Aadhaar, Passport); each proof keeps its own number when switching

### 26. Sri PAT live-style dropdown hidden by clipping (max-height 0) instead of transparency — PASS
- 15 values correct

### 27. Sri PAT (MUI) 1 ticket: auto-fills on open after the page loads — PASS
- row 1 name = "Sita Ramaiah"
- row 1 age = "68"
- row 1 gender = "Female"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 000011112222
- popup: {"ttd":"Detected","form":"Found","service":"Special Entry Darshan (Sri PAT)","tickets":"1","rows":"1 · profile has 1"}
- Continue not clicked

### 28. Sri PAT (MUI) 1 ticket: Fill only button with auto-fill off — PASS
- row 1 name = "Sita Ramaiah"
- row 1 age = "68"
- row 1 gender = "Female"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 000011112222

### 29. URL is ignored: Sri PAT form at an address containing payment/profile/login still fills — PASS
- row 1 name = "Sita Ramaiah"
- row 1 age = "68"
- row 1 gender = "Female"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 000011112222
- address words had no effect; detection used visible fields only

### 30. Sri PAT (MUI) 3 tickets, one grid per pilgrim, Passport listed first — PASS
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610

### 31. Sri PAT (MUI) 3 tickets, all 15 fields in one flat grid — PASS
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610
- ticket count 3 read from column layout

### 32. Sri PAT (MUI Autocomplete dropdowns) 3 tickets, Photo Id Number disabled until a proof is chosen — PASS
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610

### 33. 1 ticket: native selects, auto-fill, 5 fields, Continue untouched — PASS
- row 1 name = "Sita Ramaiah"
- row 1 age = "68"
- row 1 gender = "Female"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 000011112222
- Continue not clicked

### 34. 3 tickets: custom dropdown (Passport first), floating Name label, ID number disabled until Aadhaar — all 15 values — PASS
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610
- 3 separate Aadhaar selections; 3 distinct numbers; leading zeros kept
- Continue not clicked

### 35. Unfamiliar route, no service name, no ticket count, step change without URL change — PASS
- URL did not change between steps
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610

### 36. Delayed rows: 3 tickets rendered one by one (900 ms apart) — PASS
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610

### 37. react-select-style dropdowns; Photo ID Number appears only after choosing Aadhaar — PASS
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610

### 38. Table layout: column headers only, no field labels — PASS
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610

### 39. Aadhaar option text variants ("PASSPORT", "aadhar card") — PASS
- selected "aadhar card" in all 3 rows

### 40. Profile size mismatch: 3 tickets, profile with 2 pilgrims → pause, nothing filled — PASS
- message: Paused: tickets 3, pilgrim rows 3, profile "Couple" has 2 pilgrim(s). Select a profile with at least 3 pilgrim(s), then press Fill.
- no row filled

### 41. Mismatch resolved by choosing the right profile in the popup — PASS
- popup lists: Couple (2 pilgrims), Family (3 pilgrims)
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610

### 42. Existing passport data in row 2 → row 2 untouched, rows 1 and 3 filled — PASS
- row 2 kept Passport and its number; rows 1 & 3 filled
- row 2 outlined for review

### 43. Per-pilgrim proof: row 2 saved with Passport gets Passport; row 3 with an invalid Aadhaar is left untouched — PASS
- row 1 Aadhaar; row 2 Passport with its own number; row 3 untouched with reason

### 44. Aadhaar not offered (only Passport) → rows untouched, no substitution — PASS
- all 3 rows untouched; Passport never chosen

### 45. Form re-renders (new DOM nodes) after row 1 is filled — PASS
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610
- form re-mounted during fill

### 46. Manual edit is preserved when the form re-renders, and by a later Fill — PASS
- row 2 Age stays 52 after re-render
- Fill only reports: Row 2 — Age edited manually. Your edit was kept

### 47. Fill & Auto Continue (popup) clicks Continue only after all rows verify — PASS
- popup status: {"ttd":"Detected","form":"Found","service":"Special Entry Darshan","tickets":"3","rows":"3 · profile has 3"}
- Continue clicked after verification

### 48. Auto Continue pauses at CAPTCHA — PASS
- filled, Continue not clicked (CAPTCHA)
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610

### 49. Auto Continue pauses at an unchecked declaration — PASS
- Continue not clicked (declaration)

### 50. Auto Continue setting with auto-fill advances on a clean form — PASS
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610
- Continue clicked once all 15 fields verified

### 51. Alt+A (page key press) fills with auto-fill off — PASS
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610

### 52. Alt+A command handler (service worker path) fills the active TTD tab — PASS
- registered command "fill-form", suggested shortcut: Alt+A
- row 1 name = "Ravi Kumar"
- row 1 age = "45"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 012345678901
- row 2 name = "Lakshmi Devi"
- row 2 age = "41"
- row 2 gender = "Female"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 098765432109
- row 3 name = "Arjun Rao"
- row 3 age = "17"
- row 3 gender = "Male"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 102938475610

### 53. No access on another domain (example.org): no script, nothing filled, Alt+A ignored — PASS
- content script not injected; command not delivered; permissions = storage + scripting, host access only https://ttdevasthanams.ap.gov.in/*

### 54. Leaves account profile page untouched at a pilgrim-details URL (auto and manual) — PASS
- Not filling: this looks like a page heading indicates a non-booking page.

### 55. Leaves login page untouched at a pilgrim-details URL (auto and manual) — PASS
- Not filling: this looks like a login page, OTP page, page heading indicates a non-booking page.

### 56. Leaves payment page untouched at a pilgrim-details URL (auto and manual) — PASS
- Not filling: this looks like a payment page, page heading indicates a non-booking page.

### 57. Copy diagnostics: field types and counts, no personal data or query string — PASS
- 3 rows, field kinds and label sources present; no names, ID numbers, query params, HTML or profile name

### 58. Import parsers: CSV, TXT (tab, no header), XLSX; validation errors by row — PASS
- CSV: 3 pilgrims, leading zeros kept; TXT tab-separated without header: 2 pilgrims
- errors by row: 5 messages; quoted comma field parsed
- Photo ID Proof + ID Number columns: Aadhaar and Passport rows imported; other proofs rejected by row
- XLSX: text cell kept; numeric cell that lost its leading zero rejected at row 3 with advice

### 59. Profile manager: import CSV via file picker, reorder, count shown, used by fill — PASS
- profile list shows: family ACTIVE 3
- reordered and saved: 3,1,2
- row 1 name = "Arjun Rao"
- row 1 age = "17"
- row 1 gender = "Male"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 102938475610
- row 2 name = "Ravi Kumar"
- row 2 age = "45"
- row 2 gender = "Male"
- row 2 idType = "Aadhaar"
- row 2 idNumber = 012345678901
- row 3 name = "Lakshmi Devi"
- row 3 age = "41"
- row 3 gender = "Female"
- row 3 idType = "Aadhaar"
- row 3 idNumber = 098765432109
- rows follow the saved order

### 60. Storage migration from an earlier version keeps legacy data — PASS
- legacy keys untouched; profile converted; a passport-only pilgrim becomes Photo ID Proof = Passport

### 61. Popup connects a TTD tab that has no running script, using the base URL only — PASS
- popup injected the script on demand and shows Detected
- row 1 name = "Sita Ramaiah"
- row 1 age = "68"
- row 1 gender = "Female"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 000011112222
- base URL check: any path/query on https://ttdevasthanams.ap.gov.in accepted; look-alike hosts rejected

### 62. TTD tab opened before the extension was reloaded: popup shows Detected and Fill only works — PASS
- extension reloaded from chrome://extensions with the TTD tab left open
- after extension reload, the already-open tab is connected: {"ttd":"Detected","form":"Found","service":"Special Entry Darshan (Sri PAT)","tickets":"1","rows":"1 · profile has 1"}
- row 1 name = "Sita Ramaiah"
- row 1 age = "68"
- row 1 gender = "Female"
- row 1 idType = "Aadhaar"
- row 1 idNumber = 000011112222
- one live copy of the script (no duplicate banner)

### 63. Update in place: 0.3.0 → 1.0.10 in the same folder keeps profiles and settings — PASS
- same extension ID
- profile and Aadhaar text preserved
- settings preserved
