// Accessible tab navigation with Left/Right arrow-key support and programmatic switching.

export function activateTabByName(tabName) {
  const tabButtons = [...document.querySelectorAll(".tab")];
  const targetBtn = tabButtons.find(b => b.dataset.tab === tabName);
  if (!targetBtn) return;

  tabButtons.forEach(b => {
    const active = b === targetBtn;
    b.classList.toggle("active", active);
    b.setAttribute("aria-selected", String(active));
  });

  document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
  const targetPanel = document.getElementById(`tab-${tabName}`);
  if (targetPanel) {
    targetPanel.classList.add("active");
  }
}

export function initTabs() {
  const tabButtons = [...document.querySelectorAll(".tab")];

  tabButtons.forEach((tabBtn, index) => {
    tabBtn.addEventListener("click", () => activateTabByName(tabBtn.dataset.tab));
    tabBtn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        const next = tabButtons[(index + 1) % tabButtons.length];
        next.focus();
        activateTabByName(next.dataset.tab);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        const prev = tabButtons[(index - 1 + tabButtons.length) % tabButtons.length];
        prev.focus();
        activateTabByName(prev.dataset.tab);
      }
    });
  });
}
