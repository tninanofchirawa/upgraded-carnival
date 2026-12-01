// Central in-memory popup state shared across feature modules.

export const appState = {
  activeTabId: null,
  isWhatsAppTab: false,
  session: {
    state: "idle", // "idle" | "collecting" | "finished"
    dialogOpen: false,
    groupName: "",
    totalMembership: null,
    records: [],
    error: null
  },
  importedContacts: [],
  contactsMeta: null
};

export function resetSessionState() {
  appState.session = {
    state: "idle",
    dialogOpen: false,
    groupName: "",
    totalMembership: null,
    records: [],
    error: null
  };
}
