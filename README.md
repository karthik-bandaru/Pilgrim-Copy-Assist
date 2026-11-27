# TTD Smart Booking Autofill

A Chrome extension that keeps your pilgrims' details on your laptop and helps you
enter them quickly on the TTD (Tirumala Tirupati Devasthanams) **Pilgrim Details** page.

It does **not** fill the form by itself, submit bookings, solve CAPTCHAs or touch the
queue. The TTD site only accepts real typing, pasting and clicking. This extension
copies each value to the clipboard and highlights the right box. You paste, type
and click.

Works in **Google Chrome** (and other Chromium browsers such as Edge and Brave) on
**macOS, Windows and Ubuntu/Linux**. It does not work on mobile phones.

---

## Install (any laptop)

1. **Get the files**
   - With Git: `git clone <your-repo-url>`
   - Without Git: on the GitHub page click **Code → Download ZIP**, then unzip it.
     Remember where the folder is (for example `Documents/TTD-Smart-Booking-Autofill`).
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (switch at the top right).
4. Click **Load unpacked** and choose the folder (the one that contains `manifest.json`).
5. Click the puzzle-piece icon in the toolbar and **pin** ⚡ TTD Smart Booking Autofill.

Do not delete or move the folder afterwards: Chrome runs the extension from it.

**To update later:** replace the folder's files (or run `git pull`), then click **↻**
on the extension's card in `chrome://extensions`.

---

## Move your pilgrims to another laptop

Pilgrim details are stored inside Chrome on each laptop. They are **not** in the
GitHub folder and are not synced. To copy them:

1. On the old laptop: ⚡ icon → **Manage profiles** → **Backup & other laptops** →
   choose a passphrase → **Download backup file** (`ttd-pilgrims-YYYY-MM-DD.ttdbackup`).
2. Copy that file to the new laptop (pen drive, or email it to yourself).
3. On the new laptop: **Manage profiles** → **Restore on this laptop** → choose the
   file → type the passphrase → **Open backup** → **Add to my list** or
   **Replace my list**.
4. Delete the backup file from Downloads / email when done.

The backup file is encrypted (AES-256-GCM, key from your passphrase with PBKDF2,
600,000 rounds). Without the passphrase it cannot be read, and a forgotten
passphrase cannot be recovered. **Never put backup files on GitHub.** The
`.gitignore` already blocks `*.ttdbackup` files.

---

## Using it on booking day

1. ⚡ icon → tick the pilgrims for this booking (their order = row order).
2. Open the TTD **Pilgrim Details** page. The **⚡ TTD Copy-assist** bar appears at the bottom.
3. Press the start shortcut once, then follow the bar:

| | Mac | Windows / Ubuntu |
|---|---|---|
| Start / next box | **Option + V** | **Alt + V** |
| Paste | **⌘ + V** | **Ctrl + V** |

| Box | What you do |
|---|---|
| Name, ID number, Email, City, State, Country, Pincode | paste |
| Age | type it (TTD blocks pasting in this box) |
| Gender, Photo ID Proof | click the box, then click the option outlined in **green** |

The bar moves to the next box by itself. At the end it checks every box against
your saved details and clears the clipboard. Then **you** check the page and press Continue.

### Practise first

Open `test/practice-form.html` from the folder in Chrome. It behaves like the
TTD page (it rejects program input and blocks pasting in Age). For the
extension to work there, turn on **Allow access to file URLs** in the
extension's **Details** in `chrome://extensions`.

---

## Privacy

- Data is stored with `chrome.storage.local`: on this laptop only, never uploaded,
  not readable by websites or other extensions.
- The extension only runs on `https://ttdevasthanams.ap.gov.in/*` (and the practice page).
- The bar shows names only. ID numbers are masked (`••••1234`).
- The clipboard is cleared when you finish, and 60 seconds after each copy.
- The `form-samples/` folder (saved real TTD pages) is git-ignored because it can
  contain personal details.

## Folder layout

```
manifest.json          extension settings
lib/                   storage, validation, backup encryption, key names
mappings/ttd-form.js   how to find each box on the TTD page
content/               the on-page Copy-assist bar and form finder
popup/                 the toolbar popup (choose pilgrims)
options/               Profiles page (add/edit pilgrims, backup)
test/                  practice page
icons/
```
