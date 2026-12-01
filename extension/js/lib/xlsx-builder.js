import { createZip } from "./xlsx-zip.js";

function xmlEscape(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function colLetter(idx) {
  let s = "";
  let n = idx + 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// Style IDs:
// 0 = Default text
// 1 = Title (bold 13pt)
// 2 = Header (white bold on dark navy #1F4E78)
// 3 = Text format (@) for phone numbers
// 4 = Highlight Review (soft amber #FFF2CC)
// 5 = Highlight Missing (soft rose #FCE4D6)
// 6 = Highlight Missing Phone Text (soft rose #FCE4D6 + @)
// 7 = Highlight Review Phone Text (soft amber #FFF2CC + @)
function buildStylesXml() {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="1">
    <numFmt numFmtId="164" formatCode="@"/>
  </numFmts>
  <fonts count="3">
    <font><sz val="11"/><name val="Calibri"/></font>
    <font><b/><sz val="13"/><color rgb="FF1F4E78"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1F4E78"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFF2CC"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFCE4D6"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFD9D9D9"/></left>
      <right style="thin"><color rgb="FFD9D9D9"/></right>
      <top style="thin"><color rgb="FFD9D9D9"/></top>
      <bottom style="thin"><color rgb="FFD9D9D9"/></bottom>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="8">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="2" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
    <xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
    <xf numFmtId="164" fontId="0" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
  </cellXfs>
</styleSheet>`;
}

function buildWorksheetXml({ rows, freezeHeader = true, autoFilter = true, colWidths = [] }) {
  const numCols = rows.reduce((m, r) => Math.max(m, r.cells.length), 1);
  const widths = new Array(numCols).fill(14);
  for (let c = 0; c < numCols; c++) {
    if (colWidths[c]) {
      widths[c] = colWidths[c];
      continue;
    }
    let maxLen = 10;
    for (const r of rows) {
      const val = String(r.cells[c]?.value ?? "");
      if (val.length > maxLen) maxLen = val.length;
    }
    widths[c] = Math.min(Math.max(maxLen + 4, 12), 45);
  }

  const colsXml = `<cols>${widths.map((w, i) =>
    `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`
  ).join("")}</cols>`;

  const sheetViewsXml = freezeHeader
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;

  const rowsXml = rows.map((r, rIdx) => {
    const rowNum = rIdx + 1;
    const cellsXml = r.cells.map((cell, cIdx) => {
      const ref = `${colLetter(cIdx)}${rowNum}`;
      const style = cell.style ?? 0;
      const val = cell.value ?? "";
      if (typeof val === "number" && !cell.asText) {
        return `<c r="${ref}" s="${style}"><v>${val}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xmlEscape(val)}</t></is></c>`;
    }).join("");
    return `<row r="${rowNum}">${cellsXml}</row>`;
  }).join("");

  const lastCol = colLetter(numCols - 1);
  const filterXml = autoFilter && rows.length > 0
    ? `<autoFilter ref="A1:${lastCol}${rows.length}"/>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  ${sheetViewsXml}
  ${colsXml}
  <sheetData>${rowsXml}</sheetData>
  ${filterXml}
</worksheet>`;
}

function makeParticipantRow(r) {
  const rowStyle = r.reviewRequired ? 4 : (!r.numberAvailable ? 5 : 0);
  const phoneStyle = r.reviewRequired ? 7 : (!r.numberAvailable ? 6 : 3);
  return {
    cells: [
      { value: r.waDisplayName, style: rowStyle },
      { value: r.phone || "", style: phoneStyle, asText: true },
      { value: r.waSecondaryText || "", style: rowStyle },
      { value: r.waIsAdmin ? "Admin" : "Member", style: rowStyle },
      { value: r.numberAvailable ? "Yes" : "No", style: rowStyle },
      { value: r.numberSource, style: rowStyle },
      { value: r.contactMatchStatus, style: rowStyle },
      { value: r.matchedContactName || "", style: rowStyle },
      { value: r.matchType || "", style: rowStyle },
      { value: r.reviewRequired ? "Yes" : "No", style: rowStyle }
    ]
  };
}

const PARTICIPANT_HEADERS = [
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
].map(h => ({ value: h, style: 2 }));

export function buildParticipantWorkbook({ records, meta }) {
  const totalCollected = records.length;
  const fromWa = records.filter(r => r.numberSource === "WhatsApp").length;
  const fromGoogle = records.filter(r => r.numberSource === "Google Contacts").length;
  const manualCount = records.filter(r => r.numberSource === "Manual").length;
  const missingCount = records.filter(r => !r.numberAvailable).length;
  const adminCount = records.filter(r => r.waIsAdmin).length;
  const reviewCount = records.filter(r => r.reviewRequired).length;

  const completenessNote = meta.totalMembership === null
    ? "Reference group count unavailable; collection completeness cannot be verified."
    : totalCollected < meta.totalMembership
      ? `Encountered ${totalCollected} of ${meta.totalMembership} reference members. Unrendered rows may remain.`
      : "Count is a reference only and does not guarantee every participant or phone number was captured.";

  // 1. Summary Sheet
  const summaryRows = [
    { cells: [{ value: "WhatsApp Group Participant Report", style: 1 }, { value: "", style: 0 }] },
    { cells: [{ value: "Metric", style: 2 }, { value: "Value", style: 2 }] },
    { cells: [{ value: "Report Generated", style: 0 }, { value: new Date().toLocaleString(), style: 0 }] },
    { cells: [{ value: "Group Name", style: 0 }, { value: meta.groupName || "Unknown", style: 0 }] },
    { cells: [{ value: "Reference Group Member Count", style: 0 }, { value: meta.totalMembership ?? "Unknown", style: 0 }] },
    { cells: [{ value: "Participants Collected", style: 0 }, { value: totalCollected, style: 0 }] },
    { cells: [{ value: "Numbers Collected from WhatsApp", style: 0 }, { value: fromWa, style: 0 }] },
    { cells: [{ value: "Numbers Matched via Google Contacts", style: 0 }, { value: fromGoogle, style: 0 }] },
    { cells: [{ value: "Numbers Entered Manually", style: 0 }, { value: manualCount, style: 0 }] },
    { cells: [{ value: "Names Still Missing Numbers", style: 5 }, { value: missingCount, style: 5 }] },
    { cells: [{ value: "Administrators", style: 0 }, { value: adminCount, style: 0 }] },
    { cells: [{ value: "Records Requiring Review", style: 4 }, { value: reviewCount, style: 4 }] },
    { cells: [{ value: "Completeness Warning", style: 4 }, { value: completenessNote, style: 4 }] }
  ];

  // 2. All Participants
  const allRows = [{ cells: PARTICIPANT_HEADERS }, ...records.map(makeParticipantRow)];

  // 3. Missing Numbers
  const missingRows = [
    { cells: PARTICIPANT_HEADERS },
    ...records.filter(r => !r.numberAvailable).map(makeParticipantRow)
  ];

  // 4. Administrators
  const adminRows = [
    { cells: PARTICIPANT_HEADERS },
    ...records.filter(r => r.waIsAdmin).map(makeParticipantRow)
  ];

  // 5. Review Required
  const reviewRows = [
    { cells: PARTICIPANT_HEADERS },
    ...records.filter(r => r.reviewRequired).map(makeParticipantRow)
  ];

  // 6. Matching Results
  const matchingHeaders = [
    "WhatsApp Display Name",
    "Matched Google Contact Name",
    "Match Type",
    "Contact Match Status",
    "Resolved Phone Number",
    "Number Source",
    "Review Required"
  ].map(h => ({ value: h, style: 2 }));

  const matchingRows = [
    { cells: matchingHeaders },
    ...records
      .filter(r => r.numberSource !== "WhatsApp")
      .map(r => {
        const s = r.reviewRequired ? 4 : (!r.numberAvailable ? 5 : 0);
        const ps = r.reviewRequired ? 7 : (!r.numberAvailable ? 6 : 3);
        return {
          cells: [
            { value: r.waDisplayName, style: s },
            { value: r.matchedContactName || "", style: s },
            { value: r.matchType || "", style: s },
            { value: r.contactMatchStatus, style: s },
            { value: r.phone || "", style: ps, asText: true },
            { value: r.numberSource, style: s },
            { value: r.reviewRequired ? "Yes" : "No", style: s }
          ]
        };
      })
  ];

  const sheets = [
    { name: "Summary", data: buildWorksheetXml({ rows: summaryRows, freezeHeader: false, autoFilter: false, colWidths: [36, 54] }) },
    { name: "All Participants", data: buildWorksheetXml({ rows: allRows }) },
    { name: "Missing Numbers", data: buildWorksheetXml({ rows: missingRows }) },
    { name: "Administrators", data: buildWorksheetXml({ rows: adminRows }) },
    { name: "Review Required", data: buildWorksheetXml({ rows: reviewRows }) },
    { name: "Matching Results", data: buildWorksheetXml({ rows: matchingRows }) }
  ];

  const zipFiles = [
    {
      name: "[Content_Types].xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("\n  ")}
</Types>`
    },
    {
      name: "_rels/.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`
    },
    {
      name: "xl/workbook.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${sheets.map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("\n    ")}
  </sheets>
</workbook>`
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("\n  ")}
  <Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`
    },
    {
      name: "xl/styles.xml",
      content: buildStylesXml()
    },
    ...sheets.map((s, i) => ({
      name: `xl/worksheets/sheet${i + 1}.xml`,
      content: s.data
    }))
  ];

  return createZip(zipFiles);
}

