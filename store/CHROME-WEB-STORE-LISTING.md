# TTD Pilgrim Forms — Chrome Web Store listing (paste-ready)

Upload the extension package `TTD-Pilgrim-Forms-1.0.10.zip` under **Package** if the item has an older version.

---

## Store listing tab

**Item name** (comes from the package): TTD Pilgrim Forms

**Summary** (comes from the package, 104 characters):
Fills TTD Pilgrim Details and General Details from your saved pilgrim profiles. By Gowtham Pulivendula.

**Category:** Productivity → Tools (or "Workflow & Planning" if offered)

**Language:** English

**Description** (paste everything between the lines):

---------------------------------------------------------------
TTD Pilgrim Forms fills the Pilgrim Details form on the TTD online booking site (ttdevasthanams.ap.gov.in) from pilgrim profiles you save in the extension. It takes a few seconds, instead of typing every row by hand.

WHAT IT DOES
• Fills one saved pilgrim per row, in the order you saved them: Name, Age, Gender, Photo ID Proof and Photo ID Number.
• Selects each pilgrim's own Photo ID Proof (Aadhaar or Passport) and enters that pilgrim's own number. A number is never copied into another pilgrim's row.
• Fills General Details once per booking: Email Address, Country, State, City and Pincode.
• Works on Special Entry Darshan (Sri PAT), Seva Electronic DIP, Srivari darshan and seva, and other TTD forms that ask for pilgrim details. It reads the fields shown on the page, not the page address.
• If you select fewer pilgrims on TTD than your profile holds, it fills the first ones, in order.
• Fills automatically when Pilgrim Details opens. You can also press "Fill only" in the popup, or Alt+A.
• Leaves Continue for you by default. The optional "Fill & Auto Continue" clicks Continue only after every field is verified. It always stops at OTP, CAPTCHA, declarations, final submission and payment.
• Never overwrites details already on the page or your own edits. A row with conflicting details is left for you to review.
• Imports pilgrims from CSV, TXT or XLSX. Backups can be exported and restored.

PRIVACY
• Your profiles stay in your browser (Chrome extension local storage). Nothing is sent to the developer or to any server.
• The extension runs only on ttdevasthanams.ap.gov.in.
• "Copy diagnostics" creates a troubleshooting report without names, ages, ID numbers or contact details.

PERMISSIONS
• Access to ttdevasthanams.ap.gov.in: to read and fill the booking form.
• Storage: to keep your profiles and settings on this device.
• Scripting: to connect TTD tabs that were already open when the extension was installed or updated.
• Debugger: some TTD forms accept only real keyboard and mouse input. For a field that doesn't take a normal fill, the extension types or clicks through Chrome's debugger, on TTD tabs only, and detaches when the fill ends. While it runs, Chrome shows "TTD Pilgrim Forms started debugging this browser". You can turn this off in the popup: Typing method → Page events only.

The extension does not get around TTD's queue, login, OTP, CAPTCHA or payment. You still book and pay yourself.

Not affiliated with or endorsed by Tirumala Tirupati Devasthanams (TTD). "TTD" only names the website this extension works with.

Made by Gowtham Pulivendula.
---------------------------------------------------------------

**Graphic assets**
- Store icon (128×128): `store-icon-128.png`
- Screenshots (1280×800, in this order):
  1. `screenshot-1-filled-form.png` (3 pilgrims and General Details filled)
  2. `screenshot-2-popup.png` (popup)
  3. `screenshot-3-manage-profiles.png` (Manage profiles)
  4. `screenshot-4-seva-dip.png` (Seva Electronic DIP, 2 of 3 saved pilgrims)
- Small promo tile (440×280): `promo-tile-440x280.png`

All screenshots use fictional names and ID numbers on a simulated booking page.

---

## Privacy practices tab

**Single purpose description:**
Fills the Pilgrim Details and General Details sections of the TTD online booking website (ttdevasthanams.ap.gov.in) from pilgrim profiles that the user saves in the extension.

**Permission justifications:**

- **storage:** Saves the user's pilgrim profiles (names, ages, genders, ID proof type and number), General Details and settings in Chrome's local extension storage on the user's device, so they can be filled into the TTD form. Nothing is sent off the device.
- **scripting:** When the extension is installed, updated or reloaded, it re-attaches its content script to TTD tabs that were already open (ttdevasthanams.ap.gov.in only), so the user does not have to reload the booking page. Only the extension's own packaged files are injected.
- **debugger:** Some TTD booking forms ignore input that isn't a real keyboard or mouse event. They drop values set by a script, and their dropdown items ignore script clicks. When a field does not accept the normal fill, the extension attaches to that TTD tab and uses Input.dispatchKeyEvent, Input.insertText and Input.dispatchMouseEvent to type the user's saved value or click the matching list item. It refuses any tab that isn't on https://ttdevasthanams.ap.gov.in and detaches as soon as the fill finishes. It reads nothing through the debugger and sends no data anywhere. Users can turn this off: Typing method → Page events only.
- **Host permission (https://ttdevasthanams.ap.gov.in/\*):** Required to read the booking form's fields and fill them with the user's saved details. The extension runs on no other site.

**Are you using remote code?** No, I am not using remote code. All code is in the package; nothing is fetched or evaluated at runtime.

**Data usage — what user data do you collect?**
The extension handles personal details the user types into it and stores them only on the user's device. To be conservative, tick:
- [x] Personally identifiable information (name, age, gender, Aadhaar or passport number, email address, postal address)

Leave everything else unticked: health, financial and payment, authentication, personal communications, location, web history, user activity, website content.

**Certify all three:**
- [x] I do not sell or transfer user data to third parties, outside of the approved use cases
- [x] I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- [x] I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** (the console requires a public URL) — host `PRIVACY-POLICY.md` publicly and paste its link here. Good options are a public GitHub Gist, a Google Doc published to the web, or a Google Sites page.

---

## Distribution tab
- Visibility: Public, or Unlisted if you only want to share the link
- Regions: India (or all regions)
- Pricing: Free
