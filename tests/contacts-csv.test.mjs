import assert from "node:assert/strict";
import { parseGoogleContactsCsv, normalizePhone } from "../extension/js/lib/csv.js";
import { enrichParticipantsWithContacts, findContactMatches } from "../extension/js/lib/matcher.js";

function runTest(name, fn) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    return true;
  } catch (err) {
    console.error(`FAIL: ${name}\n`, err);
    return false;
  }
}

const results = [];

// Test A — Full name (First Name + Middle Name + Last Name)
results.push(runTest("Test A — Full name", () => {
  const csv = [
    "First Name,Middle Name,Last Name,Phone 1 - Label,Phone 1 - Value",
    "John,Michael,Peter,Mobile,+91 9876543210"
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].fullName, "John Michael Peter");
  assert.equal(contacts[0].name, "John Michael Peter");
  assert.equal(contacts[0].firstName, "John");
  assert.equal(contacts[0].middleName, "Michael");
  assert.equal(contacts[0].lastName, "Peter");
}));

// Test B — Missing middle name (First Name + Last Name)
results.push(runTest("Test B — Missing middle name", () => {
  const csv = [
    "First Name,Middle Name,Last Name,Phone 1 - Label,Phone 1 - Value",
    "John,,Peter,Mobile,+91 9876543210"
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts[0].fullName, "John Peter");
  assert.ok(!contacts[0].fullName.includes("  "));
  assert.ok(!contacts[0].fullName.includes("undefined"));
}));

// Test C — Missing last name (First Name + Middle Name)
results.push(runTest("Test C — Missing last name", () => {
  const csv = [
    "First Name,Middle Name,Last Name,Phone 1 - Label,Phone 1 - Value",
    "Mary,Ann,,Mobile,+91 9123456780"
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts[0].fullName, "Mary Ann");
}));

// Test D — Multiple numbers (Mobile, Home, Work)
results.push(runTest("Test D — Multiple numbers with labels", () => {
  const csv = [
    "First Name,Last Name,Phone 1 - Label,Phone 1 - Value,Phone 2 - Label,Phone 2 - Value,Phone 3 - Label,Phone 3 - Value",
    "John,Peter,Mobile,+91 9876543210,Home,+91 9123456780,Work,+91 9000012345"
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].phones.length, 3);
  assert.deepEqual(
    contacts[0].phones.map(p => [p.label, p.original, p.normalized]),
    [
      ["Mobile", "+91 9876543210", "+919876543210"],
      ["Home", "+91 9123456780", "+919123456780"],
      ["Work", "+91 9000012345", "+919000012345"]
    ]
  );
}));

// Test E — Multiple numbered columns (Phone 1, Phone 2, Phone 3, Phone 4)
results.push(runTest("Test E — Multiple numbered columns (Phone 1..4)", () => {
  const csv = [
    "First Name,Last Name,Phone 1 - Label,Phone 1 - Value,Phone 2 - Label,Phone 2 - Value,Phone 3 - Label,Phone 3 - Value,Phone 4 - Label,Phone 4 - Value",
    "Anita,Rao,Mobile,+91 90000 11111,Home,+91 90000 22222,Work,+91 90000 33333,Other,+91 90000 44444"
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].phones.length, 4);
  assert.equal(contacts[0].phones[3].label, "Other");
  assert.equal(contacts[0].phones[3].normalized, "+919000044444");
}));

// Test F — Missing phone columns
results.push(runTest("Test F — Missing phone columns", () => {
  const csv = [
    "First Name,Middle Name,Last Name,Notes",
    "David,,Thomas,Faculty Coordinator"
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].fullName, "David Thomas");
  assert.deepEqual(contacts[0].phones, []);
}));

// Test G — Reordered columns
results.push(runTest("Test G — Reordered columns", () => {
  const csv = [
    "Phone 1 - Value,Last Name,E-mail 1 - Value,Phone 1 - Label,First Name",
    "+91 98765 00001,Kiran,kiran@example.edu,Work,Surya"
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].fullName, "Surya Kiran");
  assert.equal(contacts[0].phones[0].label, "Work");
  assert.equal(contacts[0].phones[0].normalized, "+919876500001");
  assert.equal(contacts[0].emails[0].value, "kiran@example.edu");
}));

// Test H — Quoted values (commas, quotes, special characters)
results.push(runTest("Test H — Quoted values with commas and escaped quotes", () => {
  const csv = [
    "First Name,Last Name,Notes,Phone 1 - Label,Phone 1 - Value",
    '"Dr. Priya, Ph.D.","Nair ""Jr.""","Chair, AI & ML Dept",Mobile,+91 98111 22334'
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].fullName, 'Dr. Priya, Ph.D. Nair "Jr."');
  assert.equal(contacts[0].phones[0].normalized, "+919811122334");
}));

// Test I — UTF-8 BOM
results.push(runTest("Test I — UTF-8 BOM on first header", () => {
  const csv = "\uFEFFFirst Name,Last Name,Phone 1 - Label,Phone 1 - Value\r\nRohan,Menon,Mobile,+91 99001 12233\r\n";
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].firstName, "Rohan");
  assert.equal(contacts[0].fullName, "Rohan Menon");
  assert.equal(contacts[0].phones[0].normalized, "+919900112233");
}));

// Test J — Duplicate phone numbers within same contact
results.push(runTest("Test J — Duplicate phone numbers deduplicated with label preservation", () => {
  const csv = [
    "First Name,Last Name,Phone 1 - Label,Phone 1 - Value,Phone 2 - Label,Phone 2 - Value",
    "Meera,Iyer,Mobile,+91 98765 43210,Work,+919876543210"
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].phones.length, 1);
  assert.equal(contacts[0].phones[0].normalized, "+919876543210");
  assert.equal(contacts[0].phones[0].label, "Mobile / Work");
}));

// Test K — Aliases (Nickname and File As assist matching without corrupting display name)
results.push(runTest("Test K — Aliases (Nickname & File As)", () => {
  const csv = [
    "First Name,Last Name,Nickname,File As,Phone 1 - Label,Phone 1 - Value",
    'Joseph,Mathew,Joe,"Mathew, Joseph (CSE)",Mobile,+91 98450 11223'
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  assert.equal(contacts[0].fullName, "Joseph Mathew");
  assert.ok(!contacts[0].fullName.includes("Joe"));
  assert.ok(contacts[0].aliases.includes("Joe"));
  assert.ok(contacts[0].aliases.includes("Mathew, Joseph (CSE)"));

  const m1 = findContactMatches("Joe", contacts);
  assert.equal(m1.tier, "Exact");
  assert.equal(m1.matches.length, 1);

  const m2 = findContactMatches("Mathew, Joseph (CSE)", contacts);
  assert.equal(m2.tier, "Exact");
  assert.equal(m2.matches.length, 1);
}));

// Test L — Existing WhatsApp number must not be overwritten
results.push(runTest("Test L — Existing verified WhatsApp number preserved", () => {
  const csv = [
    "First Name,Last Name,Phone 1 - Label,Phone 1 - Value",
    "John,Peter,Mobile,+91 99999 88888"
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  const rawRecords = [
    { waDisplayName: "John Peter", waPhone: "+919111122222", waSecondaryText: "", waIsAdmin: false }
  ];
  const enriched = enrichParticipantsWithContacts(rawRecords, contacts);
  assert.equal(enriched[0].phone, "+919111122222");
  assert.equal(enriched[0].numberSource, "WhatsApp");
  assert.equal(enriched[0].contactMatchStatus, "Not Needed");
}));

// Test M — Multi-number review (must not auto-pick first number)
results.push(runTest("Test M — Multi-number contact routes to Review Matches", () => {
  const csv = [
    "First Name,Last Name,Phone 1 - Label,Phone 1 - Value,Phone 2 - Label,Phone 2 - Value",
    "John,Peter,Mobile,+91 9876543210,Home,+91 9123456780"
  ].join("\n");
  const contacts = parseGoogleContactsCsv(csv);
  const rawRecords = [
    { waDisplayName: "John Peter", waPhone: "", waSecondaryText: "", waIsAdmin: false }
  ];
  const enriched = enrichParticipantsWithContacts(rawRecords, contacts);
  assert.equal(enriched[0].reviewRequired, true);
  assert.equal(enriched[0].contactMatchStatus, "Multiple Numbers (Review)");
  assert.equal(enriched[0].phone, "");
  assert.equal(enriched[0].suggestions.length, 1);
  assert.equal(enriched[0].suggestions[0].phones.length, 2);
  assert.equal(enriched[0].suggestions[0].phones[0].label, "Mobile");
  assert.equal(enriched[0].suggestions[0].phones[1].label, "Home");
}));

// Test N — Existing saved data (legacy contact & session compatibility)
results.push(runTest("Test N — Legacy saved contacts & confirmed session compatibility", () => {
  const legacyContacts = [
    {
      id: "gc_1",
      name: "Samuel George",
      givenName: "Samuel",
      familyName: "George",
      phones: [{ value: "+919876501234", formatted: "+91 98765 01234", label: "Mobile" }]
    }
  ];
  const rawRecords = [
    { waDisplayName: "Samuel George", waPhone: "", waSecondaryText: "", waIsAdmin: false },
    {
      waDisplayName: "Manual Person",
      waPhone: "",
      phone: "+919000099999",
      numberAvailable: true,
      numberSource: "Manual",
      contactMatchStatus: "Manual Entry",
      userConfirmed: true,
      waSecondaryText: "",
      waIsAdmin: false
    }
  ];
  const enriched = enrichParticipantsWithContacts(rawRecords, legacyContacts);
  assert.equal(enriched[0].phone, "+919876501234");
  assert.equal(enriched[0].numberSource, "Google Contacts");
  assert.equal(enriched[1].phone, "+919000099999");
  assert.equal(enriched[1].numberSource, "Manual");
}));

const passed = results.filter(Boolean).length;
console.log(`\nSummary: ${passed}/${results.length} tests passed.`);
if (passed !== results.length) process.exit(1);
