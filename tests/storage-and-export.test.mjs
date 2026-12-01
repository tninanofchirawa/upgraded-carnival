import assert from "node:assert/strict";
import { buildParticipantsCsv, parseGoogleContactsCsv } from "../extension/js/lib/csv.js";
import { enrichParticipantsWithContacts } from "../extension/js/lib/matcher.js";
import { buildParticipantWorkbook } from "../extension/js/lib/xlsx-builder.js";

// In-memory mock of chrome.storage.local
const backingStore = new Map();
globalThis.chrome = {
  storage: {
    local: {
      async get(keys) {
        if (keys === null || keys === undefined) {
          return Object.fromEntries(backingStore.entries());
        }
        const list = Array.isArray(keys) ? keys : [keys];
        const out = {};
        for (const k of list) {
          if (backingStore.has(k)) out[k] = structuredClone(backingStore.get(k));
        }
        return out;
      },
      async set(obj) {
        for (const [k, v] of Object.entries(obj)) {
          backingStore.set(k, structuredClone(v));
        }
      },
      async remove(keys) {
        const list = Array.isArray(keys) ? keys : [keys];
        for (const k of list) backingStore.delete(k);
      },
      async clear() {
        backingStore.clear();
      }
    }
  }
};

const {
  loadPersistedData,
  saveContactsToStorage,
  clearContactsStorage,
  saveSessionToStorage,
  clearSessionStorage,
  clearAllStorage
} = await import("../extension/js/services/storage.js");

function runTest(name, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      console.log(`PASS: ${name}`);
      return true;
    })
    .catch((err) => {
      console.error(`FAIL: ${name}\n`, err);
      return false;
    });
}

const results = [];

results.push(await runTest("Test S1 — Import contacts, persist, then clear contacts", async () => {
  await clearAllStorage();
  const contacts = parseGoogleContactsCsv("First Name,Last Name,Phone 1 - Label,Phone 1 - Value\nJohn,Peter,Mobile,+91 9876543210");
  await saveContactsToStorage(contacts, { fileName: "contacts.csv", contactCount: 1, phoneCount: 1 });
  let loaded = await loadPersistedData();
  assert.equal(loaded.contacts.length, 1);

  await clearContactsStorage();
  loaded = await loadPersistedData();
  assert.equal(loaded.contacts.length, 0);
  assert.equal(loaded.contactsMeta, null);
}));

results.push(await runTest("Test S2 — Save finished session, then clear session", async () => {
  await clearAllStorage();
  const contacts = parseGoogleContactsCsv("First Name,Last Name,Phone 1 - Label,Phone 1 - Value\nJohn,Peter,Mobile,+91 9876543210");
  const enriched = enrichParticipantsWithContacts(
    [{ waDisplayName: "John Peter", waPhone: "", waSecondaryText: "", waIsAdmin: false }],
    contacts
  );
  // Auto-matched record must not retain redundant suggestions array
  assert.deepEqual(enriched[0].suggestions, []);

  await saveSessionToStorage({ state: "finished", groupName: "Test Group", totalMembership: 1, records: enriched });
  let loaded = await loadPersistedData();
  assert.equal(loaded.savedSession.records.length, 1);

  await clearSessionStorage();
  loaded = await loadPersistedData();
  assert.equal(loaded.savedSession, null);
}));

results.push(await runTest("Test S3 — Clear All Extension Data verifies storage is empty", async () => {
  const contacts = parseGoogleContactsCsv("First Name,Last Name,Phone 1 - Label,Phone 1 - Value\nA,B,Mobile,+91 9000000001");
  await saveContactsToStorage(contacts, { fileName: "c.csv", contactCount: 1, phoneCount: 1 });
  await saveSessionToStorage({ state: "finished", groupName: "G", totalMembership: 1, records: [{ waDisplayName: "A B" }] });

  const empty = await clearAllStorage();
  assert.equal(empty, true);
  assert.equal(backingStore.size, 0);

  const reopened = await loadPersistedData();
  assert.deepEqual(reopened, { contacts: [], contactsMeta: null, savedSession: null });
}));

results.push(await runTest("Test S4 — CSV and 6-sheet XLSX exports generate valid output", () => {
  const contacts = parseGoogleContactsCsv("First Name,Last Name,Phone 1 - Label,Phone 1 - Value\nJohn,Peter,Mobile,+91 9876543210");
  const enriched = enrichParticipantsWithContacts(
    [
      { waDisplayName: "John Peter", waPhone: "", waSecondaryText: "", waIsAdmin: true },
      { waDisplayName: "Unsaved User", waPhone: "+919111122222", waSecondaryText: "", waIsAdmin: false }
    ],
    contacts
  );
  const csvOut = buildParticipantsCsv(enriched);
  assert.ok(csvOut.startsWith("\uFEFFWhatsApp Display Name,"));
  assert.ok(csvOut.includes("+919876543210"));
  assert.ok(csvOut.includes("+919111122222"));

  const xlsxBytes = buildParticipantWorkbook({
    records: enriched,
    meta: { groupName: "Audit Group", totalMembership: 2 }
  });
  assert.ok(xlsxBytes instanceof Uint8Array);
  assert.ok(xlsxBytes.length > 1000);
  // ZIP magic bytes PK\x03\x04
  assert.equal(xlsxBytes[0], 0x50);
  assert.equal(xlsxBytes[1], 0x4b);
}));

const passed = results.filter(Boolean).length;
console.log(`\nSummary: ${passed}/${results.length} storage/export tests passed.`);
if (passed !== results.length) process.exit(1);
