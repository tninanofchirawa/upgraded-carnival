// RFC 4180 CSV parser, Google Contacts CSV importer, and participant CSV exporter

export function parseCsv(text) {
  const clean = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(field);
        field = "";
      } else if (ch === "\r" && next === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        i++;
      } else if (ch === "\n" || ch === "\r") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  if (rows.length === 0) return { headers: [], records: [] };

  const headers = rows[0].map(h => h.trim());
  const records = [];
  for (let r = 1; r < rows.length; r++) {
    const values = rows[r];
    if (values.length === 1 && values[0].trim() === "") continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      obj[headers[c]] = (values[c] ?? "").trim();
    }
    records.push(obj);
  }
  return { headers, records };
}

export function normalizePhone(raw) {
  if (!raw) return "";
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return "";
  return hasPlus ? `+${digits}` : digits;
}

function normalizeHeaderKey(header) {
  return String(header ?? "").trim().toLowerCase().replace(/\s+/g, " ");
}

function buildFullName({ firstName, middleName, lastName, legacyName }) {
  const joined = [firstName, middleName, lastName]
    .map(part => (part || "").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (joined) return joined;
  return (legacyName || "").trim().replace(/\s+/g, " ");
}

function buildAliases({ fullName, firstName, lastName, namePrefix, nameSuffix, nickname, fileAs, legacyName }) {
  const candidates = [
    fileAs,
    nickname,
    legacyName,
    [namePrefix, fullName, nameSuffix].filter(Boolean).join(" ").trim(),
    firstName && lastName ? `${firstName} ${lastName}`.trim() : ""
  ];

  const seen = new Set();
  if (fullName) seen.add(fullName.toLowerCase());

  const aliases = [];
  for (const cand of candidates) {
    const clean = (cand || "").trim().replace(/\s+/g, " ");
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    aliases.push(clean);
  }
  return aliases;
}

function mergePhoneLabel(existingLabel, incomingLabel) {
  const cleanExisting = (existingLabel || "").trim();
  const cleanIncoming = (incomingLabel || "").trim();
  if (!cleanIncoming || cleanIncoming.toLowerCase() === "phone") {
    return cleanExisting || "Phone";
  }
  if (!cleanExisting || cleanExisting.toLowerCase() === "phone") {
    return cleanIncoming;
  }
  const existingParts = cleanExisting.split(/\s*\/\s*/).map(p => p.toLowerCase());
  if (existingParts.includes(cleanIncoming.toLowerCase())) {
    return cleanExisting;
  }
  return `${cleanExisting} / ${cleanIncoming}`;
}

export function parseGoogleContactsCsv(text) {
  const { headers, records } = parseCsv(text);
  if (headers.length === 0) {
    throw new Error("CSV file appears to be empty.");
  }

  // Map normalized header -> exact header key in row objects
  const headerByNorm = new Map();
  for (const h of headers) {
    const norm = normalizeHeaderKey(h);
    if (norm && !headerByNorm.has(norm)) {
      headerByNorm.set(norm, h);
    }
  }

  const getField = (row, ...candidateNormNames) => {
    for (const normName of candidateNormNames) {
      const actualKey = headerByNorm.get(normName);
      if (actualKey !== undefined && row[actualKey] !== undefined) {
        return String(row[actualKey]).trim();
      }
    }
    return "";
  };

  // Dynamically identify all "Phone N - Value" columns (sorted by N) + generic fallback columns
  const numberedPhoneCols = [];
  const genericPhoneCols = [];
  for (const h of headers) {
    const norm = normalizeHeaderKey(h);
    const m = norm.match(/^phone\s*(\d+)\s*-\s*value$/i);
    if (m) {
      numberedPhoneCols.push({ num: Number(m[1]), header: h });
    } else if (/^(phone|mobile|telephone)$/i.test(norm)) {
      genericPhoneCols.push({ num: Number.MAX_SAFE_INTEGER, header: h });
    }
  }
  numberedPhoneCols.sort((a, b) => a.num - b.num);
  const phoneCols = [...numberedPhoneCols, ...genericPhoneCols];

  // Dynamically identify all "E-mail N - Value" columns (sorted by N)
  const emailCols = [];
  for (const h of headers) {
    const norm = normalizeHeaderKey(h);
    const m = norm.match(/^e-?mail\s*(\d+)\s*-\s*value$/i);
    if (m) {
      emailCols.push({ num: Number(m[1]), header: h });
    }
  }
  emailCols.sort((a, b) => a.num - b.num);

  // Verify the file has at least one recognizable contact, name, phone, or email column
  const knownNameNorms = [
    "first name", "middle name", "last name",
    "given name", "additional name", "family name",
    "name", "name prefix", "name suffix", "nickname", "file as"
  ];
  const hasAnyRecognizableHeader =
    knownNameNorms.some(k => headerByNorm.has(k)) ||
    phoneCols.length > 0 ||
    emailCols.length > 0;

  if (!hasAnyRecognizableHeader) {
    throw new Error(
      "The selected file does not look like a Google Contacts CSV (no name or phone columns found). Please export from Google Contacts using Google CSV format."
    );
  }

  const contacts = [];
  for (const row of records) {
    const firstName = getField(row, "first name", "given name");
    const middleName = getField(row, "middle name", "additional name");
    const lastName = getField(row, "last name", "family name");
    const namePrefix = getField(row, "name prefix");
    const nameSuffix = getField(row, "name suffix");
    const nickname = getField(row, "nickname");
    const fileAs = getField(row, "file as");
    const legacyName = getField(row, "name");

    const fullName = buildFullName({ firstName, middleName, lastName, legacyName });
    const aliases = buildAliases({
      fullName,
      firstName,
      lastName,
      namePrefix,
      nameSuffix,
      nickname,
      fileAs,
      legacyName
    });

    const phones = [];
    const phoneByNormalized = new Map();

    for (const colInfo of phoneCols) {
      const rawCell = (row[colInfo.header] || "").trim();
      if (!rawCell) continue;

      let rawLabelCell = "";
      if (colInfo.num !== Number.MAX_SAFE_INTEGER) {
        rawLabelCell = getField(
          row,
          `phone ${colInfo.num} - label`,
          `phone ${colInfo.num} - type`
        );
      }

      const valueParts = rawCell.split(":::");
      const labelParts = rawLabelCell ? rawLabelCell.split(":::") : [];

      for (let idx = 0; idx < valueParts.length; idx++) {
        const original = valueParts[idx].trim();
        if (!original) continue;
        const normalized = normalizePhone(original);
        if (!normalized) continue;

        const partLabel = (labelParts[idx] ?? labelParts[0] ?? "").trim() || "Phone";
        const existing = phoneByNormalized.get(normalized);
        if (existing) {
          existing.label = mergePhoneLabel(existing.label, partLabel);
          continue;
        }

        const phoneObj = {
          label: partLabel,
          original,
          normalized,
          formatted: original,
          value: normalized
        };
        phoneByNormalized.set(normalized, phoneObj);
        phones.push(phoneObj);
      }
    }

    const emails = [];
    const seenEmails = new Set();
    for (const colInfo of emailCols) {
      const rawCell = (row[colInfo.header] || "").trim();
      if (!rawCell) continue;
      const rawLabelCell = getField(
        row,
        `e-mail ${colInfo.num} - label`,
        `email ${colInfo.num} - label`,
        `e-mail ${colInfo.num} - type`,
        `email ${colInfo.num} - type`
      );
      const valueParts = rawCell.split(":::");
      const labelParts = rawLabelCell ? rawLabelCell.split(":::") : [];
      for (let idx = 0; idx < valueParts.length; idx++) {
        const val = valueParts[idx].trim();
        if (!val) continue;
        const key = val.toLowerCase();
        if (seenEmails.has(key)) continue;
        seenEmails.add(key);
        const label = (labelParts[idx] ?? labelParts[0] ?? "").trim() || "Email";
        emails.push({ label, value: val });
      }
    }

    const displayName =
      fullName ||
      fileAs ||
      nickname ||
      [namePrefix, nameSuffix].filter(Boolean).join(" ").trim() ||
      phones[0]?.original ||
      emails[0]?.value ||
      "";

    if (!displayName && phones.length === 0) continue;

    contacts.push({
      id: `gc_${contacts.length + 1}`,
      name: displayName || "Unnamed Contact",
      fullName: fullName || displayName || "Unnamed Contact",
      firstName,
      middleName,
      lastName,
      namePrefix,
      nameSuffix,
      nickname,
      fileAs,
      aliases,
      givenName: firstName,
      familyName: lastName,
      phones,
      emails
    });
  }

  return contacts;
}

function escapeCsvCell(value) {
  const str = String(value ?? "");
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildParticipantsCsv(records) {
  const headers = [
    "WhatsApp Display Name",
    "Phone Number",
    "Secondary Text",
    "Admin Status",
    "Number Available",
    "Number Source",
    "Contact Match Status",
    "Matched Google Contact Name",
    "Match Type",
    "Review Required"
  ];

  const lines = [headers.join(",")];
  for (const r of records) {
    lines.push([
      escapeCsvCell(r.waDisplayName),
      escapeCsvCell(r.phone),
      escapeCsvCell(r.waSecondaryText),
      escapeCsvCell(r.waIsAdmin ? "Admin" : "Member"),
      escapeCsvCell(r.numberAvailable ? "Yes" : "No"),
      escapeCsvCell(r.numberSource),
      escapeCsvCell(r.contactMatchStatus),
      escapeCsvCell(r.matchedContactName),
      escapeCsvCell(r.matchType),
      escapeCsvCell(r.reviewRequired ? "Yes" : "No")
    ].join(","));
  }

  return "\uFEFF" + lines.join("\r\n");
}
