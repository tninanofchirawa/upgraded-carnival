// Wrapper around chrome.storage.local for contacts and finished session recovery.

const STORAGE_KEYS = {
  CONTACTS: "googleContacts",
  CONTACTS_META: "googleContactsMeta",
  SESSION: "savedParticipantSession"
};

export async function loadPersistedData() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.CONTACTS,
    STORAGE_KEYS.CONTACTS_META,
    STORAGE_KEYS.SESSION
  ]);
  return {
    contacts: data[STORAGE_KEYS.CONTACTS] || [],
    contactsMeta: data[STORAGE_KEYS.CONTACTS_META] || null,
    savedSession: data[STORAGE_KEYS.SESSION] || null
  };
}

export async function saveSessionToStorage(session) {
  if (session.records.length === 0 && session.state === "idle") {
    await chrome.storage.local.remove(STORAGE_KEYS.SESSION);
    return;
  }
  await chrome.storage.local.set({
    [STORAGE_KEYS.SESSION]: {
      state: session.state,
      groupName: session.groupName,
      totalMembership: session.totalMembership,
      records: session.records,
      savedAt: new Date().toISOString()
    }
  });
}

export async function clearSessionStorage() {
  await chrome.storage.local.remove(STORAGE_KEYS.SESSION);
}

export async function saveContactsToStorage(contacts, meta) {
  await chrome.storage.local.set({
    [STORAGE_KEYS.CONTACTS]: contacts,
    [STORAGE_KEYS.CONTACTS_META]: meta
  });
}

export async function clearContactsStorage() {
  await chrome.storage.local.remove([STORAGE_KEYS.CONTACTS, STORAGE_KEYS.CONTACTS_META]);
}

export async function clearAllStorage() {
  await chrome.storage.local.clear();
  const remaining = await chrome.storage.local.get(null);
  return Object.keys(remaining).length === 0;
}
