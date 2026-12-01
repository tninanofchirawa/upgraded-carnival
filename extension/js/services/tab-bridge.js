// Bridge between the popup and the self-contained collector.js injected into WhatsApp Web.

const COLLECTOR_PATH = "js/injected/collector.js";

export async function getActiveWhatsAppTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const isWhatsApp = Boolean(tab && tab.id && tab.url && tab.url.startsWith("https://web.whatsapp.com/"));
  return {
    tabId: isWhatsApp ? tab.id : null,
    isWhatsApp
  };
}

export async function injectCollector(tabId) {
  // collector.js guards against duplicate initialization on window.__waParticipantCollector
  await chrome.scripting.executeScript({
    target: { tabId },
    files: [COLLECTOR_PATH]
  });
}

export async function sendCollectorMessage(tabId, type) {
  return chrome.tabs.sendMessage(tabId, { type });
}
