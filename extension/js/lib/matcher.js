// 4-tier local contact matching engine (no external APIs)

function normalizePunctuation(str) {
  return (str || "")
    .toLowerCase()
    .replace(/[~`!@#$%^&*()_+\-=\[\]{};':"\\|,.<>/?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function similarity(a, b) {
  const na = normalizePunctuation(a);
  const nb = normalizePunctuation(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const maxLen = Math.max(na.length, nb.length);
  if (maxLen === 0) return 0;
  return 1 - levenshtein(na, nb) / maxLen;
}

function getCandidateNames(contact) {
  const names = [];
  const seen = new Set();
  const add = (val) => {
    const clean = (val || "").trim();
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    names.push(clean);
  };

  add(contact?.fullName);
  add(contact?.name);
  if (Array.isArray(contact?.aliases)) {
    for (const alias of contact.aliases) add(alias);
  }
  add(contact?.fileAs);
  add(contact?.nickname);
  return names;
}

export function findContactMatches(waName, contacts) {
  const target = (waName || "").trim();
  if (!target || !contacts || contacts.length === 0) {
    return { tier: "None", matches: [] };
  }

  const contactsWithPhones = contacts.filter(c => c.phones && c.phones.length > 0);

  // Tier 1: Exact name or alias match
  const exact = contactsWithPhones.filter(c =>
    getCandidateNames(c).some(cand => cand === target)
  );
  if (exact.length > 0) return { tier: "Exact", matches: exact };

  // Tier 2: Case-insensitive match
  const lower = target.toLowerCase();
  const caseInsensitive = contactsWithPhones.filter(c =>
    getCandidateNames(c).some(cand => cand.toLowerCase() === lower)
  );
  if (caseInsensitive.length > 0) return { tier: "Case-Insensitive", matches: caseInsensitive };

  // Tier 3: Normalized match (punctuation & extra spaces removed)
  const normTarget = normalizePunctuation(target);
  if (normTarget) {
    const normalized = contactsWithPhones.filter(c =>
      getCandidateNames(c).some(cand => normalizePunctuation(cand) === normTarget)
    );
    if (normalized.length > 0) return { tier: "Normalized", matches: normalized };
  }

  // Tier 4: Fuzzy suggestions (for manual review only, never auto-applied)
  const fuzzy = [];
  for (const c of contactsWithPhones) {
    let bestScore = 0;
    for (const cand of getCandidateNames(c)) {
      const s = similarity(target, cand);
      if (s > bestScore) bestScore = s;
    }
    if (bestScore >= 0.72) {
      fuzzy.push({ contact: c, score: bestScore });
    }
  }
  fuzzy.sort((a, b) => b.score - a.score);
  if (fuzzy.length > 0) {
    return {
      tier: "Fuzzy Suggestion",
      matches: fuzzy.slice(0, 5).map(f => f.contact),
      scores: fuzzy.slice(0, 5).map(f => Math.round(f.score * 100))
    };
  }

  return { tier: "None", matches: [] };
}

export function normalizeDisplayName(str) {
  return (str || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function reconcileDuplicateParticipants(records) {
  const byNormName = new Map();
  for (const r of records) {
    const key = normalizeDisplayName(r.waDisplayName);
    if (!key) continue;
    if (!byNormName.has(key)) byNormName.set(key, []);
    byNormName.get(key).push(r);
  }

  const toRemove = new Set();

  for (const [, group] of byNormName.entries()) {
    if (group.length < 2) continue;
    const numbered = group.filter(r => Boolean(r.waPhone || r.phone));
    const nameOnly = group.filter(r => !(r.waPhone || r.phone));

    // Unambiguous merge: exactly 1 numbered record and 1+ name-only records with exact normalized display name
    if (numbered.length === 1 && nameOnly.length === 1) {
      const target = numbered[0];
      const dup = nameOnly[0];
      target.waIsAdmin = target.waIsAdmin || dup.waIsAdmin;
      if (!target.waSecondaryText && dup.waSecondaryText) {
        target.waSecondaryText = dup.waSecondaryText;
      }
      toRemove.add(dup);
    } else if (numbered.length >= 1 && nameOnly.length >= 1) {
      // Ambiguous: same name appears with multiple numbers or multiple name-only rows
      for (const r of group) {
        r.reviewRequired = true;
        if (!r.waPhone && !r.phone) {
          r.contactMatchStatus = "Ambiguous Duplicate Name (Review)";
        }
      }
    }
  }

  return records.filter(r => !toRemove.has(r));
}

export function enrichParticipantsWithContacts(rawRecords, contacts) {
  const records = reconcileDuplicateParticipants(rawRecords.map(r => ({ ...r })));

  // Count duplicate name-only records so we never silently merge two people
  const nameOnlyCounts = new Map();
  for (const r of records) {
    if (!r.waPhone && r.waDisplayName) {
      const k = normalizeDisplayName(r.waDisplayName);
      nameOnlyCounts.set(k, (nameOnlyCounts.get(k) || 0) + 1);
    }
  }

  return records.map(rec => {
    const isDuplicateName = !rec.waPhone && rec.waDisplayName &&
      (nameOnlyCounts.get(normalizeDisplayName(rec.waDisplayName)) || 0) > 1;

    // Rule: Never overwrite an already verified WhatsApp phone number
    if (rec.waPhone) {
      return {
        ...rec,
        phone: rec.waPhone,
        numberAvailable: true,
        numberSource: "WhatsApp",
        contactMatchStatus: rec.reviewRequired ? "Ambiguous Duplicate Name (Review)" : "Not Needed",
        matchedContactName: "",
        matchType: "Direct WhatsApp",
        reviewRequired: Boolean(rec.reviewRequired),
        suggestions: []
      };
    }

    // Preserve manual or confirmed match decisions if already resolved by user
    if (rec.userConfirmed) {
      return {
        ...rec,
        reviewRequired: isDuplicateName && !rec.phone
      };
    }

    const { tier, matches } = findContactMatches(rec.waDisplayName, contacts);

    if (tier === "None") {
      return {
        ...rec,
        phone: "",
        numberAvailable: false,
        numberSource: "None",
        contactMatchStatus: rec.reviewRequired ? rec.contactMatchStatus : "Unmatched",
        matchedContactName: "",
        matchType: "None",
        reviewRequired: Boolean(rec.reviewRequired || isDuplicateName),
        suggestions: []
      };
    }

    if (tier === "Fuzzy Suggestion") {
      return {
        ...rec,
        phone: "",
        numberAvailable: false,
        numberSource: "None",
        contactMatchStatus: "Suggested (Review)",
        matchedContactName: "",
        matchType: tier,
        reviewRequired: true,
        suggestions: matches
      };
    }

    // Auto-apply ONLY if unambiguous: 1 contact match AND 1 phone number AND not duplicate WA name
    if (matches.length === 1 && matches[0].phones.length === 1 && !isDuplicateName) {
      const matchedContact = matches[0];
      const singlePhone = matchedContact.phones[0];
      return {
        ...rec,
        phone: singlePhone.normalized || singlePhone.value || "",
        numberAvailable: true,
        numberSource: "Google Contacts",
        contactMatchStatus: "Matched",
        matchedContactName: matchedContact.fullName || matchedContact.name || "",
        matchType: tier,
        reviewRequired: false,
        suggestions: []
      };
    }

    // Multiple contacts matched, or contact has multiple numbers, or duplicate WA display name
    const reason = isDuplicateName
      ? "Duplicate WA Name (Review)"
      : matches.length > 1
        ? "Multiple Matches (Review)"
        : "Multiple Numbers (Review)";

    return {
      ...rec,
      phone: "",
      numberAvailable: false,
      numberSource: "None",
      contactMatchStatus: reason,
      matchedContactName: matches.length === 1 ? (matches[0].fullName || matches[0].name || "") : "",
      matchType: tier,
      reviewRequired: true,
      suggestions: matches
    };
  });
}
