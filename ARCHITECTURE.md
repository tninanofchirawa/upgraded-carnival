# Architecture — WhatsApp Participant Manager

This document describes the **actual modular architecture** of the `extension/` codebase, how its files depend on each other, and how data moves through the extension.

---

## 1. Folder Structure

```text
extension/
├── manifest.json                   # Chrome Manifest V3 configuration & permissions
├── popup.html                      # 5-tab popup HTML shell (loads css/main.css & js/main.js)
├── assets/
│   ├── fonts/
│   │   ├── merriweather-400.woff2  # Bundled Merriweather Regular font
│   │   └── merriweather-700.woff2  # Bundled Merriweather Bold font
│   └── icons/
│       ├── icon.svg                # Editable master vector icon
│       ├── icon-16.png             # Toolbar / small UI icon
│       ├── icon-32.png             # Popup header & Windows hi-DPI icon
│       ├── icon-48.png             # Extensions page icon
│       └── icon-128.png            # Chrome Web Store / install icon
├── css/
│   ├── main.css                    # CSS entry point importing base, layout & components
│   ├── base/
│   │   ├── tokens.css              # CSS custom properties (colours, radii, shadows, font)
│   │   └── typography.css          # @font-face declarations, body size (760x580), headings
│   ├── layout/
│   │   └── shell.css               # App shell flexbox, topbar, scrollable main area
│   └── components/
│       ├── navigation.css          # Tab bar, status badges, notification pills, alerts
│       ├── dashboard.css           # Metric cards, info boxes, step lists, stats lines
│       ├── forms.css               # Buttons, confirmation states, file picker
│       └── review.css              # Review queue cards, dropdowns, manual inputs
└── js/
    ├── main.js                     # Popup entry point (ES module)
    ├── app/
    │   └── state.js                # Shared in-memory popup state & reset helper
    ├── services/
    │   ├── storage.js              # chrome.storage.local read/write/clear wrapper
    │   └── tab-bridge.js           # Active tab lookup, script injection, messaging
    ├── components/
    │   ├── tabs.js                 # Accessible tab switching & keyboard navigation
    │   ├── workflow.js             # 5-step progress indicator & next-action state
    │   ├── dialogs.js              # "Why Scroll?" modal & User Manual launcher
    │   ├── alerts.js               # Error & success banner controller
    │   └── confirm-button.js       # Two-click inline confirmation for destructive actions
    ├── features/
    │   ├── dashboard.js            # Overview metrics, completeness note, Clear controls
    │   ├── collection.js           # Start / Finish / Re-run Matching controls
    │   ├── contacts.js             # Google Contacts CSV file picker & import/clear logic
    │   ├── review.js               # Review Matches queue, Accept / Manual / Leave Unmatched
    │   └── export.js               # Excel (.xlsx) & CSV file generation & download
    ├── lib/
    │   ├── csv.js                  # RFC 4180 CSV parser, Google Contacts parser, CSV builder
    │   ├── matcher.js              # Duplicate reconciliation & 4-tier contact matching
    │   ├── xlsx-zip.js             # CRC32 + STORE ZIP packager for OOXML
    │   └── xlsx-builder.js         # 6-sheet Excel workbook XML & styles generator
    └── injected/
        └── collector.js            # Self-contained IIFE injected into web.whatsapp.com
```

---

## 2. Purpose of Each Folder & File

| Path | Responsibility |
| :--- | :--- |
| `manifest.json` | Declares MV3, popup entry (`popup.html`), icons, and minimal permissions (`activeTab`, `scripting`, `storage`). |
| `popup.html` | Defines the 5-tab DOM structure (`Dashboard`, `Collection`, `Google Contacts`, `Review Matches`, `Export Reports`). |
| `css/main.css` | Single stylesheet entry point imported by `popup.html`. |
| `css/base/*` | Design tokens (`tokens.css`) and local Merriweather `@font-face` + popup dimensions (`typography.css`). |
| `css/layout/shell.css` | Fixed header/tab bar with a scrollable `.main-content` body (`760×580` px). |
| `css/components/*` | Scoped styles for tabs/badges/alerts, dashboard cards, buttons/file picker, and review cards. |
| `js/main.js` | Boots the popup: initializes tabs/features, loads `chrome.storage.local`, queries the active tab, recovers sessions, and triggers `refreshAll()`. |
| `js/app/state.js` | Holds the single `appState` object (`activeTabId`, `isWhatsAppTab`, `session`, `importedContacts`, `contactsMeta`). |
| `js/services/storage.js` | Isolates all `chrome.storage.local` calls (`googleContacts`, `googleContactsMeta`, `savedParticipantSession`). |
| `js/services/tab-bridge.js` | Isolates `chrome.tabs.query`, `chrome.scripting.executeScript`, and `chrome.tabs.sendMessage`. |
| `js/components/*` | Reusable UI primitives: `tabs.js`, `workflow.js` (5-step progress & next-action), `dialogs.js` (modal & manual launcher), `alerts.js`, and `confirm-button.js` (two-click confirm). |
| `docs/USER_MANUAL.html` | Single primary standalone HTML user manual (includes `manual-print.js`), opened by the extension's **Help / Manual** button via `chrome.runtime.getURL("docs/USER_MANUAL.html")`. |
| `js/features/*` | One module per tab/feature: `dashboard.js`, `collection.js`, `contacts.js`, `review.js`, `export.js`. |
| `js/lib/csv.js` | Pure functions: `parseCsv`, `normalizePhone`, `parseGoogleContactsCsv` (case-insensitive header detection, `First`/`Middle`/`Last Name` construction, `Nickname`/`File As` aliases, dynamic `Phone N - Value` & `Phone N - Label` / `Type` extraction with label-preserving deduplication, `E-mail N` extraction, backward-compatible fields), `buildParticipantsCsv`. |
| `js/lib/matcher.js` | Pure functions: `reconcileDuplicateParticipants`, `findContactMatches` (4-tier matching across `fullName`/`name` and `aliases`), `enrichParticipantsWithContacts` (routes multi-number contacts to Review Matches; preserves old stored contacts). |
| `js/lib/xlsx-zip.js` | Pure function `createZip(files)` producing a valid STORE ZIP `Uint8Array`. |
| `js/lib/xlsx-builder.js` | Pure function `buildParticipantWorkbook({ records, meta })` assembling all 6 OOXML worksheets and `styles.xml`. |
| `js/injected/collector.js` | Runs inside the `web.whatsapp.com` tab's isolated extension world. Observes `[role="dialog"]` via `MutationObserver` and responds to `START`, `GET_STATUS`, `FINISH`, `GET_RESULTS`, `CLEAR`. |

---

## 3. Why `collector.js` Must Remain Self-Contained

In Chrome Manifest V3, `popup.html` loads `js/main.js` with `<script type="module">`, so the popup can freely use ES module `import`/`export` across `js/app/`, `js/services/`, `js/features/`, `js/components/`, and `js/lib/`.

However, `js/injected/collector.js` is injected into `https://web.whatsapp.com/` at runtime via:
```js
chrome.scripting.executeScript({ target: { tabId }, files: ["js/injected/collector.js"] });
```
Scripts injected with `chrome.scripting.executeScript` run as **classic scripts** in the page's isolated content-script world and **cannot use ES module `import` statements**. Therefore, `collector.js` is intentionally written as a self-contained IIFE wrapped with an idempotent guard (`if (window.__waParticipantCollector) return;`).

---

## 4. Module Dependency Diagram

```mermaid
flowchart TD
    HTML["popup.html"] --> CSS["css/main.css"]
    HTML --> MAIN["js/main.js"]

    MAIN --> STATE["js/app/state.js"]
    MAIN --> TABS["js/components/tabs.js"]
    MAIN --> STORAGE["js/services/storage.js"]
    MAIN --> BRIDGE["js/services/tab-bridge.js"]
    MAIN --> DASH["js/features/dashboard.js"]
    MAIN --> COLL["js/features/collection.js"]
    MAIN --> CONT["js/features/contacts.js"]
    MAIN --> REV["js/features/review.js"]
    MAIN --> EXP["js/features/export.js"]

    DASH --> STATE
    DASH --> STORAGE
    DASH --> BRIDGE
    DASH --> ALERTS["js/components/alerts.js"]
    DASH --> CONF["js/components/confirm-button.js"]

    COLL --> STATE
    COLL --> STORAGE
    COLL --> BRIDGE
    COLL --> MATCH["js/lib/matcher.js"]
    COLL --> DASH

    CONT --> STATE
    CONT --> STORAGE
    CONT --> CSV["js/lib/csv.js"]
    CONT --> COLL

    REV --> STATE
    REV --> STORAGE
    REV --> CSV
    REV --> ALERTS

    EXP --> STATE
    EXP --> CSV
    EXP --> XLSX["js/lib/xlsx-builder.js"]
    XLSX --> ZIP["js/lib/xlsx-zip.js"]

    BRIDGE -. "executeScript / sendMessage" .-> COLLECTOR["js/injected/collector.js"]
```

---

## 5. Data-Flow Diagram

```mermaid
flowchart LR
    WA["WhatsApp Web DOM\n([role='dialog'])"] -->|"MutationObserver\n(manual scroll)"| COL["collector.js\n(In-tab Map)"]
    COL -->|"GET_RESULTS"| POP["popup.js / main.js"]
    GC["Google Contacts\nCSV File"] -->|"parseGoogleContactsCsv"| ST["chrome.storage.local"]
    ST -->|"importedContacts"| MATCH["lib/matcher.js\n(reconcile + 4-tier match)"]
    POP -->|"rawRecords"| MATCH
    MATCH -->|"unresolved / ambiguous"| REV["Review Matches UI\n(Accept / Manual / Reject)"]
    REV -->|"userConfirmed"| ST
    MATCH -->|"resolved records"| EXP["lib/xlsx-builder.js\n& lib/csv.js"]
    EXP -->|"Blob download"| FILE[".xlsx (6 sheets)\nor .csv"]
```

---

## 6. Application Lifecycle Summary

1. **Popup Open (`main.js` → `init`):** Loads persisted contacts and any saved session from `chrome.storage.local`, checks if the active tab is `web.whatsapp.com`, and queries `collector.js` (`GET_RESULTS`) if already injected.
2. **Start Collection (`collection.js`):** Injects `collector.js` (idempotently) and sends `START`. `collector.js` scans `[role="dialog"]` and attaches a `MutationObserver`.
3. **Manual Scroll:** The popup closes when you click WhatsApp Web; `collector.js` stays alive in the tab's isolated world, capturing newly mounted participant rows into its `Map`.
4. **Finish Collection (`collection.js`):** Sends `FINISH` (stops the observer, keeps data in memory), retrieves records, runs `reconcileDuplicateParticipants` + `enrichParticipantsWithContacts`, and saves the session to `chrome.storage.local`.
5. **Review & Export (`review.js`, `export.js`):** Confirming any match or manual number updates `chrome.storage.local` immediately. Exporting generates either the 6-sheet `.xlsx` or `.csv` purely in memory and triggers a local download.
