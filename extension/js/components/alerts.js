// Non-blocking error and success banner inside the popup.

const alertBox = document.getElementById("alertBox");

export function showAlert(message, isSuccess = false) {
  if (!message) {
    alertBox.classList.add("hidden");
    alertBox.classList.remove("success");
    alertBox.textContent = "";
    return;
  }
  alertBox.textContent = message;
  alertBox.classList.remove("hidden");
  alertBox.classList.toggle("success", isSuccess);
}
