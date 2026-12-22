# TTD Pilgrim Forms 1.0.11

By Gowtham Pulivendula.

TTD Pilgrim Forms is a Chrome extension (Manifest V3) that fills the TTD **Pilgrim Details** form on any booking that asks for it (Special Entry Darshan / Sri PAT, Srivari darshan and seva, and others). It puts one saved pilgrim in each row, in the order you saved them. In every row it selects that pilgrim's own **Photo ID Proof** (Aadhaar or Passport, chosen per pilgrim in Manage profiles) and enters that pilgrim's own number.

- It runs only on `https://ttdevasthanams.ap.gov.in/*` (the base address; any page, path or query on that site). It asks for `storage`, `scripting`, site access to TTD only, and `debugger` (for real keyboard and mouse input, which it only uses on TTD tabs; see below).
- Your profiles never leave the browser; they are kept in Chrome's local extension storage.
- By default it fills the form and leaves **Continue** for you to click.

## Install (first time)

1. Unzip `TTD-Pilgrim-Forms-1.0.11.zip` into a folder you will keep, for example `Documents/TTD Pilgrim Forms`. Chrome loads the extension from this folder, so don't delete it.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the unzipped folder (the one that contains `manifest.json`).
4. Pin the extension from the puzzle-piece menu. The profile page opens on first install.

## Update an existing version (keeps profiles and settings)

Chrome keeps an unpacked extension's saved data only if the extension is reloaded **from the same folder**.

1. Optional, but recommended: export a backup first. Versions 1.0 and later have **Export backup** on the profile page.
2. Find the folder your current version was loaded from (the path is shown on its card in `chrome://extensions`).
3. Replace the files in that folder with the contents of the new ZIP. Keep the same folder.
4. In `chrome://extensions`, click the **reload** icon on the TTD Pilgrim Forms card. Don't click Remove: removing an extension deletes its data.

When it loads, the new version converts profiles saved by an earlier version (such as 0.3) and leaves the original storage keys untouched. If you load the new version from a *different* folder, Chrome treats it as a new extension and it starts empty. In that case, use **Restore backup**.

## Use

1. Open **Manage profiles** from the popup. Create a profile (for example "Family") and add pilgrims in the order you want them on the form, or import a file. For each pilgrim choose **Photo ID Proof** (Aadhaar or Passport) and enter the number. Each pilgrim keeps both numbers, so switching the proof back and forth loses neither.
2. In the popup, choose the profile whose pilgrim count matches the number of tickets.
3. Book on TTD as usual. When Pilgrim Details opens, the extension fills every row automatically. You can also fill on demand:
   - **Fill only** in the popup, or press **Alt+A** on the TTD page.
   - **Fill & Auto Continue** in the popup fills every row, verifies every field, and then clicks Continue. It stops at conflicts, OTP, CAPTCHA, unchecked declarations, final submission and payment.
4. Read the banner at the bottom right of the page, or the popup's **Last result**. Problems are reported by row, for example `Row 2 — Photo ID Proof did not stay selected.`

All three triggers (automatic, button and Alt+A) use the same detection and fill code. The automatic trigger also requires the page to mention pilgrims, devotees or the ticket count. This prevents it from firing on account pages.

### Rules the filler follows

- Row *n* gets saved pilgrim *n*. If the profile has more pilgrims than the page has rows (for example 2 tickets from a 3-pilgrim profile), the first pilgrims are used, in saved order. The page's pilgrim rows decide how many pilgrims are filled: one ticket can cover two people (Kalyanam and other couple sevas), so 1 ticket with 2 rows fills both rows. Nothing is filled when the profile has fewer pilgrims than rows, or when fewer rows appear than the ticket count. The banner then shows all three numbers, so you can pick the right profile.
- **General Details** (Email Address, Country, State, City, Pincode) is filled once per booking, in the section below the pilgrim rows. Save it per profile in Manage profiles and leave any box empty to skip it. A value the page already shows (for example your account email) is kept. Fields of the same name inside a pilgrim row are never used.
- Photo ID Proof is the pilgrim's saved proof. For Aadhaar it accepts "Aadhaar", "Aadhar", "Aadhaar Card" and "Aadhar Card"; for Passport, "Passport". Capitalisation and position in the list don't matter. If the saved proof isn't offered, the row is left untouched; the other proof is never substituted.
- Before it changes anything, it checks the row. If the row already holds different details (such as Passport, a different number, or your own edit), the row is left untouched and outlined in red for review.
- It selects the proof first and checks that the selection stays. It then waits for that row's Photo ID Number field to become enabled and enters the number.
- Numbers are stored and filled as text, so leading zeros are kept. An Aadhaar number must have exactly 12 digits once spaces are removed. A passport number must have 6 to 15 letters or digits; it's filled in capitals.
- If you edit a filled field yourself and TTD re-renders the form, your edit is kept.

## How values are typed (Typing method)

Some pages only accept values from a real person. The live Sri PAT page showed this: values typed by the extension disappeared ("Name did not keep the filled value"), and "Name cannot be empty" stayed under the field. **Automatic** (the default) handles this in three steps:

1. It types with Chrome's own text-insertion command, which the page receives as real typing. Dropdown choices are clicked normally.
2. It checks each field: is the value still there, and is the page showing no error under it (such as "… cannot be empty")?
3. Anything that didn't stick is retyped or re-clicked with **real keyboard and mouse** through Chrome's debugger. The page can't tell this from a person. Chrome shows "TTD Pilgrim Forms started debugging this browser" until the fill finishes, then the bar goes away. Don't click Cancel on it while filling.

After each row, and again at the end, it waits a moment and re-enters anything the page dropped. Real input only ever runs on `https://ttdevasthanams.ap.gov.in` tabs; the background refuses any other tab.

Other choices in the popup and Manage profiles: **Always real keyboard & mouse**, or **Page events only** (fastest, but strict pages drop the values).

## Changes in 1.0.11

- **Couple sevas (Kalyanam and similar):** the page can show "No. of Tickets 01" with two pilgrim rows. The extension used to pause on that mismatch; now the rows decide how many pilgrims are filled. The ticket count is only used to wait until at least that many rows have appeared. It still pauses when fewer rows appear than tickets, or when the profile has fewer pilgrims than rows.

## Changes in 1.0.10 — Seva Electronic DIP

These changes come from inspecting the live Seva Electronic DIP form on 19 Dec:
- **Photo ID Proof unlocks only after Age is typed.** On such pages, Name, Age and Gender are filled first. The extension then waits for Photo ID Proof to unlock, chooses the pilgrim's proof, and enters the number. Before, it tried Photo ID Proof first and reported "choices could not be read".
- **Read-only list boxes work.** TTD's Gender, Photo ID Proof, State and Number of Persons are read-only boxes that open a list; only a disabled box counts as locked now. Fixes "State is not editable yet".
- **Stray page items are ignored.** Badges that another extension adds next to fields (for example "Auto") are no longer mistaken for a dropdown list. Only items that look like a list count.
- A replica of the DIP form (same field names, list items that accept only real clicks, the same locking order) is in the tests. With 1.0.9 it fails with the same messages as the live page; 1.0.10 fills it completely.

## Changes in 1.0.9

- Renamed to **TTD Pilgrim Forms**, with credit to Gowtham Pulivendula in the popup, the Manage profiles page and this README. Saved profiles and settings are unchanged.

## Changes in 1.0.8

- **General Details:** Email Address, Country, State, City and Pincode are filled once for the whole booking, below the pilgrim rows. Each profile has its own General Details in Manage profiles, with checks for the email and 6-digit pincode. Country, State and City work whether the page uses a dropdown or a plain box. Diagnostics list only which of these fields exist, never their values.
- **Fewer pilgrims selected than saved:** when you select 2 pilgrims on TTD and the profile has 3, the first 2 are filled. The popup shows "profile has 3 (first 2 used)".

## Changes in 1.0.7 — faster

Filling now takes about a second for one ticket and two to four seconds for three. The banner shows the time, for example "Filled and verified 3 of 3 row(s) in 2.3 s."

| Simulated page | 1.0.6 | 1.0.7 |
|---|---|---|
| Sri PAT live-style, 1 ticket | 3.8 s | 0.8 s |
| Sri PAT live-style, 3 tickets | 10.9 s | 2.3 s |
| Strict page (real typing needed), 1 ticket | 3.8 s | 0.8 s |
| Strict page + real clicks only, 3 tickets | 19.0 s | 3.6 s |
| Srivari-style, 3 tickets | 11.0 s | 3.5 s |

How:
- **Waits end as soon as a value sticks.** Each wait checks the page every 25–30 ms and moves on the moment the value is confirmed, instead of always pausing 0.2–1 s.
- **Cached page scans.** A scan of the form is reused until the page changes. Typing values doesn't change the page structure, so a whole row is usually filled from one scan.
- **Memory of what works.** The extension remembers, for 14 days, which typing method and which way of opening dropdowns worked on TTD. Later fields and later fills skip attempts that failed before. Only methods are stored (`pf_learned` in the extension's storage), no personal data.
- **Quicker start.** Automatic fill starts 0.2 s after Pilgrim Details appears instead of 0.6 s. The saved profile stays loaded in the page instead of being re-read for each fill, and real keyboard input no longer pauses between keys.

## Changes in 1.0.6

- New typing method (above) for pages that drop script-typed values or ignore script clicks on dropdown items. Fixes the live "Name / Age / Photo ID Number did not keep the filled value" result.
- Error messages under a field (for example "Name cannot be empty") now count as "not accepted". The field is retried, and if the error is still there at the end it's reported with the page's own wording.
- With Automatic, dropdowns are no longer "filled" by typing the choice's text with script events. That could look selected while the page never recorded it.
- The page banner no longer catches clicks.

## Changes in 1.0.5

- Photo ID Proof is now chosen per pilgrim in Manage profiles (Aadhaar or Passport), and each row gets that pilgrim's own proof and number. Imports accept a `Photo ID Proof` column. Existing profiles become Aadhaar; a pilgrim saved with only a passport becomes Passport.
- Fixed "Photo ID Proof dropdown did not open" on the live Sri PAT page. TTD keeps the list in the page while it's closed, just invisible, so its choices never looked newly opened. Choices now count only when they can really be seen: not transparent and not clipped by a closed container.
- Not tied to Sri PAT: tested on Srivari-style forms with different wording ("Pilgrim Name", "ID Proof Type", "ID Proof Number", "No. of Persons"), "Pilgrim 1/2/3" titles and extra fields (Mobile Number, State), which are left untouched.

## Changes in 1.0.4

- Fixed "Row 1 — Photo ID Proof not recognised" on the live Sri PAT page. TTD's Photo ID Proof and Gender boxes are text boxes that open their own list of choices (for example "Aadhaar Card" and "Passport"). The extension now recognises them and opens them the way a click would, or with the chevron or the arrow key if needed. It then picks the matching choice; if the list only appears when you type, it types "Aadhaar" to filter it.
- If a dropdown's list has no standard markers, the choices are found as the short items that appear next to the field once it opens.

## Changes in 1.0.3

- Fixed "TTD site: Not detected" in the popup on TTD tabs that were already open when the extension was installed, updated or reloaded. Chrome doesn't add an extension's script to pages that were open before it loaded, so you used to have to refresh the page. Now:
  - On install, update or reload, the extension connects every open TTD tab.
  - The popup, the Fill buttons and Alt+A connect the tab themselves if needed.
  - Both checks compare only the base address `https://ttdevasthanams.ap.gov.in`.
- If the popup ever shows **Not connected**, reload the TTD page once (F5).
- An old copy of the script left on the page after a reload now hands over to the new one, so you never get two fillers or two banners.

## Changes in 1.0.2

- Removed all URL detection. The extension no longer looks at the page address, path, hash or query to decide anything. Pilgrim Details is recognised only from the visible fields. Login, profile and payment pages are recognised only from what they show: password or OTP boxes without any pilgrim section, payment fields, or headings such as "My Profile". Diagnostics and the popup status no longer include the page path.
- The manifest still limits the extension to `https://ttdevasthanams.ap.gov.in/*`. That is Chrome's permission boundary, which keeps the extension off every other site, not detection.

## Changes in 1.0.1

- Tested against a simulated Sri PAT page modelled on the real one, built with Material UI (standard underline fields, Select and Autocomplete dropdowns).
- If all pilgrims' fields share one grid (no wrapper per pilgrim), fields are now grouped by page order, starting a new pilgrim at each Name field. This only happens when every group is complete and has no duplicated field.
- "No. of Tickets" is now read even when its value sits in a separate row or column from the label.

## Troubleshooting

- **The popup says "Not detected" on a TTD page:** check that the address starts with `https://ttdevasthanams.ap.gov.in`. Then reload the page once.
- **A green "Auto" badge or outline appears on the Name field:** that comes from a different extension, not TTD Pilgrim Forms. Turn it off in `chrome://extensions` so the two don't fill the same fields.

## Import format

The importer reads CSV, TXT (comma, tab, semicolon or `|` separated) and XLSX files. See `samples/pilgrims-sample.csv`:

```
Name,Age,Gender,Photo ID Proof,ID Number
Ravi Kumar,45,Male,Aadhaar,0123 4567 8901
```

You can also use a plain `Aadhaar` and/or `Passport` column instead of Photo ID Proof + ID Number. In that case, whichever is filled decides the proof; with both filled, Aadhaar is used.

- Accepted gender values: Male/M, Female/F, Transgender/T/Other.
- An optional `Profile` column splits the rows into several profiles.
- Errors are listed by spreadsheet row, and only valid rows are imported.
- In Excel, format the Aadhaar column as **Text**. If it is stored as a number, Excel drops leading zeros, and the importer rejects those rows.

The sample numbers are fictional (real Aadhaar numbers never start with 0 or 1), so TTD would reject them.

## Diagnostics

**Copy diagnostics** in the popup copies a JSON report you can share when something goes wrong. It contains field types, label sources, row counts, missing fields and the result of the last run. It never contains names, ages, ID numbers, contact details, raw HTML, query parameters or profile names.

## Files

```
extension/            the extension (what the installable ZIP contains)
  manifest.json
  background.js       storage migration on install/update, Alt+A command
  lib/common.js       storage schema, validation, migration from older versions
  lib/importers.js    CSV / TXT / XLSX import (no external libraries)
  content/detector.js finds pilgrim rows from visible fields (labels, floating labels,
                      captions, aria names, column headers, option lists)
  content/filler.js   fills rows, verifies, guards Auto Continue
  content/main.js     automatic trigger, Alt+A, status, diagnostics, page banner
  popup/, options/    popup and profile manager
  samples/pilgrims-sample.csv
tests/                simulated TTD pages (React) and the Chromium test runner
TEST-RESULTS.md       latest test run
```

To re-run the tests (Node 18+, Playwright with Chromium): `node tests/build-mock.mjs && node tests/run-tests.mjs`.
