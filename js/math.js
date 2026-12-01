export const LB_PER_KG = 2.2046226218;
const MONTHS_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function todayISO() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateMs(iso) {
  if (!iso || typeof iso !== 'string') return Date.now();
  const parts = iso.split('-').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return Date.now();
  return Date.UTC(parts[0], parts[1] - 1, parts[2]);
}

export function formatDateEn(iso, includeYear = true) {
  if (!iso || iso === '-') return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  return includeYear ? `${MONTHS_EN[m - 1]} ${d}, ${y}` : `${MONTHS_EN[m - 1]} ${d}`;
}

export function formatWeight(kg, unit = 'kg', fixed = null) {
  if (!Number.isFinite(kg) || kg <= 0) return '—';
  const raw = unit === 'kg' ? kg : kg * LB_PER_KG;
  const rounded = Math.round(raw * 2) / 2;
  if (fixed !== null) return rounded.toFixed(fixed);
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function toDisplayNumber(kg, unit = 'kg') {
  if (!Number.isFinite(kg)) return 0;
  const raw = unit === 'kg' ? kg : kg * LB_PER_KG;
  return Math.round(raw * 2) / 2;
}

export function fromDisplayNumber(val, unit = 'kg') {
  const num = Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const kg = unit === 'kg' ? num : num / LB_PER_KG;
  return Math.round(kg * 10) / 10;
}

export function unitSuffix(unit) {
  return unit === 'lbs' ? 'lbs' : 'kg';
}

export function calcEpley1RM(weightKg, reps) {
  if (!weightKg || weightKg <= 0) return 0;
  if (!reps || reps <= 1) return Math.round(weightKg * 2) / 2;
  return Math.round((weightKg * (1 + reps / 30)) * 2) / 2;
}

/**
 * Sinclair 2021-2024 Men's coefficient formula.
 */
export function calcSinclair(totalKg, bwKg) {
  if (!totalKg || totalKg <= 0 || !bwKg || bwKg <= 0) return '—';
  const A = 0.722762521;
  const b = 193.609;
  if (bwKg >= b) return totalKg.toFixed(1);
  const x = Math.log10(bwKg / b);
  return (totalKg * Math.pow(10, A * x * x)).toFixed(1);
}

export function getIntensityMeta(pct, isPr) {
  if (isPr || pct >= 100) return { bg: 'rgba(250,204,21,0.16)', fg: '#FACC15', label: 'PR' };
  if (pct >= 90) return { bg: 'rgba(225,29,72,0.18)', fg: '#FB7185', label: 'Heavy' };
  if (pct >= 75) return { bg: 'rgba(88,166,255,0.16)', fg: '#58A6FF', label: 'Working' };
  return { bg: 'rgba(63,185,80,0.16)', fg: '#3FB950', label: 'Technique' };
}

export function getAthleteLogs(allLogs, athleteId, movementId = null) {
  return allLogs
    .filter((l) => l.athlete === athleteId && (!movementId || l.movementId === movementId))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
}

export function getMovementPR(allLogs, athleteId, movementId) {
  const logs = getAthleteLogs(allLogs, athleteId, movementId);
  const prCandidates = logs.filter((l) => l.isPr || l.reps === 1);
  if (!prCandidates.length) return { weightKg: 0, date: null, log: null };
  let best = prCandidates[0];
  for (const l of prCandidates) {
    if (l.weightKg > best.weightKg || (l.weightKg === best.weightKg && l.date >= best.date)) {
      best = l;
    }
  }
  return { weightKg: best.weightKg, date: best.date, log: best };
}

export function getBestPrByCategory(allLogs, athleteId, movementIds) {
  let best = { weightKg: 0, date: null, movementId: null };
  for (const id of movementIds) {
    const pr = getMovementPR(allLogs, athleteId, id);
    if (pr.weightKg > best.weightKg) {
      best = { weightKg: pr.weightKg, date: pr.date, movementId: id };
    }
  }
  return best;
}

export function getOlympicEstTotal(allLogs, athleteId) {
  const bestSnatch = getMovementPR(allLogs, athleteId, 'squat_snatch').weightKg
    || getMovementPR(allLogs, athleteId, 'power_snatch').weightKg;
  const directCJ = getMovementPR(allLogs, athleteId, 'clean_and_jerk').weightKg;
  const bestClean = getMovementPR(allLogs, athleteId, 'squat_clean').weightKg
    || getMovementPR(allLogs, athleteId, 'power_clean').weightKg;
  const bestJerk = Math.max(
    getMovementPR(allLogs, athleteId, 'split_jerk').weightKg,
    getMovementPR(allLogs, athleteId, 'power_jerk').weightKg,
    getMovementPR(allLogs, athleteId, 'push_jerk').weightKg
  );
  const estCJ = bestClean && bestJerk ? Math.min(bestClean, bestJerk) : (bestClean || bestJerk);
  const bestCJ = directCJ || estCJ;
  return {
    snatchKg: bestSnatch,
    cleanKg: bestClean,
    jerkKg: bestJerk,
    cjKg: bestCJ,
    hasDirectCJ: Boolean(directCJ),
    totalKg: bestSnatch && bestCJ ? bestSnatch + bestCJ : 0
  };
}

/**
 * IWF competition bumper & change plate calculator (per side).
 */
export function calculatePlates(targetKg, barKg = 20, unit = 'kg') {
  if (unit === 'kg') {
    const bar = barKg === 15 ? 15 : 20;
    const target = Math.max(bar, Math.round(targetKg));
    let perSide = (target - bar) / 2;
    const defs = [
      { w: 25,  color: '#DC2626', h: 52, t: 10 },
      { w: 20,  color: '#2563EB', h: 52, t: 9  },
      { w: 15,  color: '#EAB308', h: 52, t: 8  },
      { w: 10,  color: '#16A34A', h: 52, t: 7  },
      { w: 5,   color: '#F8FAFC', h: 36, t: 6  },
      { w: 2.5, color: '#DC2626', h: 28, t: 5  },
      { w: 2,   color: '#2563EB', h: 25, t: 5  },
      { w: 1.5, color: '#EAB308', h: 22, t: 4  },
      { w: 1,   color: '#16A34A', h: 20, t: 4  },
      { w: 0.5, color: '#E2E8F0', h: 17, t: 4  }
    ];
    const plates = [];
    for (const p of defs) {
      while (perSide + 0.001 >= p.w) {
        plates.push(p);
        perSide -= p.w;
      }
    }
    const loaded = bar + plates.reduce((s, p) => s + p.w * 2, 0);
    return {
      barLabel: `${bar} kg`,
      loadedLabel: `${Number.isInteger(loaded) ? loaded : loaded.toFixed(1)} kg`,
      plates
    };
  } else {
    const bar = barKg === 15 ? 35 : 45;
    const targetLb = Math.max(bar, Math.round((targetKg * LB_PER_KG) / 5) * 5);
    let perSide = (targetLb - bar) / 2;
    const defs = [
      { w: 55,  color: '#DC2626', h: 52, t: 10 },
      { w: 45,  color: '#2563EB', h: 52, t: 9  },
      { w: 35,  color: '#EAB308', h: 52, t: 8  },
      { w: 25,  color: '#16A34A', h: 52, t: 7  },
      { w: 15,  color: '#64748B', h: 42, t: 6  },
      { w: 10,  color: '#F8FAFC', h: 36, t: 6  },
      { w: 5,   color: '#DC2626', h: 28, t: 5  },
      { w: 2.5, color: '#16A34A', h: 22, t: 4  }
    ];
    const plates = [];
    for (const p of defs) {
      while (perSide + 0.001 >= p.w) {
        plates.push(p);
        perSide -= p.w;
      }
    }
    const loaded = bar + plates.reduce((s, p) => s + p.w * 2, 0);
    return {
      barLabel: `${bar} lbs`,
      loadedLabel: `${loaded} lbs`,
      plates
    };
  }
}

export function formatPlateBreakdown(plates, unit = 'kg') {
  if (!plates.length) return 'Empty Bar';
  const counts = {};
  for (const p of plates) {
    counts[p.w] = (counts[p.w] || 0) + 1;
  }
  return Object.entries(counts)
    .sort((a, b) => Number(b[0]) - Number(a[0]))
    .map(([w, c]) => `${c}×${w}`)
    .join(' + ') + ` ${unitSuffix(unit)}/side`;
}
