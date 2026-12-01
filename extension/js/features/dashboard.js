import { appState, resetSessionState } from "../app/state.js";
import { showAlert } from "../components/alerts.js";
import { attachTwoStepConfirm } from "../components/confirm-button.js";
import { activateTabByName } from "../components/tabs.js";
import { getWorkflowState } from "../components/workflow.js";
import { clearAllStorage, clearContactsStorage, clearSessionStorage, saveSessionToStorage } from "../services/storage.js";
import { sendCollectorMessage } from "../services/tab-bridge.js";

const stateBadge = document.getElementById("stateBadge");
const groupLabel = document.getElementById("groupLabel");
const reviewPill = document.getElementById("reviewPill");

const mTotal = document.getElementById("mTotal");
const mAvailable = document.getElementById("mAvailable");
const mMissing = document.getElementById("mMissing");
const mAdmins = document.getElementById("mAdmins");
const mMatched = document.getElementById("mMatched");
const mReview = document.getElementById("mReview");
const refCount = document.getElementById("refCount");
const completenessText = document.getElementById("completenessText");

const dashNextTitle = document.getElementById("dashNextTitle");
const dashNextDesc = document.getElementById("dashNextDesc");
const dashNextBtn = document.getElementById("dashNextBtn");

const dashClearSessionBtn = document.getElementById("dashClearSessionBtn");
const dashClearContactsBtn = document.getElementById("dashClearContactsBtn");
const dashClearAllBtn = document.getElementById("dashClearAllBtn");

let currentNextTab = "collection";

export function renderDashboard() {
  const { session, isWhatsAppTab } = appState;
  const recs = session.records;
  const total = recs.length;
  const available = recs.filter(r => r.numberAvailable).length;
  const missing = total - available;
  const admins = recs.filter(r => r.waIsAdmin).length;
  const matched = recs.filter(r => r.numberSource === "Google Contacts" || r.numberSource === "Manual").length;
  const reviewCount = recs.filter(r => r.reviewRequired).length;

  mTotal.textContent = String(total);
  mAvailable.textContent = String(available);
  mMissing.textContent = String(missing);
  mAdmins.textContent = String(admins);
  mMatched.textContent = String(matched);
  mReview.textContent = String(reviewCount);

  if (reviewCount > 0) {
    reviewPill.textContent = String(reviewCount);
    reviewPill.classList.remove("hidden");
  } else {
    reviewPill.classList.add("hidden");
  }

  groupLabel.textContent = session.groupName || "Local-first participant collection & reporting";
  groupLabel.title = session.groupName || "";
  refCount.textContent = session.totalMembership !== null ? String(session.totalMembership) : "Unknown";

  const wf = getWorkflowState();

  if (session.error) {
    stateBadge.textContent = "Action needed";
    stateBadge.className = "badge error";
    showAlert(session.error);
  } else {
    stateBadge.textContent = wf.badgeText;
    stateBadge.className = `badge ${wf.badgeClass}`;
    showAlert(null);
  }

  if (dashNextTitle && dashNextDesc && dashNextBtn) {
    dashNextTitle.textContent = wf.statusTitle;
    dashNextDesc.textContent = wf.statusDesc;
    currentNextTab = wf.nextTab || "collection";
    if (wf.nextBtnLabel) {
      dashNextBtn.textContent = wf.nextBtnLabel;
      dashNextBtn.classList.remove("hidden");
    } else {
      dashNextBtn.textContent = "Go to Collection";
      dashNextBtn.classList.remove("hidden");
    }
  }

  if (total === 0) {
    completenessText.textContent = "Open a group's participant list on WhatsApp Web and start collection.";
  } else if (session.totalMembership !== null && total < session.totalMembership) {
    completenessText.textContent = `Collected ${total} of ${session.totalMembership} reference members. Scrolling to the bottom helps, but the group count is only a reference—not proof every member was captured.`;
  } else {
    completenessText.textContent = "The WhatsApp group member count is shown as a reference only and does not guarantee every participant or phone number was captured.";
  }

  dashClearSessionBtn.disabled = total === 0 && session.state === "idle";
  if (dashClearContactsBtn) {
    dashClearContactsBtn.disabled = appState.importedContacts.length === 0;
  }
  dashClearAllBtn.disabled = false;
}

export async function clearCurrentSession(refreshAll) {
  if (appState.isWhatsAppTab && appState.activeTabId) {
    try {
      await sendCollectorMessage(appState.activeTabId, "CLEAR");
    } catch {
      // Ignore if collector.js was never injected into the active tab
    }
  }
  resetSessionState();
  await clearSessionStorage();
  refreshAll();
}

export function initDashboard(refreshAll) {
  dashNextBtn?.addEventListener("click", () => {
    activateTabByName(currentNextTab);
  });

  attachTwoStepConfirm(dashClearSessionBtn, "Clear Current / Saved Session", "Confirm Clear Session?", async () => {
    await clearCurrentSession(refreshAll);
    showAlert("Current and saved participant session cleared.", true);
  });

  if (dashClearContactsBtn) {
    attachTwoStepConfirm(dashClearContactsBtn, "Clear Imported Contacts", "Confirm Clear Contacts?", async () => {
      appState.importedContacts = [];
      appState.contactsMeta = null;
      for (const rec of appState.session.records) {
        rec.suggestions = [];
      }
      await clearContactsStorage();
      if (appState.session.records.length > 0 && appState.session.state !== "collecting") {
        await saveSessionToStorage(appState.session);
      }
      refreshAll();
      showAlert("Imported Google Contacts cleared.", true);
    });
  }

  attachTwoStepConfirm(
    dashClearAllBtn,
    "Clear All Extension Data",
    "Delete sessions, contacts & active tab data?",
    async () => {
      await clearCurrentSession(refreshAll);
      appState.importedContacts = [];
      appState.contactsMeta = null;
      const isVerifiedEmpty = await clearAllStorage();
      refreshAll();
      if (isVerifiedEmpty) {
        showAlert(
          "All extension-owned data cleared (saved sessions, imported contacts, and active tab collection).",
          true
        );
      } else {
        showAlert("Some extension storage entries could not be verified as empty. Please retry.");
      }
    }
  );
}
