// Self-contained IIFE injected on demand via chrome.scripting.executeScript.
// IMPORTANT (MV3): Content/injected scripts cannot use ES module `import` statements,
// so all DOM parsing and deduplication helpers live inside this single closure.

(() => {
  // Guard against duplicate injection when Start is clicked more than once
  if (window.__waParticipantCollector) {
    return;
  }

  const PHONE_PATTERNS = [
    /\+\d[\d\s().-]{6,}\d/,
    /\b\d{10}\b/
  ];

  function extractPhoneNumber(text) {
    if (!text) return "";
    for (const pattern of PHONE_PATTERNS) {
      const match = text.match(pattern);
      if (!match) continue;
      const raw = match[0].trim();
      const cleaned = raw.startsWith("+")
        ? "+" + raw.slice(1).replace(/\D/g, "")
        : raw.replace(/\D/g, "");
      const digits = cleaned.replace(/\D/g, "");
      if (digits.length >= 10 && digits.length <= 15) {
        return cleaned;
      }
    }
    return "";
  }

  function normalizeDisplayName(name) {
    return (name || "").trim().replace(/\s+/g, " ").toLowerCase();
  }

  // WhatsApp Web renders an empty second [role="dialog"] overlay, so we match
  // specifically the dialog that contains participant cells.
  function findParticipantDialog() {
    const dialogs = [...document.querySelectorAll('[role="dialog"]')];
    return dialogs.find(d => d.querySelector('[data-testid="cell-frame-title"]')) || null;
  }

  // Group title and total member count live in the Group Info panel behind Dialog 0.
  function readGroupMetadata() {
    const subtitle = document.querySelector('[data-testid="group-info-top-card-subtitle"]');
    let totalMembership = null;
    if (subtitle) {
      const match = (subtitle.textContent || "").match(/(\d+)\s*(?:members?|participants?)/i);
      if (match) totalMembership = parseInt(match[1], 10);
    }

    const titleEl = document.querySelector('[data-testid="group-info-top-card-title"]') ||
      document.querySelector('[data-testid="group-subject"]');
    const groupName = titleEl ? (titleEl.textContent || "").trim() : "";

    return { totalMembership, groupName };
  }

  function parseParticipantRow(row) {
    const titleEl = row.querySelector('[data-testid="cell-frame-title"]');
    if (!titleEl) return null;

    const spanWithTitle = titleEl.querySelector("span[title]");
    const primaryText = (
      (spanWithTitle && spanWithTitle.getAttribute("title")) ||
      titleEl.innerText ||
      ""
    ).trim();

    if (!primaryText) return null;

    const secondaryEl = row.querySelector('[data-testid="cell-frame-secondary"]');
    const secondaryText = (secondaryEl ? secondaryEl.innerText : "").trim();
    const isAdmin = Boolean(row.querySelector('[data-testid="group-admin-marker"]'));

    const waPhone = extractPhoneNumber(primaryText) || extractPhoneNumber(secondaryText);

    return {
      waDisplayName: primaryText,
      waPhone,
      waSecondaryText: secondaryText,
      waIsAdmin: isAdmin
    };
  }

  function mergeInto(target, incoming) {
    target.waIsAdmin = target.waIsAdmin || incoming.waIsAdmin;
    if (!target.waSecondaryText && incoming.waSecondaryText) {
      target.waSecondaryText = incoming.waSecondaryText;
    }
    if ((!target.waDisplayName || target.waDisplayName === target.waPhone) && incoming.waDisplayName) {
      target.waDisplayName = incoming.waDisplayName;
    }
  }

  const controller = {
    state: "idle", // "idle" | "collecting" | "finished"
    records: new Map(),
    totalMembership: null,
    groupName: "",
    observer: null,
    scanScheduled: false,

    upsertParticipant(parsed, occurrenceIndex) {
      const normName = normalizeDisplayName(parsed.waDisplayName);

      if (parsed.waPhone) {
        const phoneKey = `phone:${parsed.waPhone}`;
        const existingPhoneRec = this.records.get(phoneKey);
        if (existingPhoneRec) {
          mergeInto(existingPhoneRec, parsed);
          return;
        }

        const newRec = {
          id: phoneKey,
          waDisplayName: parsed.waDisplayName,
          waPhone: parsed.waPhone,
          waSecondaryText: parsed.waSecondaryText,
          waIsAdmin: parsed.waIsAdmin,
          phone: parsed.waPhone,
          numberAvailable: true,
          numberSource: "WhatsApp",
          contactMatchStatus: "Not Needed",
          matchedContactName: "",
          matchType: "Direct WhatsApp",
          reviewRequired: false,
          userConfirmed: false,
          suggestions: []
        };

        // Reconcile if a name-only row with the exact normalized display name was seen earlier
        if (normName && parsed.waDisplayName !== parsed.waPhone) {
          const matchingNameOnly = [...this.records.entries()].filter(([, r]) =>
            !r.waPhone && normalizeDisplayName(r.waDisplayName) === normName
          );
          const otherNumberedSameName = [...this.records.values()].filter(r =>
            r.waPhone && normalizeDisplayName(r.waDisplayName) === normName
          );

          if (matchingNameOnly.length === 1 && otherNumberedSameName.length === 0) {
            const [oldKey, oldRec] = matchingNameOnly[0];
            mergeInto(newRec, oldRec);
            this.records.delete(oldKey);
          } else if (matchingNameOnly.length > 0 || otherNumberedSameName.length > 0) {
            newRec.reviewRequired = true;
            newRec.contactMatchStatus = "Ambiguous Duplicate Name (Review)";
            for (const [, r] of matchingNameOnly) {
              r.reviewRequired = true;
              r.contactMatchStatus = "Ambiguous Duplicate Name (Review)";
            }
          }
        }

        this.records.set(phoneKey, newRec);
        return;
      }

      // Name-only row: avoid reintroducing a duplicate if a single numbered record already owns this name
      if (normName) {
        const numberedSameName = [...this.records.values()].filter(r =>
          r.waPhone && normalizeDisplayName(r.waDisplayName) === normName
        );
        const nameOnlySameName = [...this.records.values()].filter(r =>
          !r.waPhone && normalizeDisplayName(r.waDisplayName) === normName
        );

        if (numberedSameName.length === 1 && nameOnlySameName.length === 0 && occurrenceIndex === 0) {
          mergeInto(numberedSameName[0], parsed);
          return;
        }
      }

      const nameKey = `name:${normName}|${parsed.waSecondaryText}#${occurrenceIndex}`;
      const existingNameRec = this.records.get(nameKey);
      if (existingNameRec) {
        mergeInto(existingNameRec, parsed);
        return;
      }

      const numberedSameName = normName
        ? [...this.records.values()].filter(r => r.waPhone && normalizeDisplayName(r.waDisplayName) === normName)
        : [];

      this.records.set(nameKey, {
        id: nameKey,
        waDisplayName: parsed.waDisplayName,
        waPhone: "",
        waSecondaryText: parsed.waSecondaryText,
        waIsAdmin: parsed.waIsAdmin,
        phone: "",
        numberAvailable: false,
        numberSource: "None",
        contactMatchStatus: numberedSameName.length > 0 ? "Ambiguous Duplicate Name (Review)" : "Unmatched",
        matchedContactName: "",
        matchType: "None",
        reviewRequired: numberedSameName.length > 0,
        userConfirmed: false,
        suggestions: []
      });
    },

    scanDialog() {
      const dialog = findParticipantDialog();
      if (!dialog) return false;

      const meta = readGroupMetadata();
      if (this.totalMembership === null && meta.totalMembership !== null) {
        this.totalMembership = meta.totalMembership;
      }
      if (!this.groupName && meta.groupName) {
        this.groupName = meta.groupName;
      }

      // Exclude section-header listitems by requiring cell-frame-title
      const rows = [...dialog.querySelectorAll('[role="listitem"]')]
        .filter(row => row.querySelector('[data-testid="cell-frame-title"]'));

      // Track occurrence index within the current snapshot so two simultaneous
      // participants with identical display names are kept separate.
      const seenNameInSnapshot = new Map();

      for (const row of rows) {
        const parsed = parseParticipantRow(row);
        if (!parsed) continue;

        let occ = 0;
        if (!parsed.waPhone) {
          const base = `${normalizeDisplayName(parsed.waDisplayName)}|${parsed.waSecondaryText}`;
          occ = seenNameInSnapshot.get(base) || 0;
          seenNameInSnapshot.set(base, occ + 1);
        }

        this.upsertParticipant(parsed, occ);
      }
      return true;
    },

    scheduleScan() {
      if (this.scanScheduled || this.state !== "collecting") return;
      this.scanScheduled = true;
      requestAnimationFrame(() => {
        this.scanScheduled = false;
        if (this.state === "collecting") {
          this.scanDialog();
        }
      });
    },

    stopObserver() {
      if (this.observer) {
        this.observer.disconnect();
        this.observer = null;
      }
      this.scanScheduled = false;
    },

    getStatus(error = null) {
      let numbersIdentified = 0;
      let nameOnlyCount = 0;
      let adminCount = 0;
      for (const rec of this.records.values()) {
        if (rec.waPhone) numbersIdentified += 1;
        else nameOnlyCount += 1;
        if (rec.waIsAdmin) adminCount += 1;
      }
      return {
        state: this.state,
        dialogOpen: Boolean(findParticipantDialog()),
        groupName: this.groupName,
        totalMembership: this.totalMembership,
        uniqueEncountered: this.records.size,
        numbersIdentified,
        nameOnlyCount,
        adminCount,
        error
      };
    },

    start() {
      const dialog = findParticipantDialog();
      if (!dialog) {
        return this.getStatus("Participant dialog not found. Open a group's member list first.");
      }

      if (this.state === "collecting") {
        this.scanDialog();
        return this.getStatus();
      }

      this.stopObserver();
      this.records.clear();
      const meta = readGroupMetadata();
      this.totalMembership = meta.totalMembership;
      this.groupName = meta.groupName;
      this.state = "collecting";

      this.scanDialog();

      // WhatsApp Web replaces DOM nodes during scrolling, so childList observation captures new rows
      this.observer = new MutationObserver(() => this.scheduleScan());
      this.observer.observe(dialog, { childList: true, subtree: true });

      return this.getStatus();
    },

    finish() {
      if (this.state === "collecting") {
        this.scanDialog();
        this.stopObserver();
        this.state = "finished";
      }
      return this.getStatus();
    },

    getResults() {
      return {
        status: this.getStatus(),
        records: [...this.records.values()]
      };
    },

    clear() {
      this.stopObserver();
      this.records.clear();
      this.totalMembership = null;
      this.groupName = "";
      this.state = "idle";
      return this.getStatus();
    }
  };

  window.__waParticipantCollector = controller;

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return;

    switch (message.type) {
      case "START":
        sendResponse(controller.start());
        break;
      case "GET_STATUS":
        sendResponse(controller.getStatus());
        break;
      case "FINISH":
        sendResponse(controller.finish());
        break;
      case "GET_RESULTS":
        sendResponse(controller.getResults());
        break;
      case "CLEAR":
        sendResponse(controller.clear());
        break;
      default:
        sendResponse(controller.getStatus(`Unknown message type: ${message.type}`));
    }
  });
})();
