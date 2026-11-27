# ⚡ Pilgrim Copy-Assist for TTD

**Enter pilgrim details on the TTD booking page in seconds, without retyping them, and without bots.**

Pilgrim Copy-Assist is a Chrome extension for people who book darshan, sevas and
accommodation on the Tirumala Tirupati Devasthanams (TTD) website. It stores your
family's details on your own laptop and guides you through the **Pilgrim Details**
form box by box. It copies each value and highlights the right box, so all you do is
paste, type a two-digit age and click.

![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4)
![Platforms](https://img.shields.io/badge/works%20on-macOS%20%7C%20Windows%20%7C%20Ubuntu-663399)
![No tracking](https://img.shields.io/badge/data-stays%20on%20your%20laptop-2e7d32)
![No dependencies](https://img.shields.io/badge/dependencies-none-lightgrey)

> **Not an official TTD product.** This is an independent, open-source helper. It is
> not affiliated with or endorsed by Tirumala Tirupati Devasthanams.

---

## Contents

- [The problem](#the-problem)
- [What it does, and what it deliberately does not do](#what-it-does-and-what-it-deliberately-does-not-do)
- [Features](#features)
- [Installation](#installation)
- [Quick start](#quick-start)
- [Booking-day workflow](#booking-day-workflow)
- [Practise before the release](#practise-before-the-release)
- [Using it on more than one laptop](#using-it-on-more-than-one-laptop)
- [Privacy and security](#privacy-and-security)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [Disclaimer](#disclaimer)

---

## The problem

TTD releases online quotas about three months in advance, usually at **10:00 AM**.
For popular sevas and darshan slots, the whole month's quota can be gone within
**about 30 seconds**.

On the booking page every pilgrim needs a **name, age, gender, photo ID type and ID
number**, plus general details (email, city, state, country, pincode). For a family of
four, that is over 25 boxes to fill while the quota counts down. Typos in a 12-digit
Aadhaar number, or hunting for details on a phone, cost exactly the seconds that
decide whether you get a booking.

## What it does, and what it deliberately does not do

**It does:**

- keep a list of pilgrims (Person 1, 2, 3…) on your laptop, checked for mistakes when you save them;
- detect the TTD Pilgrim Details page and show a small assistant bar;
- move to the next empty box, highlight it and **copy its value to your clipboard**;
- outline the correct option in **green** when you open a dropdown;
- check every box against your saved details at the end, then clear the clipboard.

**It does not:**

- type into the form or click anything for you;
- submit bookings, press Continue or Pay;
- solve, skip or touch the CAPTCHA;
- interfere with the waiting queue, or send requests to TTD servers.

> **Why not a one-click fill?**
> The TTD site checks whether each keystroke and click comes from a real person
> (the browser's `event.isTrusted` flag) and throws away anything entered by a
> script. Tools that "fill everything in one click" have to get around that
> protection. This project doesn't: every value is entered by **your** paste,
> typing or click, so the site accepts it as it is meant to. It is also more
> reliable, because it doesn't break when TTD tightens its checks.

## Features

| | |
|---|---|
| 👨‍👩‍👧 **Pilgrim profiles** | Up to 20 pilgrims, plus shared general details. Reorder them to match the booking rows. |
| ✅ **Checked on save** | Aadhaar numbers are checked with the official Verhoeff checksum. Passport format, age range and pincode are checked too. |
| ⌨️ **Copy-assist bar** | One shortcut to start. After each paste it moves to the next box by itself. |
| 🟢 **Dropdown guide** | The correct Gender / Photo ID option is outlined in green as soon as the list opens. |
| 🔍 **Final check** | Flags any box that doesn't match your saved details (for example a wrong gender pick). |
| 🧹 **Clipboard hygiene** | Clipboard cleared at the end, and 60 seconds after every copy. |
| 🔐 **Encrypted backups** | Move pilgrims between laptops with a passphrase-locked file (AES-256-GCM). |
| 🧭 **Teach mode** | If TTD renames a field, click the box once to teach the extension where it is. |
| 🧪 **Practice page** | An offline replica of the form that behaves like the real one. |
| 💻 **Cross-platform** | macOS, Windows and Ubuntu, in Chrome, Edge or Brave. |

## Installation

The extension is installed from source (it is not on the Chrome Web Store).

1. **Download the code**
   - with Git: `git clone https://github.com/karthik-bandaru/Pilgrim-Copy-Assist.git`
   - or on GitHub: **Code → Download ZIP**, then unzip it.
2. Open `chrome://extensions` in Chrome. In Edge, use `edge://extensions`.
3. Turn on **Developer mode** (top-right switch).
4. Click **Load unpacked** and select the project folder (the one containing `manifest.json`).
5. Click the 🧩 puzzle icon in the toolbar and **pin** Pilgrim Copy-Assist.

> Keep the folder where it is. Chrome runs the extension from that folder.
> **To update:** `git pull` (or replace the files), then click **↻** on the
> extension's card in `chrome://extensions`.

## Quick start

1. Click the ⚡ toolbar icon, then **Manage profiles**.
2. Add each pilgrim: name (as on the ID), age, gender, photo ID type and number.
3. Fill in **General Details** once (email, city, state, country, pincode).
4. Use **↑ ↓** to put the pilgrims in the order you want them in the booking rows.

## Booking-day workflow

1. Before 10:00, log in to TTD, open the booking and select your slot.
2. Click the ⚡ icon and **tick the pilgrims** for this booking.
3. On the **Pilgrim Details** page the **⚡ Pilgrim Copy-Assist** bar appears at the bottom.
4. Press the start shortcut once, then follow the bar:

| Action | macOS | Windows / Ubuntu |
|---|---|---|
| Start / jump to next box | <kbd>Option</kbd> + <kbd>V</kbd> | <kbd>Alt</kbd> + <kbd>V</kbd> |
| Paste the copied value | <kbd>⌘</kbd> + <kbd>V</kbd> | <kbd>Ctrl</kbd> + <kbd>V</kbd> |

| Box | What you do |
|---|---|
| Name, Photo ID Number, Email, City, State, Country, Pincode | **Paste.** The bar moves on by itself. |
| Age | **Type it** (TTD blocks pasting in this box). |
| Gender, Photo ID Proof | **Click the box**, then click the option outlined in **green**. |

5. When the bar shows **✓ All boxes match your saved details**, review the page and
   press **Continue yourself**.

**Typical time:** about 3–4 seconds per pilgrim once you are used to it
(two pilgrims plus general details is 19 actions).

**Tips**

- Keep one hand on the mouse/trackpad and the other on the keyboard.
- Save pilgrims in the order you book them, so you never need to check rows.
- If the bar covers a button, it moves to the other corner by itself. You can also use **⇆** or minimise it with **–**.

## Practise before the release

Open `test/practice-form.html` from the project folder in Chrome. It is an offline
copy of the Pilgrim Details layout that behaves like the real page: it ignores
script input, blocks pasting in Age, and uses the same custom dropdowns. Press
**Continue** on it to see exactly what the page recorded.

> For the extension to run on this local file, open `chrome://extensions` →
> Pilgrim Copy-Assist → **Details** → turn on **Allow access to file URLs**.

A few practice rounds make the rhythm automatic.

## Using it on more than one laptop

Pilgrim data lives inside Chrome on each laptop. It is **not** stored in the project
folder or on GitHub, and it is not synced. To move it:

1. **Old laptop:** ⚡ → **Manage profiles** → **Backup & other laptops** → choose a
   passphrase → **Download backup file** (`ttd-pilgrims-YYYY-MM-DD.ttdbackup`).
2. Copy the file to the new laptop (pen drive, or email it to yourself).
3. **New laptop:** install the extension, then **Restore on this laptop** → choose the
   file → enter the passphrase → **Add to my list** (merges, skipping duplicate ID numbers)
   or **Replace my list**.
4. Delete the backup file from Downloads and email when you're done.

## Privacy and security

| Concern | How it is handled |
|---|---|
| Where data is stored | `chrome.storage.local`: on this laptop only. Never uploaded or synced. Not readable by websites or other extensions. |
| Which sites it runs on | Only `https://ttdevasthanams.ap.gov.in/*` (and the local practice page). |
| What is shown on screen | Names only. ID numbers are masked (`••••1234`). |
| Clipboard | Cleared when you finish, and 60 s after every copy. |
| Backup files | Encrypted with AES-256-GCM. The key comes from your passphrase via PBKDF2-SHA-256 (600,000 rounds). A wrong passphrase or an edited file is rejected. **A forgotten passphrase cannot be recovered.** |
| Network | The extension makes no network requests of its own. |
| Code safety | User data is only put on pages as text (`textContent`), never as HTML. |
| Repository | `.gitignore` blocks backup files (`*.ttdbackup`) and saved real pages (`form-samples/`). |

## How it works

```
Toolbar popup ─── choose pilgrims ──┐
Profiles page ─── add / edit / backup ─┤──► chrome.storage.local (this laptop only)
                                      │
TTD Pilgrim Details page               ▼
  form-finder.js  finds each pilgrim row and box (by field name, then by label)
  copy-assist.js  the bar: copy value → highlight box → wait for your paste/click → next
```

- **Finding boxes:** `mappings/ttd-form.js` lists each field's selector
  (e.g. `input[name="idProofNumber"]`) and label text as a fallback. Boxes taught with
  **Teach** are tried first.
- **Moving on:** after a real (`isTrusted`) input whose value matches the saved one,
  or once a dropdown has a value, the bar goes to the next empty box.
- **Dropdown guide:** when a list opens, the option whose text matches the saved
  value (nearest to the box) gets a green outline. It is only a visual hint.
- **Built with:** plain HTML, CSS and JavaScript, Chrome Manifest V3, and the Web Crypto API. No libraries, no build step.

## Project structure

```
manifest.json            Extension settings (Manifest V3)
lib/
  storage.js             Load and save pilgrims (chrome.storage.local)
  validation.js          Name, age, Aadhaar (Verhoeff), passport and pincode checks
  backup.js              Passphrase-encrypted backup and restore
  keys.js                Shortcut names for macOS / Windows / Ubuntu
mappings/
  ttd-form.js            How to find each box on the TTD page
content/
  form-finder.js         Finds pilgrim rows and boxes (read-only)
  copy-assist.js         The on-page assistant bar
  capture.js             Records a form's layout (never its values) for debugging
popup/                   Toolbar popup: choose pilgrims for this booking
options/                 Profiles page: pilgrims, general details, backup
test/                    Offline practice replica of the TTD form
icons/
```

## Troubleshooting

| Symptom | Fix |
|---|---|
| The bar doesn't appear | Make sure you're on the **Pilgrim Details** step. Reload the extension (↻) and refresh the page. |
| The bar shows old text after an update | Click ↻ on the extension in `chrome://extensions`, then refresh the TTD tab. |
| "box not found (use Teach)" | TTD may have renamed a field. Click **Teach** on the bar, choose the field, then click the box. |
| No green outline on a dropdown | Open the list first. If it still doesn't appear, pick the option by reading the bar's instruction. |
| Practice page does nothing | Turn on **Allow access to file URLs** for the extension. |
| Alt+V does nothing on Linux | Your desktop may use Alt+V. Click **Next** on the bar instead. |

## Contributing

Issues and pull requests are welcome, especially:

- field mappings for other TTD services, if their forms differ;
- reports of TTD layout changes. Use **📋 Capture form layout** in the popup: it saves
  field names and labels only, never what was typed.

Please keep to the project's line: **no automatic submission, no CAPTCHA
handling, no queue manipulation, and no bypassing of the site's real-user checks.**

## Disclaimer

This software is provided as is, for personal use. It does not guarantee a
booking. Follow TTD's terms of use. Each person is responsible for the bookings made
with their account and for the accuracy of the pilgrim details they enter.
