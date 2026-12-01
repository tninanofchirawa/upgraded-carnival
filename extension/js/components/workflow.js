import { appState } from "../app/state.js";
import { activateTabByName } from "./tabs.js";

/**
 * Computes the user's current position in the 5-step workflow and returns
 * plain-language status + next recommended action.
 */
export function getWorkflowState() {
  const { isWhatsAppTab, session, importedContacts } = appState;
  const records = session.records || [];
  const total = records.length;
  const available = records.filter(r => r.numberAvailable).length;
  const missing = total - available;
  const reviewCount = records.filter(r => r.reviewRequired).length;
  const hasContacts = (importedContacts || []).length > 0;

  // Step 1: Open WhatsApp Group
  if (session.state === "idle" && total === 0) {
    if (!isWhatsAppTab) {
      return {
        currentStep: 1,
        badgeText: "Waiting for WhatsApp",
        badgeClass: "ready",
        statusTitle: "Open WhatsApp Web first",
        statusDesc: "Open web.whatsapp.com in your active Chrome tab, open your group, click the group name, and open the Participants list.",
        nextTab: "collection",
        nextBtnLabel: ""
      };
    }
    if (!session.dialogOpen) {
      return {
        currentStep: 1,
        badgeText: "Waiting for participant list",
        badgeClass: "ready",
        statusTitle: "Open the group's Participants list",
        statusDesc: "In WhatsApp Web, open the group, click its name at the top, and click the members count (e.g., '120 members') so the list is visible.",
        nextTab: "collection",
        nextBtnLabel: ""
      };
    }
    return {
      currentStep: 2,
      badgeText: "Ready to collect",
      badgeClass: "ready",
      statusTitle: "Participant list detected — Ready to collect",
      statusDesc: "Click 'Start Collecting Participants' below, then return to WhatsApp and scroll steadily from top to bottom.",
      nextTab: "collection",
      nextBtnLabel: "Go to Collection"
    };
  }

  // Step 2: Collecting
  if (session.state === "collecting") {
    return {
      currentStep: 2,
      badgeText: "Collecting participants",
      badgeClass: "collecting",
      statusTitle: `Collecting participants (${total} captured so far)`,
      statusDesc: "Keep scrolling through the WhatsApp participant list from top to bottom. When you reach the bottom, click 'Finish Collection & Save Results'.",
      nextTab: "collection",
      nextBtnLabel: "Finish Collection"
    };
  }

  // Finished with records
  if (missing > 0 && !hasContacts && reviewCount === 0) {
    return {
      currentStep: 3,
      badgeText: "Results saved",
      badgeClass: "finished",
      statusTitle: `Collection finished — ${missing} name${missing === 1 ? "" : "s"} missing phone numbers`,
      statusDesc: "Import a Google Contacts CSV to find missing numbers automatically, or enter known numbers in Review Matches.",
      nextTab: "contacts",
      nextBtnLabel: "Add Google Contacts CSV"
    };
  }

  if (reviewCount > 0) {
    return {
      currentStep: 4,
      badgeText: "Review needed",
      badgeClass: "review",
      statusTitle: `${reviewCount} match${reviewCount === 1 ? "" : "es"} need your confirmation`,
      statusDesc: "Open Review Matches to confirm suggested contacts, enter numbers manually, or leave unverified entries unmatched.",
      nextTab: "review",
      nextBtnLabel: "Review Uncertain Matches"
    };
  }

  if (missing > 0) {
    return {
      currentStep: 4,
      badgeText: "Results saved",
      badgeClass: "finished",
      statusTitle: `Ready to review or export (${available} of ${total} have numbers)`,
      statusDesc: "You can add any known missing numbers in Review Matches, or go straight to Export Reports to download your Excel workbook.",
      nextTab: "export",
      nextBtnLabel: "Go to Export Reports"
    };
  }

  return {
    currentStep: 5,
    badgeText: "Results saved",
    badgeClass: "finished",
    statusTitle: `All ${total} participants are ready to export`,
    statusDesc: "Download your 6-sheet Excel Report (.xlsx) or Clean CSV from the Export Reports tab.",
    nextTab: "export",
    nextBtnLabel: "Go to Export Reports"
  };
}

export function renderWorkflowStepper() {
  const wf = getWorkflowState();
  const steps = [...document.querySelectorAll(".wf-step")];

  steps.forEach((el) => {
    const stepNum = Number(el.dataset.step);
    el.classList.remove("is-done", "is-current", "is-upcoming");
    if (stepNum < wf.currentStep) {
      el.classList.add("is-done");
      el.removeAttribute("aria-current");
    } else if (stepNum === wf.currentStep) {
      el.classList.add("is-current");
      el.setAttribute("aria-current", "step");
    } else {
      el.classList.add("is-upcoming");
      el.removeAttribute("aria-current");
    }
  });
}

export function initWorkflowStepper() {
  const steps = [...document.querySelectorAll(".wf-step")];
  steps.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.targetTab;
      if (target) activateTabByName(target);
    });
  });
}
