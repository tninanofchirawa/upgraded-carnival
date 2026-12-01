// Handles the "Why Scroll?" modal dialog and opening the standalone HTML User Manual.

const openManualBtn = document.getElementById("openManualBtn");
const howItWorksBtn = document.getElementById("howItWorksBtn");
const howItWorksModal = document.getElementById("howItWorksModal");
const closeHowItWorksBtn = document.getElementById("closeHowItWorksBtn");
const closeHowItWorksFooterBtn = document.getElementById("closeHowItWorksFooterBtn");
const openFullManualBtn = document.getElementById("openFullManualBtn");

export function openUserManual() {
  const url = typeof chrome !== "undefined" && chrome.runtime?.getURL
    ? chrome.runtime.getURL("docs/USER_MANUAL.html")
    : "docs/USER_MANUAL.html";
  if (typeof chrome !== "undefined" && chrome.tabs?.create) {
    chrome.tabs.create({ url });
  } else {
    window.open(url, "_blank", "noopener");
  }
}

export function openHowItWorksModal() {
  if (!howItWorksModal) return;
  howItWorksModal.classList.remove("hidden");
  closeHowItWorksBtn?.focus();
}

export function closeHowItWorksModal() {
  if (!howItWorksModal) return;
  howItWorksModal.classList.add("hidden");
  howItWorksBtn?.focus();
}

export function initDialogs() {
  openManualBtn?.addEventListener("click", openUserManual);
  openFullManualBtn?.addEventListener("click", openUserManual);
  howItWorksBtn?.addEventListener("click", openHowItWorksModal);
  closeHowItWorksBtn?.addEventListener("click", closeHowItWorksModal);
  closeHowItWorksFooterBtn?.addEventListener("click", closeHowItWorksModal);

  howItWorksModal?.addEventListener("click", (event) => {
    if (event.target === howItWorksModal) {
      closeHowItWorksModal();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && howItWorksModal && !howItWorksModal.classList.contains("hidden")) {
      closeHowItWorksModal();
    }
  });
}
