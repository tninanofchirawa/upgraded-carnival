import { appState } from "../app/state.js";
import { showAlert } from "../components/alerts.js";
import { attachTwoStepConfirm } from "../components/confirm-button.js";
import { activateTabByName } from "../components/tabs.js";
import { enrichParticipantsWithContacts } from "../lib/matcher.js";
import { saveSessionToStorage } from "../services/storage.js";
import { injectCollector, sendCollectorMessage } from "../services/tab-bridge.js";
import { clearCurrentSession } from "./dashboard.js";

const startBtn = document.getElementById("startBtn");
const finishBtn = document.getElementById("finishBtn");
const clearSessionBtn = document.getElementById("clearSessionBtn");
const runMatchBtn = document.getElementById("runMatchBtn");

const contextualGuide = document.getElementById("contextualGuide");
const contextualGuideTitle = document.getElementById("contextualGuideTitle");
const contextualGuideText = document.getElementById("contextualGuideText");
const contextualGuideActions = document.getElementById("contextualGuideActions");
const contextualNextBtn = document.getElementById("contextualNextBtn");
const contextualAltBtn = document.getElementById("contextualAltBtn");

let primaryNextTab = "contacts";
let altNextTab = "review";

export function renderCollectionControls() {
  const { isWhatsAppTab, session, importedContacts } = appState;
  const isCollecting = session.state === "collecting";
  const hasRecords = session.records.length > 0;
  const missing = session.records.filter(r => !r.numberAvailable).length;
  const reviewCount = session.records.filter(r => r.reviewRequired).length;

  startBtn.disabled = !isWhatsAppTab || isCollecting;
  finishBtn.disabled = !isWhatsAppTab || !isCollecting;
  clearSessionBtn.disabled = !hasRecords && session.state === "idle";
  runMatchBtn.disabled = !hasRecords || isCollecting;

  startBtn.classList.toggle("primary", !isCollecting && session.state !== "finished");
  finishBtn.classList.toggle("primary", isCollecting);

  if (!contextualGuide) return;

  contextualGuide.classList.remove("is-active", "is-warning", "is-success");
  contextualGuideActions?.classList.add("hidden");
  contextualAltBtn?.classList.add("hidden");

  if (!isWhatsAppTab && !hasRecords) {
    contextualGuide.classList.add("is-warning");
    contextualGuideTitle.textContent = "Step 1: Open WhatsApp Web";
    contextualGuideText.textContent =
      "Open https://web.whatsapp.com/ in Chrome, sign in, open your group, click the group name at the top, and open the Participants list.";
    return;
  }

  if (isCollecting) {
    contextualGuide.classList.add("is-active");
    contextualGuideTitle.textContent = `Collecting participants — ${session.records.length} captured so far`;
    contextualGuideText.textContent =
      "Collection has started. Return to WhatsApp and scroll steadily through the participant list from top to bottom. When you reach the bottom, reopen this extension and click Finish Collection & Save Results.";
    return;
  }

  if (session.state === "finished" && hasRecords) {
    contextualGuide.classList.add("is-success");
    contextualGuideActions?.classList.remove("hidden");

    if (missing > 0 && importedContacts.length === 0) {
      contextualGuideTitle.textContent = `Collection complete (${session.records.length} participants)`;
      contextualGuideText.textContent =
        `${missing} participant${missing === 1 ? " does" : "s do"} not have visible phone numbers. Import a Google Contacts CSV to find matching numbers, or review them manually.`;
      primaryNextTab = "contacts";
      contextualNextBtn.textContent = "Import Google Contacts CSV";
      altNextTab = "review";
      contextualAltBtn.textContent = "Enter Numbers Manually";
      contextualAltBtn.classList.remove("hidden");
    } else if (reviewCount > 0) {
      contextualGuideTitle.textContent = `Collection complete — ${reviewCount} match${reviewCount === 1 ? "" : "es"} need review`;
      contextualGuideText.textContent =
        "Some participants have multiple possible contacts, multiple phone numbers, or similar names. Confirm them in Review Matches before downloading your report.";
      primaryNextTab = "review";
      contextualNextBtn.textContent = "Review Uncertain Matches";
      altNextTab = "export";
      contextualAltBtn.textContent = "Go to Export Reports";
      contextualAltBtn.classList.remove("hidden");
    } else {
      contextualGuideTitle.textContent = `Collection complete (${session.records.length} participants)`;
      contextualGuideText.textContent =
        "Your participant list is saved and ready. You can review the summary on Dashboard or download your Excel workbook in Export Reports.";
      primaryNextTab = "export";
      contextualNextBtn.textContent = "Go to Export Reports";
      altNextTab = "dashboard";
      contextualAltBtn.textContent = "View Dashboard Summary";
      contextualAltBtn.classList.remove("hidden");
    }
    return;
  }

  if (session.dialogOpen) {
    contextualGuide.classList.add("is-active");
    contextualGuideTitle.textContent = "Participant list detected — Ready to collect";
    contextualGuideText.textContent =
      "Click Start Collecting Participants below. Then return to WhatsApp and scroll steadily from the top of the participant list to the bottom.";
  } else {
    contextualGuideTitle.textContent = "Open the group's Participants list first";
    contextualGuideText.textContent =
      "In WhatsApp Web, open a group, click its name at the top, and click the members count (e.g., '120 members'). Then click Start Collecting Participants.";
  }
}

export function runMatchingOnSession() {
  if (appState.session.records.length === 0) return;
  appState.session.records = enrichParticipantsWithContacts(
    appState.session.records,
    appState.importedContacts
  );
}

export function initCollection(refreshAll) {
  startBtn.addEventListener("click", async () => {
    try {
      await injectCollector(appState.activeTabId);
      const status = await sendCollectorMessage(appState.activeTabId, "START");
      const res = await sendCollectorMessage(appState.activeTabId, "GET_RESULTS");
      appState.session = {
        state: status.state,
        dialogOpen: status.dialogOpen,
        groupName: status.groupName,
        totalMembership: status.totalMembership,
        records: res.records || [],
        error: status.error
      };
      refreshAll();
    } catch (err) {
      appState.session.error = `Could not start collection: ${err.message}`;
      refreshAll();
    }
  });

  finishBtn.addEventListener("click", async () => {
    try {
      const status = await sendCollectorMessage(appState.activeTabId, "FINISH");
      const res = await sendCollectorMessage(appState.activeTabId, "GET_RESULTS");
      appState.session = {
        state: status.state,
        dialogOpen: status.dialogOpen,
        groupName: status.groupName,
        totalMembership: status.totalMembership,
        records: res.records || [],
        error: status.error
      };
      runMatchingOnSession();
      await saveSessionToStorage(appState.session);
      refreshAll();
    } catch (err) {
      appState.session.error = `Could not finish collection: ${err.message}`;
      refreshAll();
    }
  });

  runMatchBtn.addEventListener("click", async () => {
    runMatchingOnSession();
    await saveSessionToStorage(appState.session);
    refreshAll();
    showAlert("Contact matching re-run complete.", true);
  });

  attachTwoStepConfirm(clearSessionBtn, "Clear Session", "Confirm Clear?", async () => {
    await clearCurrentSession(refreshAll);
  });

  contextualNextBtn?.addEventListener("click", () => activateTabByName(primaryNextTab));
  contextualAltBtn?.addEventListener("click", () => activateTabByName(altNextTab));
}
