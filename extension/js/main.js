import { appState } from "./app/state.js";
import { initDialogs } from "./components/dialogs.js";
import { initTabs } from "./components/tabs.js";
import { initWorkflowStepper, renderWorkflowStepper } from "./components/workflow.js";
import { initCollection, renderCollectionControls, runMatchingOnSession } from "./features/collection.js";
import { initContacts, renderContactsUI } from "./features/contacts.js";
import { initDashboard, renderDashboard } from "./features/dashboard.js";
import { initExport, renderExportControls } from "./features/export.js";
import { renderReviewTab } from "./features/review.js";
import { loadPersistedData, saveSessionToStorage } from "./services/storage.js";
import { getActiveWhatsAppTab, sendCollectorMessage } from "./services/tab-bridge.js";

function refreshAll() {
  renderWorkflowStepper();
  renderContactsUI();
  renderDashboard();
  renderCollectionControls();
  renderReviewTab(refreshAll);
  renderExportControls();
}

async function init() {
  initTabs();
  initDialogs();
  initWorkflowStepper();
  initDashboard(refreshAll);
  initCollection(refreshAll);
  initContacts(refreshAll);
  initExport();

  const { contacts, contactsMeta, savedSession } = await loadPersistedData();
  appState.importedContacts = contacts;
  appState.contactsMeta = contactsMeta;

  const { tabId, isWhatsApp } = await getActiveWhatsAppTab();
  appState.activeTabId = tabId;
  appState.isWhatsAppTab = isWhatsApp;

  let loadedFromTab = false;
  if (isWhatsApp && tabId) {
    try {
      const res = await sendCollectorMessage(tabId, "GET_RESULTS");
      if (res && res.status && (res.status.state !== "idle" || res.records.length > 0)) {
        appState.session = {
          state: res.status.state,
          dialogOpen: res.status.dialogOpen,
          groupName: res.status.groupName,
          totalMembership: res.status.totalMembership,
          records: res.records,
          error: res.status.error
        };
        if (appState.session.state === "finished") {
          runMatchingOnSession();
          await saveSessionToStorage(appState.session);
        }
        loadedFromTab = true;
      }
    } catch {
      // collector.js has not been injected into this WhatsApp tab yet
    }
  }

  // Recover last finished session from chrome.storage.local if tab has no active session
  if (!loadedFromTab && savedSession && savedSession.records && savedSession.records.length > 0) {
    appState.session = {
      state: savedSession.state || "finished",
      dialogOpen: false,
      groupName: savedSession.groupName || "",
      totalMembership: savedSession.totalMembership ?? null,
      records: savedSession.records,
      error: null
    };
  }

  if (!isWhatsApp && appState.session.records.length === 0) {
    appState.session.error = "Open https://web.whatsapp.com/ in your active Chrome tab to collect participants.";
  }

  refreshAll();
}

init();
