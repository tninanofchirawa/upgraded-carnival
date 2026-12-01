import { appState } from "../app/state.js";
import { buildParticipantsCsv } from "../lib/csv.js";
import { buildParticipantWorkbook } from "../lib/xlsx-builder.js";

const exportXlsxBtn = document.getElementById("exportXlsxBtn");
const exportCsvBtn = document.getElementById("exportCsvBtn");
const chkCollected = document.getElementById("chkCollected");
const chkContacts = document.getElementById("chkContacts");
const chkReview = document.getElementById("chkReview");
const chkMissing = document.getElementById("chkMissing");

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function setCheckItem(el, state, text) {
  if (!el) return;
  el.classList.remove("is-done", "is-warn", "is-pending");
  el.classList.add(state);
  const textEl = el.querySelector(".chk-text");
  if (textEl) textEl.textContent = text;
}

export function renderExportControls() {
  const { session, importedContacts } = appState;
  const records = session.records || [];
  const hasRecords = records.length > 0;
  const isFinished = session.state === "finished";
  const missingCount = records.filter(r => !r.numberAvailable).length;
  const reviewCount = records.filter(r => r.reviewRequired).length;

  // Never block export simply because some numbers are missing
  exportXlsxBtn.disabled = !hasRecords;
  exportCsvBtn.disabled = !hasRecords;

  if (!hasRecords) {
    setCheckItem(chkCollected, "is-pending", "Collection finished (no participants collected yet)");
  } else if (isFinished) {
    setCheckItem(chkCollected, "is-done", `Collection finished (${records.length} participants saved)`);
  } else {
    setCheckItem(chkCollected, "is-warn", `Collection still active (${records.length} captured — click Finish Collection first)`);
  }

  if (importedContacts.length > 0) {
    setCheckItem(chkContacts, "is-done", `Google Contacts CSV imported (${importedContacts.length} contacts)`);
  } else if (missingCount > 0) {
    setCheckItem(chkContacts, "is-warn", "Google Contacts CSV not imported (optional — can help fill missing numbers)");
  } else {
    setCheckItem(chkContacts, "is-done", "Contact matching not needed (all numbers already visible)");
  }

  if (!hasRecords) {
    setCheckItem(chkReview, "is-pending", "Review items checked");
  } else if (reviewCount === 0) {
    setCheckItem(chkReview, "is-done", "All review items checked");
  } else {
    setCheckItem(chkReview, "is-warn", `${reviewCount} uncertain match${reviewCount === 1 ? "" : "es"} still need review (you can still export)`);
  }

  if (!hasRecords) {
    setCheckItem(chkMissing, "is-pending", "Missing numbers inspected");
  } else if (missingCount === 0) {
    setCheckItem(chkMissing, "is-done", "All participants have phone numbers");
  } else {
    setCheckItem(chkMissing, "is-warn", `${missingCount} participant${missingCount === 1 ? "" : "s"} without numbers (listed in Missing Numbers sheet)`);
  }
}

export function initExport() {
  exportCsvBtn.addEventListener("click", () => {
    const csv = buildParticipantsCsv(appState.session.records);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `whatsapp_participants_${dateStr}.csv`);
  });

  exportXlsxBtn.addEventListener("click", () => {
    const bytes = buildParticipantWorkbook({
      records: appState.session.records,
      meta: {
        groupName: appState.session.groupName,
        totalMembership: appState.session.totalMembership
      }
    });
    const blob = new Blob([bytes], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    const dateStr = new Date().toISOString().slice(0, 10);
    triggerDownload(blob, `whatsapp_participants_report_${dateStr}.xlsx`);
  });
}
