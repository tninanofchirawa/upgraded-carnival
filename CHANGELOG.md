# Changelog

All notable changes to **WhatsApp Participant Manager** are documented in this file.

## [2.3.0] - 2026-11-30
### Fixed & Improved
- **Google Contacts CSV Importer (`js/lib/csv.js`):**
  - Case-insensitive, whitespace-normalized header detection supporting both modern (`First Name`, `Middle Name`, `Last Name`, `Name Prefix`, `Name Suffix`, `Nickname`, `File As`, `Phone N - Label`) and legacy (`Given Name`, `Additional Name`, `Family Name`, `Name`, `Phone N - Type`) Google CSV exports.
  - Full name construction from `First Name`, `Middle Name`, and `Last Name` without extra spaces or `undefined`/`null` placeholders; `Nickname`, `File As`, and prefix/suffix variants preserved as matching aliases without corrupting the primary display name.
  - Dynamic extraction of all `Phone N - Value` and `Phone N - Label` / `Phone N - Type` columns (plus `:::` multi-value cells and `E-mail N - Label` / `Value` columns), preserving original formatted numbers as text alongside normalized numbers and deduplicating identical numbers within the same contact while merging distinct labels.
- **Matching & Review (`js/lib/matcher.js`, `js/features/review.js`):**
  - Matches against `fullName`/`name` and `aliases` across all 4 tiers while maintaining full backward compatibility with previously stored contacts.
  - Multi-number contacts route to **Review Matches** displaying each phone label and formatted number (`Name — Label: Number`) so users choose the right number explicitly.
- **Google Contacts UI & Documentation (`popup.html`, `js/features/contacts.js`, `extension/docs/USER_MANUAL.html`):**
  - Displays total contacts imported, contacts with phone numbers, total phone numbers extracted, contacts with multiple numbers, contacts without numbers, and filename.
- **Privacy, Storage & Data Management (`js/services/storage.js`, `js/features/dashboard.js`, `js/features/contacts.js`, `js/features/review.js`, `popup.html`):**
  - Added **Clear Imported Contacts** and **Clear All Extension Data** (with explicit confirmation and storage-empty verification) to Dashboard's **Data Management** section.
  - Prevented retaining unnecessary `suggestions` contact copies on auto-matched records, after review confirmation, and after clearing imported contacts.
  - Clarified in the UI and [extension/docs/USER_MANUAL.html](extension/docs/USER_MANUAL.html) that importing a new CSV replaces the previous list, and added a complete Data Retention table, honest privacy boundaries, and Glossary.

## [2.2.0] - 2026-11-30
### Added
- `docs/developer/MODULE_REFERENCE.md` documenting every source, style, asset, and documentation file.
- `extension/js/components/dialogs.js` separating modal and User Manual launcher logic from `collection.js`.
- Standalone, offline-ready beginner user manual at `docs/USER_MANUAL.html` (and bundled at `extension/docs/USER_MANUAL.html`) with Table of Contents, SVG diagrams, and print-friendly CSS (`Print / Save as PDF` button using `window.print()` without auto-opening a second PDF).
- 5-step guided workflow progress bar (`Open Group` → `Collect` → `Contacts` → `Review` → `Export`) in `js/components/workflow.js`.
- Contextual guidance banner in the **Collection** tab (now the default starting tab), **Recommended Next Step** card on **Dashboard**, imported filename tracking in **Google Contacts**, plain-language review reasons in **Review Matches**, and dynamic **Pre-Export Checklist** in **Export Reports**.
- Topbar **Help / Manual** button opening `docs/USER_MANUAL.html` directly.

### Changed
- Updated `LICENSE` and all licence notices to `Copyright (c) 2026 Timothy` (standard MIT License).
- Replaced `?print=1` auto-print behaviour in `guide.html` / `js/guide.js` with direct navigation to `docs/USER_MANUAL.html`.
- Fixed UTF-8 encoding mojibake in `popup.html` and clarified all button labels and helper descriptions.

## [2.1.0] - 2026-11-30
### Added
- Comprehensive standalone `README.md` instruction manual, `ARCHITECTURE.md`, `CODE_GUIDE.md`, and `CHANGELOG.md`.
- Modularized `extension/` codebase into focused `css/` (`base/`, `layout/`, `components/`) and `js/` (`app/`, `services/`, `components/`, `features/`, `lib/`, `injected/`) modules.
- Local **Merriweather** typography (`400` and `700` `.woff2`) bundled in `extension/assets/fonts/`.
- Custom master vector icon (`extension/assets/icons/icon.svg`) and Chrome PNG icons (`16`, `32`, `48`, `128` px) wired in `manifest.json`.
- Spacious `760x580` desktop-style popup layout with scrollable content area, improved visual hierarchy, keyboard arrow-key tab navigation, and two-click inline confirmation for destructive actions.

## [2.0.0] - 2026-11-30
### Added
- 5-tab interface: **Dashboard**, **Collection**, **Google Contacts**, **Review Matches**, and **Export Reports**.
- Local Google Contacts CSV importer (`lib/csv.js`) with RFC 4180 parsing and `chrome.storage.local` persistence.
- 4-tier local contact matching engine (`lib/matcher.js`) with ambiguity detection and manual review/entry.
- Zero-dependency 6-sheet Excel (`.xlsx`) workbook generator (`lib/xlsx-builder.js`) with frozen headers, auto-filters, `@` text-formatted phone numbers, and row highlighting.
- Improved duplicate reconciliation merging unambiguous name-only and numbered records while preserving distinct phone numbers and flagging ambiguous duplicates.
- Archived legacy Python/Playwright scripts and sample files into `archive/`.

## [1.0.0] - 2026-11-30
### Added
- Initial 4-file Chrome Manifest V3 extension (`manifest.json`, `popup.html`, `popup.js`, `collector.js`) replacing the Python + Playwright prototype.
- Live `MutationObserver` collection scoped to the WhatsApp Web participant dialog and basic CSV export.
