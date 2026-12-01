<div align="center">
  <img src="extension/icons/icon128.png" alt="WhatsApp Participant Manager Logo" width="96" />
  <h1>WhatsApp Participant Manager</h1>
</div>

# WhatsApp Participant Manager

**A 100% local-first Manifest V3 browser extension to collect, organize, match, and export WhatsApp Web group participants with offline Google Contacts matching and duplicate detection.**

> **Complete User Manual:** Open [`extension/docs/USER_MANUAL.html`](extension/docs/USER_MANUAL.html) in any browser for the full beginner-friendly guide, visual diagrams, troubleshooting, and **Print / Save as PDF** support—or click **Help / Manual** in the top-right corner of the extension popup.

---

## Key Features

- **In-Tab Participant Collection:** Captures member names, phone numbers, and group roles directly while you scroll through a group's member list on WhatsApp Web.
- **Offline Google Contacts Matching:** Imports a desktop-exported **Google CSV** (`contacts.google.com`) and matches participants across `First Name`, `Middle Name`, `Last Name`, `Nickname`, `File As`, and all `Phone N - Value` / `Phone N - Label` fields.
- **Duplicate & Conflict Resolution:** Automatically flags duplicate entries and lets you resolve multi-number or uncertain matches in **Review Matches**.
- **Multi-Format Reporting:** Exports a structured **6-sheet Excel Workbook (`.xlsx`)** or a **Clean CSV (`.csv`)** via **Export Reports**.
- **Zero External Servers:** Everything runs and stays locally inside your browser—no cloud sync, no external APIs, and no telemetry.

---

## Quick Start

1. **Install the Extension**
   - Open `chrome://extensions/` in Google Chrome (or Edge / Brave).
   - Enable **Developer mode** (top-right toggle).
   - Click **Load unpacked** and select the `extension/` directory.
2. **Collect Group Members**
   - Open a group chat on `https://web.whatsapp.com/` and go to **Group Info** → **X members**.
   - Open the extension and click **Start Collecting Participants**.
   - Scroll steadily from the top of the member list to the bottom, then click **Finish Collection & Save Results**.
3. **Match with Google Contacts _(Optional)_**
   - Export a **Google CSV** from `contacts.google.com` on desktop and import it into the extension _(note: importing a new CSV replaces previously stored contacts)_.
   - Open **Review Matches** to resolve any ambiguous or multi-number matches.
4. **Export Your Data**
   - Go to **Export Reports** and download either the 6-sheet **Excel Report (`.xlsx`)** or **Clean CSV (`.csv`)**.

---

## Privacy, Storage & Data Management

| Aspect             | How It Works                                                                                                                                                                                      |
| :----------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Architecture**   | 100% local-first. Zero external servers, zero analytics, and no live Google account sync.                                                                                                         |
| **Active Session** | Held temporarily in the WhatsApp Web tab's memory until you finish collection.                                                                                                                    |
| **Saved Data**     | Completed collection sessions and imported Google Contacts snapshots are saved in `chrome.storage.local` so closing the popup never loses your progress.                                          |
| **Data Deletion**  | Open **Data Management** on the **Dashboard** tab to use **Clear Current / Saved Session**, **Clear Imported Contacts**, or **Clear All Extension Data** (protected by a two-click confirmation). |

_(Downloaded `.xlsx`/`.csv` exports and Chrome/WhatsApp Web browser caches are stored outside the extension and managed separately.)_

---

## Documentation & Project Info

- **Architecture & Internals:** See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the folder layout, module dependency diagram, data flow, and Manifest V3 design constraints.
- **Version History:** See [`CHANGELOG.md`](CHANGELOG.md) for release notes and updates.
- **Licence:** Released under the **MIT License** — Copyright (c) 2026 Timothy. See [`LICENSE`](LICENSE) for details.
