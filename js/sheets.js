import { APP_CONFIG } from './config.js?v=6';
import { DEFAULT_ATHLETES, MOVEMENT_MAP } from './movements.js';
import { calcEpley1RM, LB_PER_KG } from './math.js';

const STORAGE_KEYS = {
  LOGS: 'pm_wl_logs_v1',
  ATHLETES: 'pm_wl_athletes_v1',
  SYNC: 'pm_wl_sync_v1',
  PREFS: 'pm_wl_prefs_v1',
  DEMO_FLAG: 'pm_wl_is_demo_v1'
};

export function loadLocalSyncConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SYNC);
    const parsed = raw ? JSON.parse(raw) : {};
    return {
      scriptUrl: (parsed.scriptUrl || APP_CONFIG.scriptUrl || '').trim(),
      pin: (parsed.pin || APP_CONFIG.defaultPin || '').trim(),
      lastSyncedAt: parsed.lastSyncedAt || null
    };
  } catch {
    return { scriptUrl: APP_CONFIG.scriptUrl || '', pin: APP_CONFIG.defaultPin || '', lastSyncedAt: null };
  }
}

export function saveLocalSyncConfig(cfg) {
  localStorage.setItem(STORAGE_KEYS.SYNC, JSON.stringify({
    scriptUrl: (cfg.scriptUrl || '').trim(),
    pin: (cfg.pin || '').trim(),
    lastSyncedAt: cfg.lastSyncedAt || null
  }));
}

export function loadLocalPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PREFS);
    return raw ? JSON.parse(raw) : { unit: 'kg', athleteId: 'suvinon' };
  } catch {
    return { unit: 'kg', athleteId: 'suvinon' };
  }
}

export function saveLocalPrefs(prefs) {
  localStorage.setItem(STORAGE_KEYS.PREFS, JSON.stringify(prefs));
}

export function loadLocalAthletes() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ATHLETES);
    if (!raw) return structuredClone(DEFAULT_ATHLETES);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.length) return structuredClone(DEFAULT_ATHLETES);
    return parsed;
  } catch {
    return structuredClone(DEFAULT_ATHLETES);
  }
}

export function saveLocalAthletes(athletes) {
  localStorage.setItem(STORAGE_KEYS.ATHLETES, JSON.stringify(athletes));
}

export function loadLocalLogs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.LOGS);
    if (raw === null) {
      return { logs: [], isDemo: false };
    }
    const parsed = JSON.parse(raw);
    const demoFlag = localStorage.getItem(STORAGE_KEYS.DEMO_FLAG);
    const list = Array.isArray(parsed) ? parsed : [];
    // Clean up any legacy auto-seeded demo-* rows while preserving real user entries
    if (demoFlag !== 'explicit') {
      const cleaned = list.filter((l) => !String(l.id || '').startsWith('demo-'));
      if (cleaned.length !== list.length || demoFlag === 'true') {
        localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(cleaned));
        localStorage.setItem(STORAGE_KEYS.DEMO_FLAG, 'false');
      }
      return { logs: cleaned, isDemo: false };
    }
    return { logs: list, isDemo: true };
  } catch {
    return { logs: [], isDemo: false };
  }
}

export function saveLocalLogs(logs, isDemo = false) {
  localStorage.setItem(STORAGE_KEYS.LOGS, JSON.stringify(logs));
  localStorage.setItem(STORAGE_KEYS.DEMO_FLAG, isDemo ? 'explicit' : 'false');
}

/**
 * Parse a #sync=<base64url> invite link (e.g., sent to Carl) and auto-save sync settings.
 */
export function consumeInviteHash() {
  const hash = window.location.hash || '';
  if (!hash.includes('sync=')) return null;
  try {
    const params = new URLSearchParams(hash.slice(1));
    const encoded = params.get('sync');
    if (!encoded) return null;
    const rawB64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const pad = rawB64.length % 4;
    const b64 = pad ? rawB64 + '='.repeat(4 - pad) : rawB64;
    const json = decodeURIComponent(escape(atob(b64)));
    const payload = JSON.parse(json);
    if (payload.scriptUrl) {
      saveLocalSyncConfig({
        scriptUrl: payload.scriptUrl,
        pin: payload.pin || '',
        lastSyncedAt: null
      });
    }
    const targetAthlete = params.get('athlete') || payload.athlete || null;
    if (targetAthlete) {
      const prefs = loadLocalPrefs();
      saveLocalPrefs({ ...prefs, athleteId: targetAthlete });
    }
    // Strip sensitive hash from browser URL bar immediately
    history.replaceState(null, '', window.location.pathname + window.location.search);
    return { syncedFromInvite: true, athlete: targetAthlete };
  } catch {
    return null;
  }
}

export function buildInviteLink(syncCfg, targetAthlete = 'carl') {
  const payload = JSON.stringify({
    scriptUrl: syncCfg.scriptUrl,
    pin: syncCfg.pin || '',
    athlete: targetAthlete
  });
  const encoded = btoa(unescape(encodeURIComponent(payload)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}#sync=${encoded}&athlete=${encodeURIComponent(targetAthlete)}`;
}

/**
 * Normalize a row coming from Google Sheets into app log shape.
 */
function normalizeSheetLog(r) {
  const movementId = String(r.movement_id || r.movementId || '').trim();
  const m = MOVEMENT_MAP[movementId];
  return {
    id: String(r.id || `log-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`),
    athlete: String(r.athlete || 'suvinon').trim().toLowerCase(),
    date: String(r.date || '').slice(0, 10),
    category: m ? m.category : String(r.category || 'Snatch'),
    movementId: m ? m.id : movementId,
    movement: m ? m.name : String(r.movement || movementId),
    weightKg: Number(r.weight_kg ?? r.weightKg ?? 0),
    pct: Number(r.pct_1rm ?? r.pct ?? 100),
    reps: Math.max(1, Number(r.reps ?? 1)),
    sets: Math.max(1, Number(r.sets ?? 1)),
    isPr: r.is_pr === true || String(r.is_pr).toUpperCase() === 'TRUE' || r.isPr === true,
    note: String(r.note || ''),
    updatedAt: String(r.updated_at || r.updatedAt || new Date().toISOString())
  };
}

function serializeLogForSheet(l) {
  const m = MOVEMENT_MAP[l.movementId];
  return {
    id: l.id,
    athlete: l.athlete,
    date: l.date,
    category: m ? m.category : l.category,
    movement_id: l.movementId,
    movement: m ? m.name : l.movement,
    weight_kg: Number(l.weightKg),
    weight_lbs: Math.round(Number(l.weightKg) * LB_PER_KG * 10) / 10,
    pct_1rm: Number(l.pct),
    reps: Number(l.reps),
    sets: Number(l.sets),
    is_pr: Boolean(l.isPr),
    est_1rm_kg: calcEpley1RM(Number(l.weightKg), Number(l.reps)),
    note: l.note || '',
    updated_at: l.updatedAt || new Date().toISOString()
  };
}

/**
 * Fetch all logs & athletes from Google Apps Script Web App.
 */
export async function pullFromSheet(syncCfg) {
  if (!syncCfg.scriptUrl) throw new Error('Google Apps Script URL is not configured.');
  const url = new URL(syncCfg.scriptUrl);
  url.searchParams.set('action', 'load');
  if (syncCfg.pin) url.searchParams.set('pin', syncCfg.pin);
  url.searchParams.set('_t', String(Date.now()));

  const res = await fetch(url.toString(), { method: 'GET', redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} while reading Google Sheet`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Sheet sync rejected request');

  const logs = Array.isArray(data.logs)
    ? data.logs.map(normalizeSheetLog).filter((l) => l.movementId && l.weightKg > 0 && l.date)
    : [];

  const athletes = Array.isArray(data.athletes) && data.athletes.length
    ? data.athletes.map((a, idx) => {
        const fallback = DEFAULT_ATHLETES[idx] || DEFAULT_ATHLETES[0];
        const id = String(a.athlete_id || a.id || fallback.id).trim().toLowerCase();
        const matchDef = DEFAULT_ATHLETES.find((d) => d.id === id) || fallback;
        return {
          id,
          name: String(a.display_name || a.name || matchDef.name).trim(),
          bodyweightKg: Number(a.bodyweight_kg ?? a.bodyweightKg ?? matchDef.bodyweightKg) || 73,
          unit: String(a.preferred_unit || a.unit || 'kg') === 'lbs' ? 'lbs' : 'kg',
          barKg: Number(a.bar_kg ?? a.barKg ?? 20) === 15 ? 15 : 20,
          accent: matchDef.accent
        };
      })
    : loadLocalAthletes();

  return { logs, athletes };
}

/**
 * Push a mutation (upsertLog / deleteLog / upsertAthlete) using CORS-safe text/plain POST.
 */
export async function pushMutationToSheet(syncCfg, body) {
  if (!syncCfg.scriptUrl) return { skipped: true };
  const payload = { ...body, pin: syncCfg.pin || '' };
  if (payload.log) payload.log = serializeLogForSheet(payload.log);

  const res = await fetch(syncCfg.scriptUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload)
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} while writing to Google Sheet`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || 'Sheet write failed');
  return data;
}

export function exportLogsAsCSV(logs) {
  const headers = ['id', 'athlete', 'date', 'category', 'movement_id', 'movement', 'weight_kg', 'weight_lbs', 'pct_1rm', 'reps', 'sets', 'is_pr', 'est_1rm_kg', 'note', 'updated_at'];
  const csvEsc = (v) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = [headers.join(',')];
  for (const l of logs) {
    const row = serializeLogForSheet(l);
    rows.push(headers.map((h) => csvEsc(row[h])).join(','));
  }
  return rows.join('\n');
}
