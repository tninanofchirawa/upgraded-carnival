import { appState } from "../app/state.js";
import { showAlert } from "../components/alerts.js";
import { normalizePhone } from "../lib/csv.js";
import { saveSessionToStorage } from "../services/storage.js";

const reviewSummary = document.getElementById("reviewSummary");
const reviewList = document.getElementById("reviewList");

function describeReviewReason(rec) {
  const status = rec.contactMatchStatus;
  switch (status) {
    case "Multiple Matches (Review)":
      return "Multiple Google Contacts match this name";
    case "Multiple Numbers (Review)": {
      const count = rec.suggestions?.[0]?.phones?.length;
      return count > 1
        ? `Matched contact has ${count} phone numbers — choose the right one`
        : "Matched contact has multiple phone numbers";
    }
    case "Suggested (Review)":
      return "Similar name suggestion — please confirm";
    case "Duplicate WA Name (Review)":
    case "Ambiguous Duplicate Name (Review)":
      return "Same name appears multiple times — verify carefully";
    case "Unmatched":
      return "No phone number found yet";
    case "Rejected / Unmatched":
      return "Left unmatched";
    default:
      return status || "Needs review";
  }
}

export function renderReviewTab(refreshAll) {
  const candidates = appState.session.records.filter(r => r.reviewRequired || !r.numberAvailable);
  reviewList.innerHTML = "";

  if (appState.session.records.length === 0) {
    reviewSummary.textContent = "Collect participants first to review uncertain matches or enter missing numbers.";
    return;
  }

  if (candidates.length === 0) {
    reviewSummary.textContent = "All collected participants have resolved numbers and require no manual review.";
    return;
  }

  const needReviewCount = appState.session.records.filter(r => r.reviewRequired).length;
  reviewSummary.textContent =
    `${needReviewCount} record(s) flagged for review, ${candidates.length} total unresolved or missing numbers. Leaving an unverified participant unmatched is always okay.`;

  for (const rec of candidates) {
    const item = document.createElement("div");
    item.className = "review-item";

    const head = document.createElement("div");
    head.className = "review-head";
    const nameSpan = document.createElement("span");
    nameSpan.className = "review-name";
    nameSpan.textContent = rec.waDisplayName + (rec.waIsAdmin ? " (Admin)" : "");

    const reasonSpan = document.createElement("span");
    reasonSpan.className = "review-reason";
    reasonSpan.textContent = describeReviewReason(rec);
    reasonSpan.title = rec.contactMatchStatus;
    head.append(nameSpan, reasonSpan);
    item.appendChild(head);

    const metaParts = [`Number source: ${rec.numberSource || "None"}`];
    if (rec.waSecondaryText) {
      metaParts.push(`WhatsApp secondary text: ${rec.waSecondaryText}`);
    }
    const sub = document.createElement("div");
    sub.className = "review-sub";
    sub.textContent = metaParts.join("  •  ");
    item.appendChild(sub);

    const controls = document.createElement("div");
    controls.className = "review-controls";

    const options = [];
    for (const contact of rec.suggestions || []) {
      const contactDisplay = contact.fullName || contact.name || "Unnamed Contact";
      for (const p of contact.phones || []) {
        const resolvedPhone = p.normalized || p.value || "";
        const displayNum = p.original || p.formatted || resolvedPhone;
        const phoneLabel = p.label || "Phone";
        if (!resolvedPhone) continue;
        options.push({
          contactName: contactDisplay,
          phone: resolvedPhone,
          label: `${contactDisplay} — ${phoneLabel}: ${displayNum}`
        });
      }
    }

    let selectEl = null;
    if (options.length > 0) {
      const selectLabel = document.createElement("label");
      selectLabel.className = "review-field-label";
      selectLabel.textContent = "Suggested Google Contacts:";
      selectEl = document.createElement("select");
      for (const opt of options) {
        const o = document.createElement("option");
        o.value = JSON.stringify({ contactName: opt.contactName, phone: opt.phone });
        o.textContent = opt.label;
        selectEl.appendChild(o);
      }
      selectLabel.appendChild(selectEl);
      controls.appendChild(selectLabel);
    }

    const manualLabel = document.createElement("label");
    manualLabel.className = "review-field-label";
    manualLabel.textContent = options.length > 0 ? "Or enter phone number manually:" : "Enter phone number manually (if known and verified):";

    const manualInput = document.createElement("input");
    manualInput.type = "text";
    manualInput.placeholder = "e.g. +919876543210";
    if (rec.phone && rec.numberSource === "Manual") {
      manualInput.value = rec.phone;
    }
    manualLabel.appendChild(manualInput);
    controls.appendChild(manualLabel);

    const btns = document.createElement("div");
    btns.className = "review-btns";

    if (selectEl) {
      const acceptBtn = document.createElement("button");
      acceptBtn.type = "button";
      acceptBtn.className = "btn primary small";
      acceptBtn.textContent = "Accept Selected Match";
      acceptBtn.addEventListener("click", async () => {
        const chosen = JSON.parse(selectEl.value);
        rec.phone = chosen.phone;
        rec.numberAvailable = true;
        rec.numberSource = "Google Contacts";
        rec.contactMatchStatus = "Confirmed";
        rec.matchedContactName = chosen.contactName;
        rec.reviewRequired = false;
        rec.userConfirmed = true;
        rec.suggestions = [];
        await saveSessionToStorage(appState.session);
        refreshAll();
      });
      btns.appendChild(acceptBtn);
    }

    const saveManualBtn = document.createElement("button");
    saveManualBtn.type = "button";
    saveManualBtn.className = "btn small";
    saveManualBtn.textContent = "Save Manual Number";
    saveManualBtn.addEventListener("click", async () => {
      const normalized = normalizePhone(manualInput.value);
      if (!normalized) {
        showAlert("Enter a valid phone number (7–15 digits, optional leading +).");
        return;
      }
      rec.phone = normalized;
      rec.numberAvailable = true;
      rec.numberSource = "Manual";
      rec.contactMatchStatus = "Manual Entry";
      rec.matchedContactName = "";
      rec.matchType = "Manual";
      rec.reviewRequired = false;
      rec.userConfirmed = true;
      rec.suggestions = [];
      await saveSessionToStorage(appState.session);
      refreshAll();
    });
    btns.appendChild(saveManualBtn);

    if (rec.reviewRequired) {
      const rejectBtn = document.createElement("button");
      rejectBtn.type = "button";
      rejectBtn.className = "btn small secondary";
      rejectBtn.textContent = "Leave Unmatched";
      rejectBtn.addEventListener("click", async () => {
        rec.phone = "";
        rec.numberAvailable = false;
        rec.numberSource = "None";
        rec.contactMatchStatus = "Rejected / Unmatched";
        rec.matchedContactName = "";
        rec.reviewRequired = false;
        rec.userConfirmed = true;
        rec.suggestions = [];
        await saveSessionToStorage(appState.session);
        refreshAll();
      });
      btns.appendChild(rejectBtn);
    }

    controls.appendChild(btns);
    item.appendChild(controls);
    reviewList.appendChild(item);
  }
}
