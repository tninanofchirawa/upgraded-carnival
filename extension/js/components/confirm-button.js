// Two-click inline confirmation prevents window.confirm() from closing the Chrome popup.

export function attachTwoStepConfirm(button, defaultLabel, confirmLabel, onConfirm) {
  let timer = null;
  button.addEventListener("click", async () => {
    if (!button.classList.contains("confirming")) {
      button.classList.add("confirming");
      button.textContent = confirmLabel;
      timer = setTimeout(() => {
        button.classList.remove("confirming");
        button.textContent = defaultLabel;
      }, 3500);
      return;
    }
    clearTimeout(timer);
    button.classList.remove("confirming");
    button.textContent = defaultLabel;
    await onConfirm();
  });
}
