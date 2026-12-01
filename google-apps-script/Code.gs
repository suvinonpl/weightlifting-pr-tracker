/**
 * Platform Matrix — Google Apps Script Backend for Weightlifting PR Tracker
 *
 * Setup (takes ~60 seconds):
 * 1. Open your Google Sheet -> Extensions -> Apps Script
 * 2. Delete any placeholder code and paste this entire file
 * 3. (Optional) Set SHARED_PIN below (e.g. '1234') so only you and Carl can read/write
 * 4. Click Deploy -> New deployment -> Select type: Web app
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Authorize permissions, copy the Web App URL (ends with /exec),
 *    and paste it into the app's Sync Settings.
 */

const SHARED_PIN = ''; // Optional: set a shared passcode for you and Carl, e.g. '2026'

const LOG_HEADERS = [
  'id', 'athlete', 'date', 'category', 'movement_id', 'movement',
  'weight_kg', 'weight_lbs', 'pct_1rm', 'reps', 'sets', 'is_pr',
  'est_1rm_kg', 'note', 'updated_at'
];

const ATHLETE_HEADERS = [
  'athlete_id', 'display_name', 'bodyweight_kg', 'preferred_unit', 'bar_kg'
];

function getActivePin_() {
  const propPin = PropertiesService.getScriptProperties().getProperty('SHARED_PIN');
  return (propPin !== null && propPin !== '') ? String(propPin).trim() : String(SHARED_PIN || '').trim();
}

function checkPin_(providedPin) {
  const expected = getActivePin_();
  if (!expected) return true;
  return String(providedPin || '').trim() === expected;
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function ensureSheet_(ss, name, headers, defaultRows) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (defaultRows && defaultRows.length) {
      sh.getRange(2, 1, defaultRows.length, headers.length).setValues(defaultRows);
    }
  } else if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function formatCellValue_(val, header, tz) {
  if (val instanceof Date) {
    if (header === 'date') {
      return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
    }
    return val.toISOString();
  }
  return val;
}

function sheetToObjects_(sh) {
  const lastRow = sh.getLastRow();
  const lastCol = sh.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];
  const tz = Session.getScriptTimeZone() || 'UTC';
  const values = sh.getRange(1, 1, lastRow, lastCol).getValues();
  const headers = values[0].map((h) => String(h).trim());
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (row.every((c) => c === '' || c === null)) continue;
    const obj = {};
    for (let c = 0; c < headers.length; c++) {
      if (!headers[c]) continue;
      obj[headers[c]] = formatCellValue_(row[c], headers[c], tz);
    }
    rows.push(obj);
  }
  return rows;
}

function doGet(e) {
  try {
    const params = (e && e.parameter) || {};
    if (!checkPin_(params.pin)) {
      return jsonOut_({ ok: false, error: 'Invalid passcode (PIN)' });
    }
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const logsSheet = ensureSheet_(ss, 'Logs', LOG_HEADERS);
    const athletesSheet = ensureSheet_(ss, 'Athletes', ATHLETE_HEADERS, [
      ['suvinon', 'Suvinon', 73, 'kg', 20],
      ['carl', 'Carl', 75, 'kg', 20]
    ]);

    return jsonOut_({
      ok: true,
      logs: sheetToObjects_(logsSheet),
      athletes: sheetToObjects_(athletesSheet),
      serverTime: new Date().toISOString()
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);

    if (!checkPin_(body.pin)) {
      return jsonOut_({ ok: false, error: 'Invalid passcode (PIN)' });
    }

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const action = body.action;

    if (action === 'upsertLog' && body.log) {
      const sh = ensureSheet_(ss, 'Logs', LOG_HEADERS);
      const log = body.log;
      const rowData = LOG_HEADERS.map((h) => (log[h] !== undefined ? log[h] : ''));
      const rowIdx = findRowByFirstCol_(sh, String(log.id));
      if (rowIdx > 1) {
        sh.getRange(rowIdx, 1, 1, LOG_HEADERS.length).setValues([rowData]);
      } else {
        sh.appendRow(rowData);
      }
      // Keep date column formatted as plain text yyyy-MM-dd
      const targetRow = rowIdx > 1 ? rowIdx : sh.getLastRow();
      sh.getRange(targetRow, 3).setNumberFormat('@').setValue(String(log.date || ''));
      return jsonOut_({ ok: true, id: log.id });
    }

    if (action === 'deleteLog' && body.id) {
      const sh = ensureSheet_(ss, 'Logs', LOG_HEADERS);
      const rowIdx = findRowByFirstCol_(sh, String(body.id));
      if (rowIdx > 1) {
        sh.deleteRow(rowIdx);
      }
      return jsonOut_({ ok: true, deleted: rowIdx > 1 });
    }

    if (action === 'upsertAthlete' && body.athlete) {
      const sh = ensureSheet_(ss, 'Athletes', ATHLETE_HEADERS);
      const a = body.athlete;
      const rowData = ATHLETE_HEADERS.map((h) => (a[h] !== undefined ? a[h] : ''));
      const rowIdx = findRowByFirstCol_(sh, String(a.athlete_id));
      if (rowIdx > 1) {
        sh.getRange(rowIdx, 1, 1, ATHLETE_HEADERS.length).setValues([rowData]);
      } else {
        sh.appendRow(rowData);
      }
      return jsonOut_({ ok: true, athlete_id: a.athlete_id });
    }

    return jsonOut_({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  } finally {
    lock.releaseLock();
  }
}

function findRowByFirstCol_(sh, idStr) {
  const lastRow = sh.getLastRow();
  if (lastRow < 2) return -1;
  const ids = sh.getRange(2, 1, lastRow - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) {
    if (String(ids[i][0]).trim() === idStr) {
      return i + 2;
    }
  }
  return -1;
}
