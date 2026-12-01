import {
  esc,
  parseDateMs,
  formatDateEn,
  formatWeight,
  unitSuffix,
  calcEpley1RM,
  getIntensityMeta,
  getAthleteLogs,
  getMovementPR
} from './math.js';
import { MOVEMENT_MAP } from './movements.js';

export function renderBarbellSVG(plates, heightClass = 'bar-svg-md') {
  const cx = 160;
  const collarDist = 52;
  let leftX = cx - collarDist;
  let rightX = cx + collarDist;
  let plateEls = '';
  for (const p of plates) {
    const y = 33 - p.h / 2;
    leftX -= p.t + 2;
    plateEls += `<rect x="${leftX}" y="${y}" width="${p.t}" height="${p.h}" rx="2" fill="${p.color}" stroke="#090D16" stroke-width="0.9"/>`;
    plateEls += `<rect x="${rightX}" y="${y}" width="${p.t}" height="${p.h}" rx="2" fill="${p.color}" stroke="#090D16" stroke-width="0.9"/>`;
    rightX += p.t + 2;
  }
  return `
    <svg viewBox="0 0 320 66" class="bar-svg ${heightClass}" role="img" aria-label="Barbell bumper plate diagram">
      <rect x="14" y="30" width="292" height="6" rx="3" fill="#64748B"/>
      <rect x="${cx - 48}" y="31" width="96" height="4" fill="#CBD5E1"/>
      <rect x="${cx - collarDist - 1}" y="23" width="5" height="20" rx="1.5" fill="#94A3B8"/>
      <rect x="${cx + collarDist - 4}" y="23" width="5" height="20" rx="1.5" fill="#94A3B8"/>
      ${plateEls}
    </svg>
  `;
}

/**
 * Chronological Date-Axis Progression Chart (PR Curve + Daily % Working Session Dots).
 */
export function renderDateChart({
  logs,
  movement,
  unit,
  showSessions,
  selectedLogId,
  athleteName
}) {
  const prLogs = logs.filter((l) => l.isPr);
  const sessionLogs = logs.filter((l) => !l.isPr);

  if (!logs.length) {
    return `
      <div class="card chart-empty">
        <div class="chart-empty-title">No logs yet for ${esc(movement.name)} (${esc(athleteName)})</div>
        <p class="muted">Log your first PR or daily % session to plot your chronological progression chart.</p>
        <button type="button" class="btn btn-primary" data-action="open-log" data-movement="${movement.id}" data-mode="pr">+ Log First PR</button>
      </div>
    `;
  }

  const W = 640;
  const H = 232;
  const padL = 46;
  const padR = 20;
  const padT = 22;
  const padB = 30;

  const visibleLogs = showSessions ? logs : (prLogs.length ? prLogs : logs);
  const weights = visibleLogs.map((l) => l.weightKg);
  const minW = Math.max(0, Math.floor((Math.min(...weights) - 6) / 5) * 5);
  const maxW = Math.ceil((Math.max(...weights) + 6) / 5) * 5;

  const times = visibleLogs.map((l) => parseDateMs(l.date));
  let minT = Math.min(...times);
  let maxT = Math.max(...times);
  if (maxT - minT < 86400000 * 7) {
    minT -= 86400000 * 7;
    maxT += 86400000 * 7;
  }

  const xOf = (iso) => padL + ((parseDateMs(iso) - minT) / (maxT - minT)) * (W - padL - padR);
  const yOf = (kg) => padT + (1 - (kg - minW) / (maxW - minW || 1)) * (H - padT - padB);

  let gridSvg = '';
  for (let i = 0; i <= 4; i++) {
    const wKg = minW + (i / 4) * (maxW - minW);
    const y = yOf(wKg);
    gridSvg += `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#1F2937" stroke-width="1"/>
      <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="#8B949E">${formatWeight(wKg, unit, 0)}</text>
    `;
  }

  let xTicksSvg = '';
  for (let i = 0; i < 5; i++) {
    const t = minT + (i / 4) * (maxT - minT);
    const iso = new Date(t).toISOString().slice(0, 10);
    const x = padL + (i / 4) * (W - padL - padR);
    xTicksSvg += `
      <line x1="${x.toFixed(1)}" y1="${H - padB}" x2="${x.toFixed(1)}" y2="${H - padB + 4}" stroke="#334155"/>
      <text x="${x.toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="10" fill="#8B949E">${formatDateEn(iso, false)}</text>
    `;
  }

  let prAreaSvg = '';
  let prLineSvg = '';
  if (prLogs.length >= 2) {
    const pts = prLogs.map((l) => `${xOf(l.date).toFixed(1)},${yOf(l.weightKg).toFixed(1)}`);
    const dLine = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p}`).join(' ');
    const firstX = xOf(prLogs[0].date).toFixed(1);
    const lastX = xOf(prLogs[prLogs.length - 1].date).toFixed(1);
    const baseY = (H - padB).toFixed(1);
    prAreaSvg = `<path d="${dLine} L${lastX},${baseY} L${firstX},${baseY} Z" fill="url(#grad-${movement.id})" opacity="0.28"/>`;
    prLineSvg = `<path d="${dLine}" fill="none" stroke="${movement.color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`;
  }

  const activeLog = logs.find((l) => l.id === selectedLogId)
    || prLogs[prLogs.length - 1]
    || logs[logs.length - 1];

  let sessionDotsSvg = '';
  if (showSessions) {
    sessionDotsSvg = sessionLogs.map((l) => {
      const x = xOf(l.date);
      const y = yOf(l.weightKg);
      const isSel = activeLog && activeLog.id === l.id;
      const meta = getIntensityMeta(l.pct, false);
      return `
        <g class="chart-node" data-action="select-log" data-log-id="${esc(l.id)}">
          ${isSel ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10.5" fill="${meta.fg}" opacity="0.22"/>` : ''}
          <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isSel ? 5.8 : 4.5}" fill="#0B0E14" stroke="${meta.fg}" stroke-width="2.2"/>
          <text x="${x.toFixed(1)}" y="${(y + 15).toFixed(1)}" text-anchor="middle" font-size="9.5" fill="#94A3B8">${Math.round(l.pct)}%</text>
        </g>
      `;
    }).join('');
  }

  const prDotsSvg = prLogs.map((l) => {
    const x = xOf(l.date);
    const y = yOf(l.weightKg);
    const isSel = activeLog && activeLog.id === l.id;
    return `
      <g class="chart-node" data-action="select-log" data-log-id="${esc(l.id)}">
        ${isSel ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11.5" fill="#FACC15" opacity="0.24"/>` : ''}
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${isSel ? 6.2 : 5}" fill="${isSel ? '#FACC15' : movement.color}" stroke="#0B0E14" stroke-width="2"/>
        <text x="${x.toFixed(1)}" y="${(y - 9).toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="#F8FAFC">${formatWeight(l.weightKg, unit)}</text>
      </g>
    `;
  }).join('');

  let inspectorHtml = '';
  if (activeLog) {
    const badge = getIntensityMeta(activeLog.pct, activeLog.isPr);
    const est1rm = calcEpley1RM(activeLog.weightKg, activeLog.reps);
    inspectorHtml = `
      <div class="inspector-bar">
        <div class="inspector-info">
          <div class="inspector-top">
            <span class="pill" style="background:${badge.bg};color:${badge.fg};">
              ${activeLog.isPr ? 'PR · 100%' : `${Math.round(activeLog.pct)}% · ${badge.label}`}
            </span>
            <strong class="tabular">${formatDateEn(activeLog.date)}</strong>
            <strong class="tabular" style="color:${movement.color};">${formatWeight(activeLog.weightKg, unit)} ${unitSuffix(unit)}</strong>
            <span class="muted tabular">${activeLog.sets}×${activeLog.reps}</span>
            ${activeLog.reps > 1 ? `<span class="est-tag tabular">Est. 1RM ${formatWeight(est1rm, unit)} ${unitSuffix(unit)}</span>` : ''}
          </div>
          <div class="muted small">${activeLog.note ? `"${esc(activeLog.note)}"` : 'No session notes'}</div>
        </div>
        <div class="inspector-actions">
          <button type="button" class="btn btn-subtle btn-sm" data-action="load-bar" data-kg="${activeLog.weightKg}">Load Plates</button>
          <button type="button" class="btn btn-subtle btn-sm" data-action="edit-log" data-log-id="${esc(activeLog.id)}">Edit</button>
        </div>
      </div>
    `;
  }

  return `
    <div class="card">
      <div class="card-head">
        <div>
          <h3 class="card-title">PR &amp; Daily % Timeline · ${esc(movement.name)}</h3>
          <p class="muted small">Click any point on the date axis to inspect weight, %, and session notes</p>
        </div>
        <button type="button" class="chip ${showSessions ? 'chip-info-active' : ''}" data-action="toggle-chart-sessions">
          ● Daily % Sessions
        </button>
      </div>

      <svg viewBox="0 0 ${W} ${H}" class="chart-svg">
        <defs>
          <linearGradient id="grad-${movement.id}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${movement.color}" stop-opacity="0.7"/>
            <stop offset="100%" stop-color="${movement.color}" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${gridSvg}
        ${xTicksSvg}
        ${prAreaSvg}
        ${prLineSvg}
        ${sessionDotsSvg}
        ${prDotsSvg}
      </svg>

      <div class="chart-legend">
        <span><i class="dot" style="background:${movement.color};"></i>PR Curve (1RM)</span>
        <span><i class="dot-ring" style="border-color:#58A6FF;"></i>Working 75–89%</span>
        <span><i class="dot-ring" style="border-color:#FB7185;"></i>Heavy 90%+</span>
        <span><i class="dot-ring" style="border-color:#3FB950;"></i>Technique &lt;75%</span>
      </div>

      ${inspectorHtml}
    </div>
  `;
}

/**
 * Head-to-Head Overlaid Progression Chart (Suvinon vs Carl on a single movement).
 */
export function renderCompareChart({ allLogs, athletes, movement, unit }) {
  const series = athletes.map((ath) => ({
    athlete: ath,
    logs: getAthleteLogs(allLogs, ath.id, movement.id).filter((l) => l.isPr)
  }));
  const allPts = series.flatMap((s) => s.logs);

  if (!allPts.length) {
    return `
      <div class="card chart-empty">
        <div class="chart-empty-title">No PR data yet for ${esc(movement.name)}</div>
        <p class="muted">Log PRs for ${esc(athletes[0].name)} or ${esc(athletes[1].name)} to compare progress over time.</p>
      </div>
    `;
  }

  const W = 640, H = 220, padL = 46, padR = 20, padT = 18, padB = 28;
  const weights = allPts.map((l) => l.weightKg);
  const minW = Math.max(0, Math.floor((Math.min(...weights) - 6) / 5) * 5);
  const maxW = Math.ceil((Math.max(...weights) + 6) / 5) * 5;
  const times = allPts.map((l) => parseDateMs(l.date));
  let minT = Math.min(...times);
  let maxT = Math.max(...times);
  if (maxT - minT < 86400000 * 7) {
    minT -= 86400000 * 7;
    maxT += 86400000 * 7;
  }

  const xOf = (iso) => padL + ((parseDateMs(iso) - minT) / (maxT - minT)) * (W - padL - padR);
  const yOf = (kg) => padT + (1 - (kg - minW) / (maxW - minW || 1)) * (H - padT - padB);

  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const wKg = minW + (i / 4) * (maxW - minW);
    const y = yOf(wKg);
    grid += `
      <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#1F2937"/>
      <text x="${padL - 8}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="#8B949E">${formatWeight(wKg, unit, 0)}</text>
    `;
  }

  let ticks = '';
  for (let i = 0; i < 5; i++) {
    const t = minT + (i / 4) * (maxT - minT);
    const iso = new Date(t).toISOString().slice(0, 10);
    const x = padL + (i / 4) * (W - padL - padR);
    ticks += `<text x="${x.toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="10" fill="#8B949E">${formatDateEn(iso, false)}</text>`;
  }

  const paths = series.map(({ athlete, logs }) => {
    if (!logs.length) return '';
    const d = logs.map((l, i) => `${i === 0 ? 'M' : 'L'}${xOf(l.date).toFixed(1)},${yOf(l.weightKg).toFixed(1)}`).join(' ');
    const dots = logs.map((l) => `
      <circle cx="${xOf(l.date).toFixed(1)}" cy="${yOf(l.weightKg).toFixed(1)}" r="4.5" fill="${athlete.accent}" stroke="#0B0E14" stroke-width="1.8"/>
      <text x="${xOf(l.date).toFixed(1)}" y="${(yOf(l.weightKg) - 8).toFixed(1)}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${athlete.accent}">${formatWeight(l.weightKg, unit)}</text>
    `).join('');
    return `<path d="${d}" fill="none" stroke="${athlete.accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>${dots}`;
  }).join('');

  return `
    <div class="card">
      <div class="card-head">
        <div>
          <h3 class="card-title">Head-to-Head PR Curve · ${esc(movement.name)}</h3>
          <p class="muted small">Comparing chronological 1RM PRs between ${esc(athletes[0].name)} and ${esc(athletes[1].name)}</p>
        </div>
        <div class="chart-legend">
          ${athletes.map((a) => `<span><i class="dot" style="background:${a.accent};"></i>${esc(a.name)}</span>`).join('')}
        </div>
      </div>
      <svg viewBox="0 0 ${W} ${H}" class="chart-svg">${grid}${ticks}${paths}</svg>
    </div>
  `;
}

/**
 * GitHub-Style 20-Week PR & Training Activity Heatmap driven by actual dated logs.
 */
export function renderHeatmap({ logs, selectedDate, unit }) {
  const dayMap = {};
  for (const l of logs) {
    if (!dayMap[l.date]) dayMap[l.date] = [];
    dayMap[l.date].push(l);
  }

  const today = new Date();
  const endMs = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const totalDays = 140; // 20 weeks
  const cells = [];

  for (let offset = totalDays - 1; offset >= 0; offset--) {
    const iso = new Date(endMs - offset * 86400000).toISOString().slice(0, 10);
    const dayLogs = dayMap[iso] || [];
    const hasPr = dayLogs.some((x) => x.isPr);
    const hasHeavy = dayLogs.some((x) => x.pct >= 85);
    const level = hasPr ? 4 : (dayLogs.length >= 2 ? 3 : (hasHeavy ? 2 : (dayLogs.length ? 1 : 0)));
    cells.push({ iso, level, logs: dayLogs });
  }

  const colors = ['#0E121B', '#0E4429', '#006D32', '#26A641', '#FACC15'];
  const activeIso = selectedDate || (logs.length ? logs[logs.length - 1].date : cells[cells.length - 1].iso);
  const activeLogs = dayMap[activeIso] || [];
  const prTotal = logs.filter((l) => l.isPr).length;

  return `
    <div class="card">
      <div class="card-head">
        <div>
          <h3 class="card-title">PR &amp; Training Activity Heatmap (Last 20 Weeks)</h3>
          <p class="muted small">Gold = New PR Day · Green = Training Session · Click any square to inspect</p>
        </div>
        <span class="pill" style="background:rgba(250,204,21,0.16);color:#FACC15;">${prTotal} PRs Logged</span>
      </div>

      <div class="heatmap-grid" role="grid" aria-label="Training activity heatmap">
        ${cells.map((c) => `
          <button type="button" class="heat-cell ${activeIso === c.iso ? 'heat-active' : ''}"
            style="background:${colors[c.level]};"
            data-action="select-heat" data-date="${c.iso}"
            title="${formatDateEn(c.iso)} — ${c.logs.length} log(s)"></button>
        `).join('')}
      </div>

      <div class="heat-footer">
        <div class="heat-selected">
          <strong>${formatDateEn(activeIso)}:</strong>
          ${activeLogs.length
            ? activeLogs.map((l) => {
                const m = MOVEMENT_MAP[l.movementId];
                const badge = getIntensityMeta(l.pct, l.isPr);
                return `<span class="pill" style="background:${badge.bg};color:${badge.fg};">${esc(m ? m.short : l.movement)} ${formatWeight(l.weightKg, unit)} ${unitSuffix(unit)} (${l.isPr ? 'PR' : `${Math.round(l.pct)}%`})</span>`;
              }).join(' ')
            : '<span class="muted">Rest Day / No logs</span>'
          }
        </div>
        <div class="heat-legend muted small">
          <span>Rest</span>
          ${colors.map((c) => `<i style="background:${c};"></i>`).join('')}
          <span>PR</span>
        </div>
      </div>
    </div>
  `;
}

/**
 * Multi-lift PR Progression Chart on a shared Date Axis.
 */
export function renderMultiLiftChart({ allLogs, athleteId, selectedIds, unit }) {
  const candidates = ['squat_snatch', 'squat_clean', 'split_jerk', 'back_squat', 'front_squat', 'overhead_squat', 'deadlift'];
  const activeIds = selectedIds.filter((id) => MOVEMENT_MAP[id]);
  const allPts = activeIds.flatMap((id) => getAthleteLogs(allLogs, athleteId, id).filter((l) => l.isPr));

  const chipsHtml = candidates.map((id) => {
    const m = MOVEMENT_MAP[id];
    const on = activeIds.includes(id);
    return `
      <button type="button" class="chip" data-action="toggle-multi-series" data-movement="${id}"
        style="${on ? `border-color:${m.color};color:#F8FAFC;background:#1C2433;` : ''}">
        <i class="dot" style="background:${m.color};"></i>${m.short}
      </button>
    `;
  }).join('');

  if (!allPts.length) {
    return `
      <div class="card">
        <div class="card-head">
          <h3 class="card-title">Multi-Lift PR Comparison</h3>
          <div class="chip-row">${chipsHtml}</div>
        </div>
        <p class="muted small">Log PRs across your key lifts to compare progression curves here.</p>
      </div>
    `;
  }

  const W = 560, H = 205, padL = 44, padR = 16, padT = 16, padB = 26;
  const weights = allPts.map((l) => l.weightKg);
  const minW = Math.max(0, Math.floor((Math.min(...weights) - 8) / 10) * 10);
  const maxW = Math.ceil((Math.max(...weights) + 8) / 10) * 10;
  const times = allPts.map((l) => parseDateMs(l.date));
  let minT = Math.min(...times);
  let maxT = Math.max(...times);
  if (maxT - minT < 86400000 * 7) { minT -= 86400000 * 7; maxT += 86400000 * 7; }

  const xOf = (iso) => padL + ((parseDateMs(iso) - minT) / (maxT - minT)) * (W - padL - padR);
  const yOf = (kg) => padT + (1 - (kg - minW) / (maxW - minW || 1)) * (H - padT - padB);

  const grid = [minW, Math.round((minW + maxW) / 2), maxW].map((v) => `
    <line x1="${padL}" y1="${yOf(v).toFixed(1)}" x2="${W - padR}" y2="${yOf(v).toFixed(1)}" stroke="#1F2937"/>
    <text x="${padL - 6}" y="${(yOf(v) + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="#8B949E">${formatWeight(v, unit, 0)}</text>
  `).join('');

  let ticks = '';
  for (let i = 0; i < 5; i++) {
    const t = minT + (i / 4) * (maxT - minT);
    const iso = new Date(t).toISOString().slice(0, 10);
    const x = padL + (i / 4) * (W - padL - padR);
    ticks += `<text x="${x.toFixed(1)}" y="${H - 7}" text-anchor="middle" font-size="10" fill="#8B949E">${formatDateEn(iso, false)}</text>`;
  }

  const paths = activeIds.map((id) => {
    const m = MOVEMENT_MAP[id];
    const pts = getAthleteLogs(allLogs, athleteId, id).filter((l) => l.isPr);
    if (!pts.length) return '';
    const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(p.date).toFixed(1)},${yOf(p.weightKg).toFixed(1)}`).join(' ');
    const dots = pts.map((p) => `<circle cx="${xOf(p.date).toFixed(1)}" cy="${yOf(p.weightKg).toFixed(1)}" r="3.6" fill="${m.color}" stroke="#0B0E14" stroke-width="1.5"/>`).join('');
    return `<path d="${d}" fill="none" stroke="${m.color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>${dots}`;
  }).join('');

  return `
    <div class="card">
      <div class="card-head">
        <div>
          <h3 class="card-title">Multi-Lift PR Progression</h3>
          <p class="muted small">Toggle key lifts to compare growth across time</p>
        </div>
        <div class="chip-row">${chipsHtml}</div>
      </div>
      <svg viewBox="0 0 ${W} ${H}" class="chart-svg">${grid}${ticks}${paths}</svg>
    </div>
  `;
}
