/**
 * Mumbai AI Summit 2027 — lead capture into Google Sheets
 *
 * SETUP
 * 1. Open your Google Sheet -> Extensions -> Apps Script, paste this file.
 * 2. Make sure the tab is named exactly "Mumbai" (it is created automatically if missing).
 * 3. Deploy -> New deployment -> type "Web app"
 *      Execute as: Me      Who has access: Anyone
 *    Copy the Web app URL (ends with /exec).
 * 4. Paste that URL into SHEET_ENDPOINT at the top of js/main.js and redeploy the site.
 *
 * ALREADY HAVE OTHER SCRIPTS IN THIS PROJECT?
 *  - Every name here is prefixed "mum"/"MUM_" so it cannot clash with your other files.
 *  - Only ONE doPost / doGet can exist per project. If another file already defines them,
 *    delete the doPost/doGet block at the bottom of this file and call
 *    mumHandlePost(e) / mumHandleGet() from your existing doPost / doGet
 *    (e.g. route on e.parameter.source === "mumbai-2027").
 *
 * 5. After changing this script, use Deploy -> Manage deployments -> Edit -> New version.
 */

const MUM_SHEET_NAME = "Mumbai";
// Leave "" when this script is bound to the Sheet. For a standalone project paste the Sheet ID here.
const MUM_SHEET_ID = "";

// Column order in the sheet. key = field name sent by the form (null = computed here)
const MUM_COLUMNS = [
  ["Timestamp", null],
  ["Name", "name"],
  ["Email", "email"],
  ["Phone", "phone"],
  ["Pass", "pass"],
  ["State", "state"],
  ["Committed", "committed"],
  ["Partner Name", "partnerName"],
  ["Partner Email", "partnerEmail"],
  ["Partner Phone", "partnerPhone"],
  ["Consent", "consent"],
  ["Consent At", "consentAt"],
  ["Form Source", "source"],
  ["UTM Source", "utm_source"],
  ["UTM Medium", "utm_medium"],
  ["UTM Campaign", "utm_campaign"],
  ["UTM Term", "utm_term"],
  ["UTM Content", "utm_content"],
  ["Channel (derived)", null],
  ["gclid", "gclid"],
  ["gbraid", "gbraid"],
  ["wbraid", "wbraid"],
  ["fbclid", "fbclid"],
  ["Referrer", "referrer"],
  ["Landing URL", "landingUrl"],
  ["Page", "page"],
  ["Device", "device"],
  ["Screen", "screen"],
  ["Language", "language"],
  ["User Agent", "userAgent"],
];

function mumHandlePost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const p = mumReadParams_(e);
    const ss = MUM_SHEET_ID ? SpreadsheetApp.openById(MUM_SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(MUM_SHEET_NAME) || ss.insertSheet(MUM_SHEET_NAME);
    mumEnsureHeaders_(sh);

    const row = MUM_COLUMNS.map(function (c) {
      if (c[0] === "Timestamp") return new Date();
      if (c[0] === "Channel (derived)") return mumDeriveChannel_(p);
      return mumClean_(p[c[1]]);
    });
    // Write as plain text so phone numbers / URLs / "=..." values are never reinterpreted
    const r = sh.getLastRow() + 1;
    const range = sh.getRange(r, 1, 1, row.length);
    range.setNumberFormat("@");
    range.setValues([row]);
    sh.getRange(r, 1).setNumberFormat("dd-mmm-yyyy hh:mm:ss").setValue(new Date());
    return mumJson_({ ok: true });
  } catch (err) {
    return mumJson_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

// Opening the URL in a browser is just a health check
function mumHandleGet() {
  return mumJson_({ ok: true, sheet: MUM_SHEET_NAME });
}

function mumReadParams_(e) {
  const p = Object.assign({}, (e && e.parameter) || {});
  if (e && e.postData && e.postData.contents && /json/i.test(e.postData.type || "")) {
    try { Object.assign(p, JSON.parse(e.postData.contents)); } catch (_) {}
  }
  return p;
}

// Neutralise spreadsheet formula injection and trim
function mumClean_(v) {
  v = v == null ? "" : String(v).trim();
  return /^[=+\-@]/.test(v) ? "'" + v : v;
}

function mumEnsureHeaders_(sh) {
  const names = MUM_COLUMNS.map(function (c) { return c[0]; });
  const cur = sh.getLastRow() ? sh.getRange(1, 1, 1, names.length).getValues()[0] : [];
  if (cur.join("|") !== names.join("|")) {
    sh.getRange(1, 1, 1, names.length).setValues([names]).setFontWeight("bold").setBackground("#e8eaf6");
    sh.setFrozenRows(1);
  }
}

// Work out the marketing channel from click ids, UTMs, then referrer
function mumDeriveChannel_(p) {
  const src = (p.utm_source || "").toLowerCase();
  const med = (p.utm_medium || "").toLowerCase();
  const ref = (p.referrer || "").toLowerCase();
  const paid = /cpc|ppc|paid|paidsocial|paid_social|display|cpm|cpv|ads?$/.test(med);

  if (p.gclid || p.gbraid || p.wbraid) return "Google Ads";
  if (src.indexOf("google") > -1 && paid) return "Google Ads";
  if (p.fbclid || /facebook|instagram|^fb$|^ig$|meta/.test(src)) {
    if (/instagram|^ig$/.test(src) || /instagram/.test(ref)) return paid ? "Instagram Ads" : "Instagram";
    return paid ? "Meta Ads" : "Facebook";
  }
  if (src) {
    if (/whatsapp|^wa$/.test(src)) return "WhatsApp";
    if (/linkedin/.test(src)) return paid ? "LinkedIn Ads" : "LinkedIn";
    if (/youtube/.test(src)) return "YouTube";
    if (/email|newsletter|mailchimp|sendgrid/.test(src) || med === "email") return "Email";
    if (/sms/.test(src) || med === "sms") return "SMS";
    if (/twitter|^x$/.test(src)) return "Twitter / X";
    if (/telegram/.test(src)) return "Telegram";
    if (/google/.test(src)) return "Google (organic)";
    return paid ? "Paid - " + src : "Campaign - " + src;
  }
  if (ref) {
    if (/instagram/.test(ref)) return "Instagram";
    if (/facebook|fb\.com|fb\.me|messenger/.test(ref)) return "Facebook";
    if (/linkedin|lnkd\.in/.test(ref)) return "LinkedIn";
    if (/youtube|youtu\.be/.test(ref)) return "YouTube";
    if (/whatsapp|wa\.me/.test(ref)) return "WhatsApp";
    if (/t\.co|twitter|x\.com/.test(ref)) return "Twitter / X";
    if (/google\./.test(ref)) return "Google (organic)";
    if (/bing\.|duckduckgo|yahoo/.test(ref)) return "Search (organic)";
    return "Referral - " + mumHostOf_(ref);
  }
  return "Direct";
}

function mumHostOf_(u) {
  const m = String(u).match(/^https?:\/\/([^\/?#]+)/i);
  return m ? m[1] : u;
}

function mumJson_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Entry points. Remove these two if your project already has its own doPost / doGet (see note at top).
function doPost(e) { return mumHandlePost(e); }
function doGet() { return mumHandleGet(); }
