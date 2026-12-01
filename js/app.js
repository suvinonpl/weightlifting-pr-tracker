import {
  CATEGORIES,
  CATEGORY_COLORS,
  MOVEMENTS,
  MOVEMENT_MAP,
  RATIO_BENCHMARKS,
  buildSampleLogs
} from './movements.js';
import {
  esc,
  todayISO,
  formatDateEn,
  formatWeight,
  toDisplayNumber,
  fromDisplayNumber,
  unitSuffix,
  calcEpley1RM,
  calcSinclair,
  getIntensityMeta,
  getAthleteLogs,
  getMovementPR,
  getOlympicEstTotal,
  calculatePlates,
  formatPlateBreakdown
} from './math.js';
import {
  renderBarbellSVG,
  renderDateChart,
  renderCompareChart,
  renderHeatmap,
  renderMultiLiftChart
} from './charts.js';
import {
  loadLocalSyncConfig,
  saveLocalSyncConfig,
  loadLocalPrefs,
  saveLocalPrefs,
  loadLocalAthletes,
  saveLocalAthletes,
  loadLocalLogs,
  saveLocalLogs,
  consumeInviteHash,
  buildInviteLink,
  pullFromSheet,
  pushMutationToSheet,
  exportLogsAsCSV
} from './sheets.js?v=6';

// =========================================================================
// STATE
// =========================================================================
const inviteResult = consumeInviteHash();
const prefs = loadLocalPrefs();
const localLogsBundle = loadLocalLogs();

const state = {
  athletes: loadLocalAthletes(),
  logs: localLogsBundle.logs,
  isDemo: localLogsBundle.isDemo,
  syncCfg: loadLocalSyncConfig(),
  syncState: 'local', // 'local' | 'syncing' | 'synced' | 'error'
  unit: prefs.unit === 'lbs' ? 'lbs' : 'kg',
  activeAthleteId: prefs.athleteId || 'suvinon', // 'suvinon' | 'carl' | 'compare'
  activeTab: 'overview', // 'overview' | 'timeline' | 'analytics'
  selectedMovementId: 'squat_snatch',
  filterCategory: 'All',
  searchQuery: '',
  activePct: 85,
  sim1RmKg: null,
  estInputKg: 80,
  estInputReps: 3,
  showSessionsOnChart: true,
  selectedLogId: null,
  selectedHeatDate: null,
  timelineFilter: 'all', // 'all' | 'pr'
  multiSeries: ['squat_snatch', 'clean_and_jerk', 'squat_clean', 'back_squat'],
  // Modal state
  editingLogId: null,
  modalMode: 'session'
};

if (state.syncCfg.scriptUrl) {
  state.syncState = 'synced';
}

function getAthlete(id = state.activeAthleteId) {
  return state.athletes.find((a) => a.id === id) || state.athletes[0];
}

let toastTimer = null;
function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

// =========================================================================
// HEADER & SYNC STATUS
// =========================================================================
function renderHeader() {
  const isCompare = state.activeAthleteId === 'compare';
  const ath = getAthlete(isCompare ? state.athletes[0].id : state.activeAthleteId);
  const totals = getOlympicEstTotal(state.logs, ath.id);
  const sinclair = calcSinclair(totals.totalKg, ath.bodyweightKg);

  const subEl = document.getElementById('header-sub');
  if (isCompare) {
    subEl.textContent = `${state.athletes[0].name} vs ${state.athletes[1].name} · ${MOVEMENTS.length} Weightlifting Movements`;
  } else {
    subEl.textContent = `${ath.name} · BW ${formatWeight(ath.bodyweightKg, state.unit, 0)} ${unitSuffix(state.unit)} · Est. Sinclair ${sinclair}`;
  }

  // Athlete Switcher
  const sw = document.getElementById('athlete-switcher');
  sw.innerHTML = [
    ...state.athletes.map((a) => {
      const cls = state.activeAthleteId === a.id ? `active active-${a.id}` : '';
      return `<button type="button" class="${cls}" data-action="set-athlete" data-athlete="${esc(a.id)}">
        <span class="dot" style="background:${a.accent};"></span>${esc(a.name)}
      </button>`;
    }),
    `<button type="button" class="${isCompare ? 'active active-compare' : ''}" data-action="set-athlete" data-athlete="compare">VS Compare</button>`
  ].join('');

  // Units
  document.getElementById('unit-kg').className = state.unit === 'kg' ? 'active' : '';
  document.getElementById('unit-lbs').className = state.unit === 'lbs' ? 'active' : '';

  // Sync pill
  const dot = document.getElementById('sync-dot');
  const lbl = document.getElementById('sync-label');
  dot.className = `sync-dot ${state.syncState}`;
  if (state.syncState === 'syncing') lbl.textContent = 'Syncing...';
  else if (state.syncState === 'synced') lbl.textContent = 'Google Sheet';
  else if (state.syncState === 'error') lbl.textContent = 'Sync Error';
  else lbl.textContent = 'Connect Sheet';
}

// =========================================================================
// OVERVIEW TAB (Movement List + Plate Loader + % 1RM Simulator + Date Chart)
// =========================================================================
function renderOverviewTab(athlete) {
  const movement = MOVEMENT_MAP[state.selectedMovementId] || MOVEMENTS[0];
  const prInfo = getMovementPR(state.logs, athlete.id, movement.id);
  const base1RmKg = state.sim1RmKg !== null ? state.sim1RmKg : (prInfo.weightKg || (movement.noBar ? 25 : 60));
  const isSim = state.sim1RmKg !== null;
  const targetKg = base1RmKg * (state.activePct / 100);
  const plateInfo = movement.noBar
    ? { barLabel: 'Dip Belt', loadedLabel: `+${formatWeight(targetKg, state.unit)} ${unitSuffix(state.unit)}`, plates: [] }
    : calculatePlates(targetKg, athlete.barKg, state.unit);
  const pctButtons = [65, 70, 75, 80, 85, 90, 95, 100];
  const pctTable = [50, 60, 65, 70, 75, 80, 85, 90, 95, 100, 102.5, 105];
  const est1RmKg = calcEpley1RM(state.estInputKg, state.estInputReps);

  const q = state.searchQuery.trim().toLowerCase();
  const visibleMovements = MOVEMENTS.filter((m) => {
    const okCat = state.filterCategory === 'All' || m.category === state.filterCategory;
    const okQ = !q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q) || m.short.toLowerCase().includes(q);
    return okCat && okQ;
  });

  // Group movements cleanly by category when showing All
  let listRowsHtml = '';
  let lastCat = '';
  for (const m of visibleMovements) {
    if (m.category !== lastCat) {
      lastCat = m.category;
      listRowsHtml += `<div class="cat-divider"><i class="dot" style="background:${CATEGORY_COLORS[m.category]};"></i>${m.category}</div>`;
    }
    const pr = getMovementPR(state.logs, athlete.id, m.id);
    const mLogs = getAthleteLogs(state.logs, athlete.id, m.id);
    const latest = mLogs[mLogs.length - 1];
    const selected = m.id === movement.id;
    listRowsHtml += `
      <button type="button" class="lift-row ${selected ? 'selected' : ''}"
        style="${selected ? `border-color:${m.color};` : ''}"
        data-action="select-movement" data-movement="${m.id}">
        <div class="lift-row-left">
          <span class="lift-accent" style="background:${m.color};"></span>
          <div style="min-width:0;">
            <div class="lift-name">${esc(m.name)}</div>
            <div class="lift-meta">
              ${pr.date ? `PR: ${formatDateEn(pr.date, false)}` : 'No PR logged'}
              ${latest && !latest.isPr ? ` · <span style="color:#58A6FF;">Last ${Math.round(latest.pct)}% (${formatWeight(latest.weightKg, state.unit)})</span>` : ''}
            </div>
          </div>
        </div>
        <div class="lift-weight">
          <strong class="tabular">${pr.weightKg ? formatWeight(pr.weightKg, state.unit) : '—'}</strong>
          <span class="small muted">${pr.weightKg ? unitSuffix(state.unit) : 'Tap to log'}</span>
        </div>
      </button>
    `;
  }

  const leftCol = `
    <section class="card stack" style="gap:10px;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <h3 class="card-title">Movements (${visibleMovements.length}/${MOVEMENTS.length})</h3>
        <span class="small muted">${esc(athlete.name)}</span>
      </div>

      <input id="movement-search" type="search" class="search-input" value="${esc(state.searchQuery)}" placeholder="Search movement (e.g. Snatch, Jerk, Pull)..." />

      <div class="chip-row">
        <button type="button" class="chip ${state.filterCategory === 'All' ? 'chip-active' : ''}" data-action="filter-cat" data-cat="All">All</button>
        ${CATEGORIES.map((c) => `
          <button type="button" class="chip ${state.filterCategory === c.id ? 'chip-active' : ''}" data-action="filter-cat" data-cat="${c.id}">
            ${c.label}
          </button>
        `).join('')}
      </div>

      <div class="movement-list">${listRowsHtml || '<p class="muted small">No movements match your search.</p>'}</div>
    </section>
  `;

  const rightCol = `
    <section class="stack">
      <!-- Plate Loader + % 1RM Simulator -->
      <div class="card">
        <div class="card-head">
          <div>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">
              <span class="small" style="font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:${movement.color};">${esc(movement.category)} · ${esc(movement.name)}</span>
              ${isSim ? `<span class="pill" style="background:rgba(163,113,247,0.2);color:#C084FC;">Simulated 1RM</span>` : ''}
              ${!prInfo.weightKg && !isSim ? `<span class="pill" style="background:rgba(250,204,21,0.16);color:#FACC15;">Preview ${formatWeight(base1RmKg, state.unit)} ${unitSuffix(state.unit)} base — Log PR</span>` : ''}
            </div>
            <div class="loader-readout">
              <span id="pl-loaded" class="loader-big tabular">${plateInfo.loadedLabel}</span>
              <span id="pl-pct-badge" class="pill tabular" style="background:rgba(225,29,72,0.2);color:#FB7185;">${state.activePct}% of ${formatWeight(base1RmKg, state.unit)} ${unitSuffix(state.unit)}</span>
            </div>
            <div class="small muted" style="margin-top:4px;">
              ${prInfo.weightKg ? `Current 1RM PR: <strong>${formatWeight(prInfo.weightKg, state.unit)} ${unitSuffix(state.unit)}</strong> (${formatDateEn(prInfo.date)})` : 'No 1RM PR recorded yet for this movement.'}
            </div>
          </div>

          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
            ${movement.noBar ? `<span class="pill" style="background:#0B0E14;border:1px solid #232B3B;color:#34D399;">Added Belt Weight</span>` : `
            <div class="segmented" role="group" aria-label="Barbell weight">
              <button type="button" class="${athlete.barKg === 20 ? 'active' : ''}" data-action="set-bar" data-bar="20">${state.unit === 'kg' ? '20 kg Bar' : '45 lb Bar'}</button>
              <button type="button" class="${athlete.barKg === 15 ? 'active' : ''}" data-action="set-bar" data-bar="15">${state.unit === 'kg' ? '15 kg Bar' : '35 lb Bar'}</button>
            </div>`}
            <button id="pl-log-btn" type="button" class="btn btn-green" data-action="open-log" data-movement="${movement.id}" data-mode="session" data-pct="${state.activePct}">
              + Log ${state.activePct}% Today
            </button>
          </div>
        </div>

        <div id="pl-bar-box" class="bar-box">
          ${movement.noBar
            ? `<div class="bar-caption mono" style="padding:12px 0;">Dip Belt / Added Load: <strong style="color:#34D399;font-size:15px;">+${formatWeight(targetKg, state.unit)} ${unitSuffix(state.unit)}</strong> <span class="muted">(Bodyweight ${formatWeight(athlete.bodyweightKg, state.unit, 0)} + ${formatWeight(targetKg, state.unit)} = ${formatWeight(athlete.bodyweightKg + targetKg, state.unit)} ${unitSuffix(state.unit)} total)</span></div>`
            : `${renderBarbellSVG(plateInfo.plates)}<div class="bar-caption mono">Bar ${plateInfo.barLabel} · Load per side: <strong style="color:#F8FAFC;">${formatPlateBreakdown(plateInfo.plates, state.unit)}</strong></div>`}
        </div>

        <div class="pct-pills">
          ${pctButtons.map((p) => `
            <button type="button" class="pct-pill tabular ${state.activePct === p ? 'active' : ''}" data-action="set-pct" data-pct="${p}">${p}%</button>
          `).join('')}
        </div>

        <div class="slider-row">
          <span class="small muted" style="font-weight:700;">Test % 1RM:</span>
          <input id="pl-slider" type="range" min="50" max="105" step="1" value="${state.activePct}" aria-label="Percentage of 1RM slider" />
          <span id="pl-slider-readout" class="mono tabular" style="font-weight:800;min-width:44px;text-align:right;">${state.activePct}%</span>
        </div>

        <hr class="divider" />

        <!-- % 1RM Matrix + What-If Simulator -->
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px;">
          <strong style="font-size:13px;">% of 1RM Chart &amp; What-If Simulator</strong>
          <div class="sim-controls">
            <button type="button" class="btn btn-subtle btn-sm" data-action="nudge-sim" data-delta="-2.5">-2.5</button>
            <span class="pill tabular" style="background:#0B0E14;border:1px solid ${isSim ? '#A371F7' : '#232B3B'};color:${isSim ? '#C084FC' : '#FACC15'};">
              Base 1RM: ${formatWeight(base1RmKg, state.unit)} ${unitSuffix(state.unit)}
            </span>
            <button type="button" class="btn btn-subtle btn-sm" data-action="nudge-sim" data-delta="2.5">+2.5</button>
            ${isSim ? `<button type="button" class="btn btn-danger btn-sm" data-action="reset-sim">Use Actual PR</button>` : ''}
          </div>
        </div>

        <div class="pct-grid">
          ${pctTable.map((p) => {
            const wKg = base1RmKg * (p / 100);
            const active = Math.abs(state.activePct - p) < 0.1;
            return `
              <button type="button" class="pct-cell ${active ? 'active' : ''}" data-action="set-pct" data-pct="${p}">
                <div class="p-label tabular" style="${p > 100 ? 'color:#FACC15;' : ''}">${p}%</div>
                <div class="p-val tabular">${formatWeight(wKg, state.unit)} <span class="small muted">${unitSuffix(state.unit)}</span></div>
              </button>
            `;
          }).join('')}
        </div>

        <!-- Estimated 1RM Calculator -->
        <div class="est-box">
          <div class="est-inputs">
            <strong style="color:#3FB950;">Est. 1RM Calc:</strong>
            <input id="est-weight-input" type="number" step="0.5" min="1" max="500" class="inline-input tabular" value="${toDisplayNumber(state.estInputKg, state.unit)}" aria-label="Weight lifted" />
            <span class="muted">${unitSuffix(state.unit)} ×</span>
            <select id="est-reps-input" class="inline-input" style="width:auto;" aria-label="Reps performed">
              ${[1, 2, 3, 4, 5, 6, 8, 10].map((r) => `<option value="${r}" ${state.estInputReps === r ? 'selected' : ''}>${r} rep${r > 1 ? 's' : ''}</option>`).join('')}
            </select>
            <span>→ <strong class="tabular" style="color:#FACC15;">${formatWeight(est1RmKg, state.unit)} ${unitSuffix(state.unit)}</strong></span>
          </div>
          <button type="button" class="btn btn-subtle btn-sm" style="color:#C084FC;" data-action="apply-est-sim" data-kg="${est1RmKg}">Simulate as 1RM</button>
        </div>
      </div>

      <!-- Chronological Date Chart for Selected Movement -->
      ${renderDateChart({
        logs: getAthleteLogs(state.logs, athlete.id, movement.id),
        movement,
        unit: state.unit,
        showSessions: state.showSessionsOnChart,
        selectedLogId: state.selectedLogId,
        athleteName: athlete.name
      })}
    </section>
  `;

  return `<div class="overview-grid">${leftCol}${rightCol}</div>`;
}

// =========================================================================
// TIMELINE & DAILY % LOGBOOK TAB
// =========================================================================
function renderTimelineTab(athlete) {
  const movement = MOVEMENT_MAP[state.selectedMovementId] || MOVEMENTS[0];
  const allMoveLogs = getAthleteLogs(state.logs, athlete.id, movement.id);
  const tableLogs = [...allMoveLogs]
    .reverse()
    .filter((l) => (state.timelineFilter === 'pr' ? l.isPr : true));

  const movementSelectOptions = CATEGORIES.map((c) => `
    <optgroup label="${c.label}">
      ${MOVEMENTS.filter((m) => m.category === c.id).map((m) =>
        `<option value="${m.id}" ${m.id === movement.id ? 'selected' : ''}>${esc(m.name)}</option>`
      ).join('')}
    </optgroup>
  `).join('');

  return `
    <div class="stack">
      <div class="card" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px;">
        <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
          <label for="timeline-movement-select" class="small muted" style="font-weight:700;">Movement:</label>
          <select id="timeline-movement-select" class="search-input" style="width:auto;min-width:210px;">
            ${movementSelectOptions}
          </select>
          <div class="segmented">
            <button type="button" class="${state.timelineFilter === 'all' ? 'active' : ''}" data-action="set-timeline-filter" data-filter="all">All Logs (${allMoveLogs.length})</button>
            <button type="button" class="${state.timelineFilter === 'pr' ? 'active' : ''}" data-action="set-timeline-filter" data-filter="pr">PRs Only (${allMoveLogs.filter((l) => l.isPr).length})</button>
          </div>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-subtle" data-action="open-log" data-movement="${movement.id}" data-mode="session">+ Daily % Session</button>
          <button type="button" class="btn btn-primary" data-action="open-log" data-movement="${movement.id}" data-mode="pr">+ Log PR</button>
        </div>
      </div>

      ${renderDateChart({
        logs: allMoveLogs,
        movement,
        unit: state.unit,
        showSessions: state.showSessionsOnChart,
        selectedLogId: state.selectedLogId,
        athleteName: athlete.name
      })}

      <div class="card">
        <div class="card-head">
          <div>
            <h3 class="card-title">Logbook · ${esc(movement.name)} (${esc(athlete.name)})</h3>
            <p class="muted small">Chronological PR dates and daily working sets with intensity %</p>
          </div>
          <span class="small mono muted">${tableLogs.length} entries</span>
        </div>

        ${tableLogs.length ? `
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Intensity / Type</th>
                  <th>Weight</th>
                  <th>Sets × Reps</th>
                  <th>Est. 1RM</th>
                  <th>Notes</th>
                  <th style="text-align:right;">Actions</th>
                </tr>
              </thead>
              <tbody>
                ${tableLogs.map((l) => {
                  const badge = getIntensityMeta(l.pct, l.isPr);
                  const est = calcEpley1RM(l.weightKg, l.reps);
                  return `
                    <tr>
                      <td class="mono tabular" style="white-space:nowrap;">${formatDateEn(l.date)}</td>
                      <td>
                        <span class="pill tabular" style="background:${badge.bg};color:${badge.fg};">
                          ${l.isPr ? 'PR · 100%' : `${Math.round(l.pct)}% · ${badge.label}`}
                        </span>
                      </td>
                      <td class="tabular" style="font-weight:900;white-space:nowrap;">${formatWeight(l.weightKg, state.unit)} ${unitSuffix(state.unit)}</td>
                      <td class="tabular" style="white-space:nowrap;">${l.sets} × ${l.reps}</td>
                      <td class="tabular" style="color:#3FB950;font-weight:700;white-space:nowrap;">${formatWeight(est, state.unit)} ${unitSuffix(state.unit)}</td>
                      <td class="muted small">${esc(l.note || '—')}</td>
                      <td style="text-align:right;white-space:nowrap;">
                        <button type="button" class="btn btn-subtle btn-sm" data-action="load-bar" data-kg="${l.weightKg}">Plates</button>
                        <button type="button" class="btn btn-subtle btn-sm" data-action="edit-log" data-log-id="${esc(l.id)}">Edit</button>
                        <button type="button" class="btn btn-danger btn-sm" data-action="delete-log" data-log-id="${esc(l.id)}">Delete</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `<p class="muted small">No entries logged yet. Click <strong>+ Log PR</strong> or <strong>+ Daily % Session</strong> to start tracking.</p>`}
      </div>
    </div>
  `;
}

// =========================================================================
// ANALYTICS TAB (GitHub Heatmap + Multi-Lift Chart + Ratio Diagnostics)
// =========================================================================
function renderAnalyticsTab(athlete) {
  const athleteLogs = getAthleteLogs(state.logs, athlete.id);

  const ratioRows = RATIO_BENCHMARKS.map((r) => {
    const numKg = getMovementPR(state.logs, athlete.id, r.num).weightKg;
    const denKg = getMovementPR(state.logs, athlete.id, r.den).weightKg;
    if (!numKg || !denKg) {
      return `
        <div>
          <div class="ratio-row-head">
            <span>${r.label}</span>
            <span class="muted mono">Need both PRs</span>
          </div>
          <div class="ratio-track"></div>
          <div class="ratio-foot"><span>${r.hint}</span><span class="mono">Target ${r.min}–${r.max}%</span></div>
        </div>
      `;
    }
    const pct = (numKg / denKg) * 100;
    const inRange = pct >= r.min && pct <= r.max;
    const color = inRange ? '#3FB950' : (pct < r.min ? '#FACC15' : '#58A6FF');
    const status = inRange ? 'Balanced' : (pct < r.min ? 'Below target' : 'Above target');
    const scaleMin = Math.min(60, r.min - 15);
    const scaleMax = Math.max(125, r.max + 15);
    const pos = Math.max(3, Math.min(97, ((pct - scaleMin) / (scaleMax - scaleMin)) * 100));
    const zLeft = ((r.min - scaleMin) / (scaleMax - scaleMin)) * 100;
    const zW = ((r.max - r.min) / (scaleMax - scaleMin)) * 100;
    return `
      <div>
        <div class="ratio-row-head">
          <strong>${r.label}</strong>
          <span class="mono tabular" style="color:${color};font-weight:800;">${pct.toFixed(1)}% (${status})</span>
        </div>
        <div class="ratio-track">
          <div class="ratio-zone" style="left:${zLeft.toFixed(1)}%;width:${zW.toFixed(1)}%;"></div>
          <div class="ratio-pin" style="left:calc(${pos.toFixed(1)}% - 4px);background:${color};"></div>
        </div>
        <div class="ratio-foot">
          <span>${r.hint}</span>
          <span class="mono">Target ${r.min}–${r.max}%</span>
        </div>
      </div>
    `;
  }).join('');

  return `
    <div class="stack">
      ${renderHeatmap({ logs: athleteLogs, selectedDate: state.selectedHeatDate, unit: state.unit })}

      <div class="two-col-grid">
        ${renderMultiLiftChart({
          allLogs: state.logs,
          athleteId: athlete.id,
          selectedIds: state.multiSeries,
          unit: state.unit
        })}

        <div class="card">
          <div class="card-head">
            <div>
              <h3 class="card-title">Weightlifting Ratio Diagnostics</h3>
              <p class="muted small">Compare your lifts against classic Olympic weightlifting ratios</p>
            </div>
            <span class="pill mono" style="background:#0B0E14;color:#58A6FF;">${esc(athlete.name)}</span>
          </div>
          <div class="ratio-list">${ratioRows}</div>
        </div>
      </div>
    </div>
  `;
}

// =========================================================================
// HEAD-TO-HEAD COMPARE VIEW (Suvinon vs Carl across all 21 Movements)
// =========================================================================
function renderCompareView() {
  const [a1, a2] = state.athletes;
  const t1 = getOlympicEstTotal(state.logs, a1.id);
  const t2 = getOlympicEstTotal(state.logs, a2.id);
  const sin1 = calcSinclair(t1.totalKg, a1.bodyweightKg);
  const sin2 = calcSinclair(t2.totalKg, a2.bodyweightKg);
  const selMovement = MOVEMENT_MAP[state.selectedMovementId] || MOVEMENTS[2];

  const movementSelectOptions = CATEGORIES.map((c) => `
    <optgroup label="${c.label}">
      ${MOVEMENTS.filter((m) => m.category === c.id).map((m) =>
        `<option value="${m.id}" ${m.id === selMovement.id ? 'selected' : ''}>${esc(m.name)}</option>`
      ).join('')}
    </optgroup>
  `).join('');

  let rowsHtml = '';
  let lastCat = '';
  for (const m of MOVEMENTS) {
    if (m.category !== lastCat) {
      lastCat = m.category;
      rowsHtml += `
        <tr style="background:#0E121B;">
          <td colspan="5" style="font-weight:800;font-size:12px;color:${CATEGORY_COLORS[m.category]};text-transform:uppercase;letter-spacing:0.06em;">
            ${m.category}
          </td>
        </tr>
      `;
    }
    const pr1 = getMovementPR(state.logs, a1.id, m.id);
    const pr2 = getMovementPR(state.logs, a2.id, m.id);
    const diffKg = pr1.weightKg && pr2.weightKg ? pr1.weightKg - pr2.weightKg : null;
    let diffBadge = '<span class="muted">—</span>';
    if (diffKg !== null) {
      if (Math.abs(diffKg) < 0.1) diffBadge = `<span class="pill" style="background:#1C2433;color:#CBD5E1;">Tie</span>`;
      else if (diffKg > 0) diffBadge = `<span class="pill tabular" style="background:rgba(225,29,72,0.18);color:#FDA4AF;">${esc(a1.name)} +${formatWeight(diffKg, state.unit)}</span>`;
      else diffBadge = `<span class="pill tabular" style="background:rgba(88,166,255,0.18);color:#93C5FD;">${esc(a2.name)} +${formatWeight(Math.abs(diffKg), state.unit)}</span>`;
    }
    rowsHtml += `
      <tr>
        <td>
          <button type="button" class="btn btn-subtle btn-sm" style="border-color:${m.id === selMovement.id ? m.color : 'transparent'};background:transparent;padding:2px 6px;" data-action="select-movement" data-movement="${m.id}">
            <strong>${esc(m.name)}</strong>
          </button>
        </td>
        <td class="tabular">
          <strong style="color:${pr1.weightKg >= pr2.weightKg && pr1.weightKg ? '#FDA4AF' : '#F8FAFC'};">${pr1.weightKg ? `${formatWeight(pr1.weightKg, state.unit)} ${unitSuffix(state.unit)}` : '—'}</strong>
          <div class="small muted">${pr1.date ? formatDateEn(pr1.date, false) : ''}</div>
        </td>
        <td class="tabular">
          <strong style="color:${pr2.weightKg >= pr1.weightKg && pr2.weightKg ? '#93C5FD' : '#F8FAFC'};">${pr2.weightKg ? `${formatWeight(pr2.weightKg, state.unit)} ${unitSuffix(state.unit)}` : '—'}</strong>
          <div class="small muted">${pr2.date ? formatDateEn(pr2.date, false) : ''}</div>
        </td>
        <td>${diffBadge}</td>
        <td style="text-align:right;">
          <button type="button" class="btn btn-subtle btn-sm" data-action="select-movement" data-movement="${m.id}">Graph</button>
        </td>
      </tr>
    `;
  }

  return `
    <div class="stack">
      <div class="form-grid-2">
        <div class="card" style="border-color:rgba(225,29,72,0.4);">
          <div class="card-head" style="margin-bottom:8px;">
            <div>
              <h3 class="card-title" style="color:#FDA4AF;">${esc(a1.name)}</h3>
              <div class="small muted">BW ${formatWeight(a1.bodyweightKg, state.unit, 0)} ${unitSuffix(state.unit)} · Est. Sinclair ${sin1}</div>
            </div>
            <button type="button" class="btn btn-subtle btn-sm" data-action="set-athlete" data-athlete="${esc(a1.id)}">Open Profile →</button>
          </div>
          <div class="form-grid-3">
            <div><div class="small muted">Squat Snatch</div><strong class="tabular" style="font-size:18px;">${t1.snatchKg ? `${formatWeight(t1.snatchKg, state.unit)} ${unitSuffix(state.unit)}` : '—'}</strong></div>
            <div><div class="small muted">Clean &amp; Jerk</div><strong class="tabular" style="font-size:18px;">${t1.cjKg ? `${formatWeight(t1.cjKg, state.unit)} ${unitSuffix(state.unit)}` : '—'}</strong></div>
            <div><div class="small muted">${t1.hasDirectCJ ? 'Olympic Total' : 'Est. Total'}</div><strong class="tabular" style="font-size:18px;color:#FACC15;">${t1.totalKg ? `${formatWeight(t1.totalKg, state.unit)} ${unitSuffix(state.unit)}` : '—'}</strong></div>
          </div>
        </div>

        <div class="card" style="border-color:rgba(88,166,255,0.4);">
          <div class="card-head" style="margin-bottom:8px;">
            <div>
              <h3 class="card-title" style="color:#93C5FD;">${esc(a2.name)}</h3>
              <div class="small muted">BW ${formatWeight(a2.bodyweightKg, state.unit, 0)} ${unitSuffix(state.unit)} · Est. Sinclair ${sin2}</div>
            </div>
            <button type="button" class="btn btn-subtle btn-sm" data-action="set-athlete" data-athlete="${esc(a2.id)}">Open Profile →</button>
          </div>
          <div class="form-grid-3">
            <div><div class="small muted">Squat Snatch</div><strong class="tabular" style="font-size:18px;">${t2.snatchKg ? `${formatWeight(t2.snatchKg, state.unit)} ${unitSuffix(state.unit)}` : '—'}</strong></div>
            <div><div class="small muted">Clean &amp; Jerk</div><strong class="tabular" style="font-size:18px;">${t2.cjKg ? `${formatWeight(t2.cjKg, state.unit)} ${unitSuffix(state.unit)}` : '—'}</strong></div>
            <div><div class="small muted">${t2.hasDirectCJ ? 'Olympic Total' : 'Est. Total'}</div><strong class="tabular" style="font-size:18px;color:#FACC15;">${t2.totalKg ? `${formatWeight(t2.totalKg, state.unit)} ${unitSuffix(state.unit)}` : '—'}</strong></div>
          </div>
        </div>
      </div>

      <div class="card" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;">
        <div style="display:flex;align-items:center;gap:10px;">
          <label for="compare-movement-select" class="small muted" style="font-weight:700;">Compare Curve:</label>
          <select id="compare-movement-select" class="search-input" style="width:auto;min-width:210px;">${movementSelectOptions}</select>
        </div>
        <span class="small muted">Click any movement below to plot head-to-head PR history</span>
      </div>

      ${renderCompareChart({ allLogs: state.logs, athletes: state.athletes, movement: selMovement, unit: state.unit })}

      <div class="card">
        <div class="card-head">
          <h3 class="card-title">All ${MOVEMENTS.length} Movements — Head-to-Head PR Board</h3>
          <span class="small muted">Units: ${unitSuffix(state.unit).toUpperCase()}</span>
        </div>
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Movement</th>
                <th style="color:#FDA4AF;">${esc(a1.name)}</th>
                <th style="color:#93C5FD;">${esc(a2.name)}</th>
                <th>Difference</th>
                <th style="text-align:right;">Chart</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    </div>
  `;
}

// =========================================================================
// MAIN RENDER
// =========================================================================
function render() {
  renderHeader();
  const root = document.getElementById('app-root');
  const statusBanner = !state.syncCfg.scriptUrl
    ? `
      <div class="demo-banner">
        <span>${state.isDemo ? 'Sample data loaded (local browser only).' : 'Local Mode — Not connected to Google Sheet yet. Entries are stored only on this browser until you connect.'}</span>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-green btn-sm" data-action="open-sync">Connect Google Sheet</button>
          ${state.isDemo ? `<button type="button" class="btn btn-subtle btn-sm" data-action="clear-local">Clear Sample</button>` : ''}
        </div>
      </div>
    `
    : '';

  if (state.activeAthleteId === 'compare') {
    root.innerHTML = `${statusBanner}${renderCompareView()}`;
    return;
  }

  const ath = getAthlete(state.activeAthleteId);
  const ssn = getMovementPR(state.logs, ath.id, 'squat_snatch');
  const cj = getMovementPR(state.logs, ath.id, 'clean_and_jerk');
  const scln = getMovementPR(state.logs, ath.id, 'squat_clean');
  const bs = getMovementPR(state.logs, ath.id, 'back_squat');
  const totals = getOlympicEstTotal(state.logs, ath.id);

  const kpiStrip = `
    <section class="kpi-strip" aria-label="Key PR summary">
      <div class="kpi-card">
        <div class="kpi-label">Squat Snatch</div>
        <div class="kpi-value tabular" style="color:#FB7185;">${ssn.weightKg ? `${formatWeight(ssn.weightKg, state.unit)} <span class="small muted">${unitSuffix(state.unit)}</span>` : '—'}</div>
        <div class="kpi-sub">${ssn.date ? formatDateEn(ssn.date, false) : 'Not logged'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Clean &amp; Jerk</div>
        <div class="kpi-value tabular" style="color:#10B981;">${cj.weightKg ? `${formatWeight(cj.weightKg, state.unit)} <span class="small muted">${unitSuffix(state.unit)}</span>` : '—'}</div>
        <div class="kpi-sub">${cj.date ? formatDateEn(cj.date, false) : 'Not logged'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Squat Clean</div>
        <div class="kpi-value tabular" style="color:#4ADE80;">${scln.weightKg ? `${formatWeight(scln.weightKg, state.unit)} <span class="small muted">${unitSuffix(state.unit)}</span>` : '—'}</div>
        <div class="kpi-sub">${scln.date ? formatDateEn(scln.date, false) : 'Not logged'}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Back Squat</div>
        <div class="kpi-value tabular" style="color:#A371F7;">${bs.weightKg ? `${formatWeight(bs.weightKg, state.unit)} <span class="small muted">${unitSuffix(state.unit)}</span>` : '—'}</div>
        <div class="kpi-sub">${bs.date ? formatDateEn(bs.date, false) : 'Not logged'}</div>
      </div>
      <div class="kpi-card kpi-gold">
        <div class="kpi-label" style="color:#FACC15;">${totals.hasDirectCJ ? 'Olympic Total' : 'Est. Olympic Total'}</div>
        <div class="kpi-value tabular" style="color:#FACC15;">${totals.totalKg ? `${formatWeight(totals.totalKg, state.unit)} <span class="small muted">${unitSuffix(state.unit)}</span>` : '—'}</div>
        <div class="kpi-sub">${totals.totalKg ? `${(totals.totalKg / ath.bodyweightKg).toFixed(2)}× BW · Sin ${calcSinclair(totals.totalKg, ath.bodyweightKg)}` : 'Snatch + Clean & Jerk'}</div>
      </div>
    </section>
  `;

  const navRow = `
    <nav class="nav-row" role="tablist" aria-label="Views">
      <div class="nav-tabs">
        <button type="button" role="tab" aria-selected="${state.activeTab === 'overview'}" class="nav-tab ${state.activeTab === 'overview' ? 'active' : ''}" data-action="set-tab" data-tab="overview">
          Overview · Plate Loader &amp; % 1RM
        </button>
        <button type="button" role="tab" aria-selected="${state.activeTab === 'timeline'}" class="nav-tab ${state.activeTab === 'timeline' ? 'active' : ''}" data-action="set-tab" data-tab="timeline">
          PR Timeline &amp; Daily % Logbook
        </button>
        <button type="button" role="tab" aria-selected="${state.activeTab === 'analytics'}" class="nav-tab ${state.activeTab === 'analytics' ? 'active' : ''}" data-action="set-tab" data-tab="analytics">
          Heatmap &amp; Ratio Analytics
        </button>
      </div>
    </nav>
  `;

  let tabContent = '';
  if (state.activeTab === 'overview') tabContent = renderOverviewTab(ath);
  else if (state.activeTab === 'timeline') tabContent = renderTimelineTab(ath);
  else tabContent = renderAnalyticsTab(ath);

  root.innerHTML = `${statusBanner}${kpiStrip}${navRow}${tabContent}`;
}

// =========================================================================
// SMOOTH SLIDER DOM PATCH (NO POINTER INTERRUPTION)
// =========================================================================
function patchPlateLoaderSlider(pct) {
  state.activePct = pct;
  const ath = getAthlete();
  const movement = MOVEMENT_MAP[state.selectedMovementId] || MOVEMENTS[0];
  const prKg = getMovementPR(state.logs, ath.id, state.selectedMovementId).weightKg;
  const base1RmKg = state.sim1RmKg !== null ? state.sim1RmKg : (prKg || (movement.noBar ? 25 : 60));
  const targetKg = base1RmKg * (pct / 100);
  const plateInfo = movement.noBar
    ? { barLabel: 'Dip Belt', loadedLabel: `+${formatWeight(targetKg, state.unit)} ${unitSuffix(state.unit)}`, plates: [] }
    : calculatePlates(targetKg, ath.barKg, state.unit);

  const elLoaded = document.getElementById('pl-loaded');
  const elBadge = document.getElementById('pl-pct-badge');
  const elReadout = document.getElementById('pl-slider-readout');
  const elLogBtn = document.getElementById('pl-log-btn');
  const elBar = document.getElementById('pl-bar-box');

  if (elLoaded) elLoaded.textContent = plateInfo.loadedLabel;
  if (elBadge) elBadge.textContent = `${pct}% of ${formatWeight(base1RmKg, state.unit)} ${unitSuffix(state.unit)}`;
  if (elReadout) elReadout.textContent = `${pct}%`;
  if (elLogBtn) {
    elLogBtn.textContent = `+ Log ${pct}% Today`;
    elLogBtn.dataset.pct = String(pct);
  }
  if (elBar) {
    elBar.innerHTML = movement.noBar
      ? `<div class="bar-caption mono" style="padding:12px 0;">Dip Belt / Added Load: <strong style="color:#34D399;font-size:15px;">+${formatWeight(targetKg, state.unit)} ${unitSuffix(state.unit)}</strong> <span class="muted">(Bodyweight ${formatWeight(ath.bodyweightKg, state.unit, 0)} + ${formatWeight(targetKg, state.unit)} = ${formatWeight(ath.bodyweightKg + targetKg, state.unit)} ${unitSuffix(state.unit)} total)</span></div>`
      : `${renderBarbellSVG(plateInfo.plates)}<div class="bar-caption mono">Bar ${plateInfo.barLabel} · Load per side: <strong style="color:#F8FAFC;">${formatPlateBreakdown(plateInfo.plates, state.unit)}</strong></div>`;
  }
}

// =========================================================================
// LOG / EDIT MODAL
// =========================================================================
const logDialog = document.getElementById('log-dialog');
logDialog.addEventListener('click', (e) => { if (e.target === logDialog) logDialog.close(); });

function updateModalPreview() {
  const athId = document.getElementById('m-athlete').value;
  const movId = document.getElementById('m-movement').value;
  const ath = getAthlete(athId);
  const prKg = getMovementPR(state.logs, athId, movId).weightKg;
  const wDisp = parseFloat(document.getElementById('m-weight').value) || 0;
  const wKg = fromDisplayNumber(wDisp, state.unit);
  const reps = Math.max(1, Number(document.getElementById('m-reps').value) || 1);
  const estKg = calcEpley1RM(wKg, reps);

  document.getElementById('m-cur-pr').textContent = prKg ? `${formatWeight(prKg, state.unit)} ${unitSuffix(state.unit)}` : 'None yet';
  document.getElementById('m-unit-lbl').textContent = unitSuffix(state.unit);
  document.getElementById('m-est-1rm').textContent = wKg > 0 ? `${formatWeight(estKg, state.unit)} ${unitSuffix(state.unit)}` : '—';

  const prBadge = document.getElementById('m-pr-badge');
  if (wKg > 0 && reps === 1 && wKg > prKg) {
    prBadge.style.display = 'inline-flex';
    prBadge.textContent = prKg ? `NEW 1RM PR (+${formatWeight(wKg - prKg, state.unit)} ${unitSuffix(state.unit)})` : 'FIRST 1RM PR!';
  } else {
    prBadge.style.display = 'none';
  }

  document.getElementById('mode-session-btn').className = state.modalMode === 'session' ? 'active active-carl' : '';
  document.getElementById('mode-pr-btn').className = state.modalMode === 'pr' ? 'active active-compare' : '';

  const mov = MOVEMENT_MAP[movId];
  if (mov && mov.noBar) {
    document.getElementById('m-bar-preview').innerHTML = `
      <div class="bar-caption mono" style="padding:6px 0;">Added Belt Weight: <strong style="color:#34D399;">+${formatWeight(wKg, state.unit)} ${unitSuffix(state.unit)}</strong> (Total w/ BW: ${formatWeight(ath.bodyweightKg + wKg, state.unit)} ${unitSuffix(state.unit)})</div>
    `;
  } else {
    const plateInfo = calculatePlates(wKg || ath.barKg, ath.barKg, state.unit);
    document.getElementById('m-bar-preview').innerHTML = `
      ${renderBarbellSVG(plateInfo.plates, 'bar-svg-sm')}
      <div class="bar-caption mono">Bar ${plateInfo.barLabel} · <strong style="color:#F8FAFC;">${formatPlateBreakdown(plateInfo.plates, state.unit)}</strong></div>
    `;
  }
}

function syncModalWeightFromPct() {
  const athId = document.getElementById('m-athlete').value;
  const movId = document.getElementById('m-movement').value;
  const prKg = getMovementPR(state.logs, athId, movId).weightKg;
  const pct = parseFloat(document.getElementById('m-pct').value) || 0;
  if (prKg > 0 && pct > 0) {
    document.getElementById('m-weight').value = toDisplayNumber(prKg * (pct / 100), state.unit);
  }
  updateModalPreview();
}

function syncModalPctFromWeight() {
  const athId = document.getElementById('m-athlete').value;
  const movId = document.getElementById('m-movement').value;
  const prKg = getMovementPR(state.logs, athId, movId).weightKg;
  const wDisp = parseFloat(document.getElementById('m-weight').value) || 0;
  const wKg = fromDisplayNumber(wDisp, state.unit);
  if (prKg > 0 && wKg > 0) {
    document.getElementById('m-pct').value = Math.round(((wKg / prKg) * 100) * 2) / 2;
  } else {
    document.getElementById('m-pct').value = 100;
  }
  updateModalPreview();
}

function populateModalSelects() {
  document.getElementById('m-athlete').innerHTML = state.athletes
    .map((a) => `<option value="${esc(a.id)}">${esc(a.name)}</option>`)
    .join('');

  document.getElementById('m-movement').innerHTML = CATEGORIES.map((c) => `
    <optgroup label="${c.label}">
      ${MOVEMENTS.filter((m) => m.category === c.id).map((m) =>
        `<option value="${m.id}">${esc(m.name)}</option>`
      ).join('')}
    </optgroup>
  `).join('');

  const pcts = [70, 75, 80, 85, 90, 95, 100, 102];
  document.getElementById('m-pct-chips').innerHTML = pcts.map((p) => `
    <button type="button" class="chip tabular" data-action="modal-pct" data-pct="${p}" style="${p >= 100 ? 'border-color:#FACC15;color:#FACC15;' : ''}">${p}%</button>
  `).join('');
}

function openLogModal({ movementId = null, mode = 'session', presetPct = null, editLogId = null } = {}) {
  populateModalSelects();
  state.editingLogId = editLogId;
  const delBtn = document.getElementById('m-delete-btn');

  if (editLogId) {
    const log = state.logs.find((l) => l.id === editLogId);
    if (!log) return;
    state.modalMode = log.isPr ? 'pr' : 'session';
    document.getElementById('modal-kicker').textContent = 'Edit Entry';
    document.getElementById('modal-title').textContent = `Edit ${log.movement}`;
    document.getElementById('m-submit-btn').textContent = 'Update Entry';
    delBtn.style.display = 'inline-flex';

    document.getElementById('m-athlete').value = log.athlete;
    document.getElementById('m-movement').value = log.movementId;
    document.getElementById('m-date').value = log.date;
    document.getElementById('m-weight').value = toDisplayNumber(log.weightKg, state.unit);
    document.getElementById('m-pct').value = log.pct;
    document.getElementById('m-sets').value = log.sets;
    document.getElementById('m-reps').value = log.reps;
    document.getElementById('m-note').value = log.note || '';
    updateModalPreview();
  } else {
    state.modalMode = mode;
    document.getElementById('modal-kicker').textContent = mode === 'pr' ? 'New Record' : 'Daily Training';
    document.getElementById('modal-title').textContent = mode === 'pr' ? 'Log New PR' : 'Log Daily % Session';
    document.getElementById('m-submit-btn').textContent = state.syncCfg.scriptUrl ? 'Save & Sync' : 'Save Log';
    delBtn.style.display = 'none';

    const defaultAth = state.activeAthleteId === 'compare' ? state.athletes[0].id : state.activeAthleteId;
    const movId = movementId || state.selectedMovementId;
    document.getElementById('m-athlete').value = defaultAth;
    document.getElementById('m-movement').value = movId;
    document.getElementById('m-date').value = todayISO();
    document.getElementById('m-note').value = '';

    const prKg = getMovementPR(state.logs, defaultAth, movId).weightKg;
    if (mode === 'pr') {
      document.getElementById('m-sets').value = 1;
      document.getElementById('m-reps').value = 1;
      const suggestedKg = prKg > 0 ? prKg + 2 : 60;
      document.getElementById('m-weight').value = toDisplayNumber(suggestedKg, state.unit);
      syncModalPctFromWeight();
    } else {
      const pct = presetPct ?? state.activePct ?? 85;
      document.getElementById('m-sets').value = pct >= 95 ? 1 : 4;
      document.getElementById('m-reps').value = pct >= 95 ? 1 : 2;
      document.getElementById('m-pct').value = pct;
      if (prKg > 0) {
        syncModalWeightFromPct();
      } else {
        document.getElementById('m-weight').value = toDisplayNumber(60, state.unit);
        updateModalPreview();
      }
    }
  }

  logDialog.showModal();
}

// =========================================================================
// SYNC & SETTINGS MODAL
// =========================================================================
const syncDialog = document.getElementById('sync-dialog');
syncDialog.addEventListener('click', (e) => { if (e.target === syncDialog) syncDialog.close(); });

function openSyncModal() {
  document.getElementById('s-url').value = state.syncCfg.scriptUrl || '';
  document.getElementById('s-pin').value = state.syncCfg.pin || '';
  document.getElementById('sync-last-time').textContent = state.syncCfg.lastSyncedAt
    ? `Synced ${new Date(state.syncCfg.lastSyncedAt).toLocaleTimeString()}`
    : (state.syncCfg.scriptUrl ? 'Configured' : 'Local Only');

  document.getElementById('athlete-settings-rows').innerHTML = state.athletes.map((a) => `
    <div class="form-grid-3" style="align-items:end;">
      <div class="field">
        <label>Name (${esc(a.id)})</label>
        <input type="text" data-ath-name="${esc(a.id)}" value="${esc(a.name)}" />
      </div>
      <div class="field">
        <label>Bodyweight (${unitSuffix(state.unit)})</label>
        <input type="number" step="0.5" min="30" max="250" data-ath-bw="${esc(a.id)}" value="${toDisplayNumber(a.bodyweightKg, state.unit)}" />
      </div>
      <div class="field">
        <label>Default Bar</label>
        <select data-ath-bar="${esc(a.id)}">
          <option value="20" ${a.barKg === 20 ? 'selected' : ''}>${state.unit === 'kg' ? '20 kg (Men)' : '45 lbs (Men)'}</option>
          <option value="15" ${a.barKg === 15 ? 'selected' : ''}>${state.unit === 'kg' ? '15 kg (Women)' : '35 lbs (Women)'}</option>
        </select>
      </div>
    </div>
  `).join('');

  syncDialog.showModal();
}

async function syncPullFromSheet({ silent = false } = {}) {
  if (!state.syncCfg.scriptUrl) return;
  state.syncState = 'syncing';
  renderHeader();
  try {
    const { logs, athletes } = await pullFromSheet(state.syncCfg);
    state.logs = logs;
    state.athletes = athletes;
    state.isDemo = false;
    state.syncState = 'synced';
    state.syncCfg.lastSyncedAt = new Date().toISOString();
    saveLocalLogs(state.logs, false);
    saveLocalAthletes(state.athletes);
    saveLocalSyncConfig(state.syncCfg);
    render();
    if (!silent) showToast(`Synced ${logs.length} log(s) from Google Sheet`);
  } catch (err) {
    state.syncState = 'error';
    renderHeader();
    showToast(`Sync failed: ${err.message}`);
  }
}

async function persistLogUpsert(logObj) {
  const existingIdx = state.logs.findIndex((l) => l.id === logObj.id);
  if (existingIdx >= 0) state.logs[existingIdx] = logObj;
  else state.logs.push(logObj);

  state.isDemo = false;
  saveLocalLogs(state.logs, false);
  render();

  if (state.syncCfg.scriptUrl) {
    state.syncState = 'syncing';
    renderHeader();
    try {
      await pushMutationToSheet(state.syncCfg, { action: 'upsertLog', log: logObj });
      state.syncState = 'synced';
      state.syncCfg.lastSyncedAt = new Date().toISOString();
      saveLocalSyncConfig(state.syncCfg);
      renderHeader();
      showToast('Saved & synced to Google Sheet');
    } catch (err) {
      state.syncState = 'error';
      renderHeader();
      showToast(`Saved locally — Sheet sync error: ${err.message}`);
    }
  } else {
    showToast('Saved locally');
  }
}

async function persistLogDelete(logId) {
  state.logs = state.logs.filter((l) => l.id !== logId);
  if (state.selectedLogId === logId) state.selectedLogId = null;
  saveLocalLogs(state.logs, state.isDemo);
  render();

  if (state.syncCfg.scriptUrl) {
    state.syncState = 'syncing';
    renderHeader();
    try {
      await pushMutationToSheet(state.syncCfg, { action: 'deleteLog', id: logId });
      state.syncState = 'synced';
      state.syncCfg.lastSyncedAt = new Date().toISOString();
      saveLocalSyncConfig(state.syncCfg);
      renderHeader();
      showToast('Deleted from Google Sheet');
    } catch (err) {
      state.syncState = 'error';
      renderHeader();
      showToast(`Deleted locally — Sheet error: ${err.message}`);
    }
  } else {
    showToast('Deleted entry');
  }
}

function downloadFile(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// =========================================================================
// GLOBAL EVENT DELEGATION
// =========================================================================
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  switch (action) {
    case 'set-athlete':
      state.activeAthleteId = btn.dataset.athlete;
      state.sim1RmKg = null;
      state.selectedLogId = null;
      state.selectedHeatDate = null;
      saveLocalPrefs({ unit: state.unit, athleteId: state.activeAthleteId });
      render();
      break;

    case 'set-unit':
      state.unit = btn.dataset.unit;
      saveLocalPrefs({ unit: state.unit, athleteId: state.activeAthleteId });
      render();
      break;

    case 'set-tab':
      state.activeTab = btn.dataset.tab;
      render();
      break;

    case 'filter-cat':
      state.filterCategory = btn.dataset.cat;
      render();
      break;

    case 'select-movement': {
      state.selectedMovementId = btn.dataset.movement;
      state.sim1RmKg = null;
      state.selectedLogId = null;
      const athId = state.activeAthleteId === 'compare' ? state.athletes[0].id : state.activeAthleteId;
      const prKg = getMovementPR(state.logs, athId, state.selectedMovementId).weightKg;
      if (prKg > 0) state.estInputKg = Math.round(prKg * 0.85 * 2) / 2;
      render();
      break;
    }

    case 'set-bar': {
      const ath = getAthlete();
      ath.barKg = Number(btn.dataset.bar) === 15 ? 15 : 20;
      saveLocalAthletes(state.athletes);
      render();
      break;
    }

    case 'set-pct':
      state.activePct = Number(btn.dataset.pct);
      render();
      break;

    case 'nudge-sim': {
      const ath = getAthlete();
      const mov = MOVEMENT_MAP[state.selectedMovementId] || MOVEMENTS[0];
      const prKg = getMovementPR(state.logs, ath.id, state.selectedMovementId).weightKg;
      const baseKg = state.sim1RmKg !== null ? state.sim1RmKg : (prKg || (mov.noBar ? 25 : 60));
      const stepKg = fromDisplayNumber(Math.abs(Number(btn.dataset.delta)), state.unit);
      const sign = Number(btn.dataset.delta) < 0 ? -1 : 1;
      const floorKg = mov.noBar ? 2.5 : 15;
      state.sim1RmKg = Math.max(floorKg, Math.round((baseKg + sign * stepKg) * 2) / 2);
      render();
      break;
    }

    case 'reset-sim':
      state.sim1RmKg = null;
      render();
      break;

    case 'apply-est-sim':
      state.sim1RmKg = Number(btn.dataset.kg) || null;
      render();
      showToast('Applied Estimated 1RM to % table');
      break;

    case 'toggle-chart-sessions':
      state.showSessionsOnChart = !state.showSessionsOnChart;
      render();
      break;

    case 'select-log':
      state.selectedLogId = btn.dataset.logId;
      render();
      break;

    case 'load-bar': {
      const kg = Number(btn.dataset.kg);
      const ath = getAthlete();
      const prKg = getMovementPR(state.logs, ath.id, state.selectedMovementId).weightKg || kg;
      state.sim1RmKg = null;
      state.activePct = Math.max(50, Math.min(105, Math.round((kg / prKg) * 100)));
      state.activeTab = 'overview';
      render();
      showToast('Loaded weight onto Barbell Plate Loader');
      break;
    }

    case 'set-timeline-filter':
      state.timelineFilter = btn.dataset.filter;
      render();
      break;

    case 'select-heat':
      state.selectedHeatDate = btn.dataset.date;
      render();
      break;

    case 'toggle-multi-series': {
      const id = btn.dataset.movement;
      const idx = state.multiSeries.indexOf(id);
      if (idx >= 0) {
        if (state.multiSeries.length > 1) state.multiSeries.splice(idx, 1);
      } else {
        state.multiSeries.push(id);
      }
      render();
      break;
    }

    case 'open-log':
      openLogModal({
        movementId: btn.dataset.movement || state.selectedMovementId,
        mode: btn.dataset.mode || 'session',
        presetPct: btn.dataset.pct ? Number(btn.dataset.pct) : null
      });
      break;

    case 'edit-log':
      openLogModal({ editLogId: btn.dataset.logId });
      break;

    case 'delete-log':
      if (confirm('Delete this log entry?')) {
        await persistLogDelete(btn.dataset.logId);
      }
      break;

    case 'delete-editing-log':
      if (state.editingLogId && confirm('Delete this log entry?')) {
        const id = state.editingLogId;
        logDialog.close();
        await persistLogDelete(id);
      }
      break;

    case 'close-log':
      logDialog.close();
      break;

    case 'modal-mode': {
      state.modalMode = btn.dataset.mode;
      const athId = document.getElementById('m-athlete').value;
      const movId = document.getElementById('m-movement').value;
      const prKg = getMovementPR(state.logs, athId, movId).weightKg;
      if (state.modalMode === 'pr') {
        document.getElementById('m-sets').value = 1;
        document.getElementById('m-reps').value = 1;
        document.getElementById('m-weight').value = toDisplayNumber(prKg > 0 ? prKg + 2 : 60, state.unit);
        syncModalPctFromWeight();
      } else {
        document.getElementById('m-sets').value = 4;
        document.getElementById('m-reps').value = 2;
        document.getElementById('m-pct').value = state.activePct || 85;
        if (prKg > 0) syncModalWeightFromPct();
        else updateModalPreview();
      }
      break;
    }

    case 'modal-pct':
      document.getElementById('m-pct').value = btn.dataset.pct;
      syncModalWeightFromPct();
      break;

    case 'nudge-weight': {
      const inp = document.getElementById('m-weight');
      const cur = parseFloat(inp.value) || 0;
      inp.value = Math.max(1, Math.round((cur + Number(btn.dataset.delta)) * 2) / 2);
      syncModalPctFromWeight();
      break;
    }

    case 'open-sync':
      openSyncModal();
      break;

    case 'close-sync':
      syncDialog.close();
      break;

    case 'save-sync': {
      const scriptUrl = document.getElementById('s-url').value.trim();
      const pin = document.getElementById('s-pin').value.trim();
      state.syncCfg = { scriptUrl, pin, lastSyncedAt: state.syncCfg.lastSyncedAt };
      saveLocalSyncConfig(state.syncCfg);
      syncDialog.close();
      if (scriptUrl) {
        await syncPullFromSheet();
      } else {
        state.syncState = 'local';
        renderHeader();
        showToast('Switched to Local Only mode');
      }
      break;
    }

    case 'pull-sync':
      if (!state.syncCfg.scriptUrl) {
        showToast('Paste your Apps Script URL first');
      } else {
        syncDialog.close();
        await syncPullFromSheet();
      }
      break;

    case 'copy-invite': {
      const urlVal = document.getElementById('s-url').value.trim() || state.syncCfg.scriptUrl;
      const pinVal = document.getElementById('s-pin').value.trim() || state.syncCfg.pin;
      if (!urlVal) {
        showToast('Enter the Apps Script Web App URL first');
        break;
      }
      const link = buildInviteLink({ scriptUrl: urlVal, pin: pinVal }, 'carl');
      try {
        await navigator.clipboard.writeText(link);
        showToast('Copied 1-tap sync link for Carl!');
      } catch {
        prompt('Copy and send this invite link to Carl:', link);
      }
      break;
    }

    case 'save-athletes': {
      for (const a of state.athletes) {
        const nameEl = syncDialog.querySelector(`[data-ath-name="${a.id}"]`);
        const bwEl = syncDialog.querySelector(`[data-ath-bw="${a.id}"]`);
        const barEl = syncDialog.querySelector(`[data-ath-bar="${a.id}"]`);
        if (nameEl && nameEl.value.trim()) a.name = nameEl.value.trim();
        if (bwEl && parseFloat(bwEl.value) > 0) a.bodyweightKg = fromDisplayNumber(parseFloat(bwEl.value), state.unit);
        if (barEl) a.barKg = Number(barEl.value) === 15 ? 15 : 20;
      }
      saveLocalAthletes(state.athletes);
      if (state.syncCfg.scriptUrl) {
        try {
          for (const a of state.athletes) {
            await pushMutationToSheet(state.syncCfg, {
              action: 'upsertAthlete',
              athlete: {
                athlete_id: a.id,
                display_name: a.name,
                bodyweight_kg: a.bodyweightKg,
                preferred_unit: state.unit,
                bar_kg: a.barKg
              }
            });
          }
          showToast('Profiles saved & synced');
        } catch (err) {
          showToast(`Saved locally — Sync error: ${err.message}`);
        }
      } else {
        showToast('Athlete profiles saved');
      }
      syncDialog.close();
      render();
      break;
    }

    case 'export-csv':
      downloadFile(`weightlifting-prs-${todayISO()}.csv`, exportLogsAsCSV(state.logs), 'text/csv;charset=utf-8');
      showToast('Exported CSV');
      break;

    case 'export-json':
      downloadFile(`weightlifting-prs-${todayISO()}.json`, JSON.stringify({ athletes: state.athletes, logs: state.logs }, null, 2), 'application/json');
      showToast('Exported JSON backup');
      break;

    case 'load-demo':
      state.logs = buildSampleLogs();
      state.isDemo = true;
      saveLocalLogs(state.logs, true);
      syncDialog.close();
      render();
      showToast('Loaded sample demo data');
      break;

    case 'clear-local':
      state.logs = [];
      state.isDemo = false;
      state.selectedLogId = null;
      saveLocalLogs([], false);
      if (syncDialog.open) syncDialog.close();
      render();
      showToast('Cleared local logs — ready for your real PRs');
      break;
  }
});

// Input / Change Listeners for Search, Slider, Selects & Modal
document.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'pl-slider') {
    patchPlateLoaderSlider(Number(t.value));
  } else if (t.id === 'movement-search') {
    const caret = t.selectionStart;
    state.searchQuery = t.value;
    render();
    const inp = document.getElementById('movement-search');
    if (inp) {
      inp.focus();
      if (typeof caret === 'number') inp.setSelectionRange(caret, caret);
    }
  } else if (t.id === 'm-pct') {
    syncModalWeightFromPct();
  } else if (t.id === 'm-weight') {
    syncModalPctFromWeight();
  } else if (t.id === 'm-reps') {
    updateModalPreview();
  }
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'pl-slider') {
    state.activePct = Number(t.value);
    render();
  } else if (t.id === 'est-weight-input') {
    const num = parseFloat(t.value);
    if (num > 0) {
      state.estInputKg = fromDisplayNumber(num, state.unit);
      render();
    }
  } else if (t.id === 'est-reps-input') {
    state.estInputReps = Number(t.value) || 1;
    render();
  } else if (t.id === 'timeline-movement-select' || t.id === 'compare-movement-select') {
    state.selectedMovementId = t.value;
    state.selectedLogId = null;
    render();
  } else if (t.id === 'm-athlete' || t.id === 'm-movement') {
    if (state.modalMode === 'pr' && !state.editingLogId) {
      const prKg = getMovementPR(state.logs, document.getElementById('m-athlete').value, document.getElementById('m-movement').value).weightKg;
      document.getElementById('m-weight').value = toDisplayNumber(prKg > 0 ? prKg + 2 : 60, state.unit);
      syncModalPctFromWeight();
    } else {
      syncModalWeightFromPct();
    }
  }
});

document.getElementById('log-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const athlete = document.getElementById('m-athlete').value;
  const movementId = document.getElementById('m-movement').value;
  const date = document.getElementById('m-date').value || todayISO();
  const wDisp = parseFloat(document.getElementById('m-weight').value);
  const pct = parseFloat(document.getElementById('m-pct').value) || 100;
  const sets = Math.max(1, Number(document.getElementById('m-sets').value) || 1);
  const reps = Math.max(1, Number(document.getElementById('m-reps').value) || 1);
  const note = document.getElementById('m-note').value.trim();

  if (!Number.isFinite(wDisp) || wDisp <= 0) return;

  const weightKg = fromDisplayNumber(wDisp, state.unit);
  const curPrKg = getMovementPR(state.logs.filter((l) => l.id !== state.editingLogId), athlete, movementId).weightKg;
  const isPr = state.modalMode === 'pr' || (reps === 1 && weightKg > curPrKg);
  const mov = MOVEMENT_MAP[movementId];

  const logObj = {
    id: state.editingLogId || `wl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    athlete,
    date,
    category: mov.category,
    movementId: mov.id,
    movement: mov.name,
    weightKg,
    pct: isPr ? 100 : Math.round(pct * 10) / 10,
    reps,
    sets,
    isPr,
    note,
    updatedAt: new Date().toISOString()
  };

  logDialog.close();
  state.selectedMovementId = mov.id;
  state.selectedLogId = logObj.id;
  state.selectedHeatDate = date;
  if (state.activeAthleteId !== 'compare') state.activeAthleteId = athlete;
  state.sim1RmKg = null;

  await persistLogUpsert(logObj);
});

// Register PWA Service Worker
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

// Initial Render + Auto Sync if configured
render();
if (inviteResult?.syncedFromInvite) {
  showToast('Connected via invite link — syncing Google Sheet...');
}
if (state.syncCfg.scriptUrl) {
  syncPullFromSheet({ silent: !inviteResult?.syncedFromInvite });
}
