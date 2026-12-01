import { appState } from "../app/state.js";
import { showAlert } from "../components/alerts.js";
import { attachTwoStepConfirm } from "../components/confirm-button.js";
import { activateTabByName } from "../components/tabs.js";
import { parseGoogleContactsCsv } from "../lib/csv.js";
import { clearContactsStorage, saveContactsToStorage, saveSessionToStorage } from "../services/storage.js";
import { runMatchingOnSession } from "./collection.js";

const contactsFileInput = document.getElementById("contactsFileInput");
const contactsPickerTitle = document.getElementById("contactsPickerTitle");
const contactsStats = document.getElementById("contactsStats");
const clearContactsBtn = document.getElementById("clearContactsBtn");
const contactsNextWrap = document.getElementById("contactsNextWrap");
const contactsNextBtn = document.getElementById("contactsNextBtn");

export function renderContactsUI() {
  const hasContacts = Boolean(appState.contactsMeta && appState.importedContacts.length > 0);

  if (!hasContacts) {
    contactsStats.textContent = "No Google Contacts CSV imported yet.";
    contactsStats.classList.remove("is-loaded");
    if (contactsPickerTitle) contactsPickerTitle.textContent = "Import Google Contacts CSV";
    clearContactsBtn.disabled = true;
    contactsNextWrap?.classList.add("hidden");
    return;
  }

  const meta = appState.contactsMeta;
  const contacts = appState.importedContacts;
  const contactCount = meta.contactCount ?? contacts.length;
  const withPhoneCount = meta.withPhoneCount ?? contacts.filter(c => (c.phones || []).length > 0).length;
  const phoneCount = meta.phoneCount ?? contacts.reduce((sum, c) => sum + (c.phones || []).length, 0);
  const multiPhoneCount = meta.multiPhoneCount ?? contacts.filter(c => (c.phones || []).length > 1).length;
  const withoutPhoneCount = meta.withoutPhoneCount ?? contacts.filter(c => (c.phones || []).length === 0).length;

  const filePart = meta.fileName ? ` from "${meta.fileName}"` : "";
  const datePart = meta.importedAt ? ` on ${new Date(meta.importedAt).toLocaleString()}` : "";
  contactsStats.textContent =
    `Imported ${contactCount} contacts${filePart}${datePart} — ` +
    `${withPhoneCount} with phone numbers (${phoneCount} total numbers extracted), ` +
    `${multiPhoneCount} with multiple numbers, ${withoutPhoneCount} without phone numbers.`;
  contactsStats.classList.add("is-loaded");
  if (contactsPickerTitle) contactsPickerTitle.textContent = "Replace Google Contacts CSV";
  clearContactsBtn.disabled = false;

  if (contactsNextWrap && contactsNextBtn) {
    if (appState.session.records.length > 0 && appState.session.state !== "collecting") {
      const reviewCount = appState.session.records.filter(r => r.reviewRequired).length;
      contactsNextWrap.classList.remove("hidden");
      if (reviewCount > 0) {
        contactsNextBtn.textContent = `Review ${reviewCount} Uncertain Match${reviewCount === 1 ? "" : "es"}`;
        contactsNextBtn.dataset.targetTab = "review";
      } else {
        contactsNextBtn.textContent = "Go to Export Reports";
        contactsNextBtn.dataset.targetTab = "export";
      }
    } else {
      contactsNextWrap.classList.add("hidden");
    }
  }
}

export function initContacts(refreshAll) {
  contactsFileInput.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseGoogleContactsCsv(text);
      const withPhoneCount = parsed.filter(c => c.phones.length > 0).length;
      const phoneCount = parsed.reduce((sum, c) => sum + c.phones.length, 0);
      const multiPhoneCount = parsed.filter(c => c.phones.length > 1).length;
      const withoutPhoneCount = parsed.filter(c => c.phones.length === 0).length;

      appState.importedContacts = parsed;
      appState.contactsMeta = {
        fileName: file.name,
        contactCount: parsed.length,
        withPhoneCount,
        phoneCount,
        multiPhoneCount,
        withoutPhoneCount,
        importedAt: new Date().toISOString()
      };

      await saveContactsToStorage(appState.importedContacts, appState.contactsMeta);

      if (appState.session.records.length > 0 && appState.session.state !== "collecting") {
        runMatchingOnSession();
        await saveSessionToStorage(appState.session);
      }

      refreshAll();
      showAlert(`Imported ${parsed.length} contacts (${phoneCount} phone numbers).`, true);
    } catch (err) {
      showAlert(`Contacts import failed: ${err.message}`);
    } finally {
      contactsFileInput.value = "";
    }
  });

  contactsNextBtn?.addEventListener("click", () => {
    const target = contactsNextBtn.dataset.targetTab || "review";
    activateTabByName(target);
  });

  attachTwoStepConfirm(clearContactsBtn, "Clear Imported Contacts", "Confirm Clear?", async () => {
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
