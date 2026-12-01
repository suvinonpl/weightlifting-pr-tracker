export const CATEGORIES = [
  { id: 'Snatch', label: 'Snatch', color: '#E11D48' },
  { id: 'Clean',  label: 'Clean',  color: '#3FB950' },
  { id: 'Squat',  label: 'Squat',  color: '#A371F7' },
  { id: 'Push',   label: 'Push',   color: '#F59E0B' },
  { id: 'Pull',   label: 'Pull',   color: '#38BDF8' },
  { id: 'Jerk',   label: 'Jerk',   color: '#FACC15' }
];

export const CATEGORY_COLORS = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.color]));

export const MOVEMENTS = [
  // Snatch (5)
  { id: 'muscle_snatch',    category: 'Snatch', name: 'Muscle Snatch',    short: 'MSN',   color: '#FB7185' },
  { id: 'power_snatch',     category: 'Snatch', name: 'Power Snatch',     short: 'PSN',   color: '#F43F5E' },
  { id: 'squat_snatch',     category: 'Snatch', name: 'Squat Snatch',     short: 'SSN',   color: '#E11D48' },
  { id: 'snatch_balance',   category: 'Snatch', name: 'Snatch Balance',   short: 'SNB',   color: '#FDA4AF' },
  { id: 'drop_snatch',      category: 'Snatch', name: 'Drop Snatch',      short: 'DSN',   color: '#F97316' },

  // Clean (4)
  { id: 'muscle_clean',     category: 'Clean',  name: 'Muscle Clean',     short: 'MCLN',  color: '#86EFAC' },
  { id: 'power_clean',      category: 'Clean',  name: 'Power Clean',      short: 'PCLN',  color: '#4ADE80' },
  { id: 'squat_clean',      category: 'Clean',  name: 'Squat Clean',      short: 'SCLN',  color: '#22C55E' },
  { id: 'clean_and_jerk',   category: 'Clean',  name: 'Clean & Jerk',     short: 'C&J',   color: '#10B981' },

  // Squat (3)
  { id: 'front_squat',      category: 'Squat',  name: 'Front Squat',      short: 'FS',    color: '#60A5FA' },
  { id: 'back_squat',       category: 'Squat',  name: 'Back Squat',       short: 'BS',    color: '#A371F7' },
  { id: 'overhead_squat',   category: 'Squat',  name: 'Overhead Squat',   short: 'OHS',   color: '#C084FC' },

  // Push (5)
  { id: 'strict_press',     category: 'Push',   name: 'Strict Press',     short: 'SP',    color: '#FBBF24' },
  { id: 'push_press',       category: 'Push',   name: 'Push Press',       short: 'PP',    color: '#F59E0B' },
  { id: 'push_jerk',        category: 'Push',   name: 'Push Jerk',        short: 'PJ',    color: '#FB923C' },
  { id: 'behind_neck_jerk', category: 'Push',   name: 'Behind Neck Jerk', short: 'BNJ',   color: '#FDBA74' },
  { id: 'barbell_thruster', category: 'Push',   name: 'Barbell Thruster', short: 'THR',   color: '#FB7185' },

  // Pull (6)
  { id: 'snatch_pull',      category: 'Pull',   name: 'Snatch Pull',      short: 'SNP',   color: '#38BDF8' },
  { id: 'clean_pull',       category: 'Pull',   name: 'Clean Pull',       short: 'CLNP',  color: '#0EA5E9' },
  { id: 'snatch_high_pull', category: 'Pull',   name: 'Snatch High Pull', short: 'SNHP',  color: '#22D3EE' },
  { id: 'clean_high_pull',  category: 'Pull',   name: 'Clean High Pull',  short: 'CLNHP', color: '#67E8F9' },
  { id: 'deadlift',         category: 'Pull',   name: 'Deadlift',         short: 'DL',    color: '#818CF8' },
  { id: 'weighted_pull_up', category: 'Pull',   name: 'Weighted Pull-Up', short: 'WPU',   color: '#34D399', noBar: true },

  // Jerk (2)
  { id: 'split_jerk',       category: 'Jerk',   name: 'Split Jerk',       short: 'SJ',    color: '#FACC15' },
  { id: 'power_jerk',       category: 'Jerk',   name: 'Power Jerk',       short: 'PWJ',   color: '#FDE047' }
];

export const MOVEMENT_MAP = Object.fromEntries(MOVEMENTS.map((m) => [m.id, m]));

export const DEFAULT_ATHLETES = [
  { id: 'suvinon', name: 'Suvinon', bodyweightKg: 73, unit: 'kg', barKg: 20, accent: '#E11D48' },
  { id: 'carl',    name: 'Carl',    bodyweightKg: 75, unit: 'kg', barKg: 20, accent: '#58A6FF' }
];

export const RATIO_BENCHMARKS = [
  {
    id: 'snatch_cj',
    label: 'Squat Snatch / Clean & Jerk',
    num: 'squat_snatch',
    den: 'clean_and_jerk',
    min: 78,
    max: 83,
    hint: 'Classic Olympic balance between Snatch & Clean and Jerk'
  },
  {
    id: 'cj_bs',
    label: 'Clean & Jerk / Back Squat',
    num: 'clean_and_jerk',
    den: 'back_squat',
    min: 78,
    max: 82,
    hint: 'Efficiency converting leg strength into Clean & Jerk'
  },
  {
    id: 'snatch_clean',
    label: 'Squat Snatch / Squat Clean',
    num: 'squat_snatch',
    den: 'squat_clean',
    min: 78,
    max: 83,
    hint: 'Balance between Snatch & Clean efficiency'
  },
  {
    id: 'psn_ssn',
    label: 'Power Snatch / Squat Snatch',
    num: 'power_snatch',
    den: 'squat_snatch',
    min: 80,
    max: 86,
    hint: 'Above 86% suggests faster pull-under potential'
  },
  {
    id: 'pcln_scln',
    label: 'Power Clean / Squat Clean',
    num: 'power_clean',
    den: 'squat_clean',
    min: 80,
    max: 86,
    hint: 'Pull strength vs full squat receiving depth'
  },
  {
    id: 'fs_bs',
    label: 'Front Squat / Back Squat',
    num: 'front_squat',
    den: 'back_squat',
    min: 84,
    max: 88,
    hint: 'Thoracic stability & clean recovery strength'
  },
  {
    id: 'ohs_ssn',
    label: 'Overhead Squat / Squat Snatch',
    num: 'overhead_squat',
    den: 'squat_snatch',
    min: 105,
    max: 115,
    hint: 'Overhead receiving reserve above Squat Snatch'
  },
  {
    id: 'sj_scln',
    label: 'Split Jerk / Squat Clean',
    num: 'split_jerk',
    den: 'squat_clean',
    min: 98,
    max: 105,
    hint: 'Jerk overhead reliability after standing a heavy Clean'
  },
  {
    id: 'snp_ssn',
    label: 'Snatch Pull / Squat Snatch',
    num: 'snatch_pull',
    den: 'squat_snatch',
    min: 105,
    max: 115,
    hint: 'Pulling reserve for Squat Snatch progression'
  }
];

/**
 * Optional demo dataset (only shown before connecting Google Sheets, removable in 1 click).
 */
export function buildSampleLogs() {
  const mk = (id, athlete, date, movementId, weightKg, pct, reps, sets, isPr, note) => {
    const m = MOVEMENT_MAP[movementId];
    return {
      id,
      athlete,
      date,
      category: m.category,
      movementId,
      movement: m.name,
      weightKg,
      pct,
      reps,
      sets,
      isPr,
      note,
      updatedAt: `${date}T12:00:00.000Z`
    };
  };

  return [
    // Suvinon sample timeline
    mk('demo-s1',  'suvinon', '2026-06-12', 'squat_snatch',   82,   100, 1, 1, true,  'Cycle start baseline'),
    mk('demo-s2',  'suvinon', '2026-07-04', 'squat_snatch',   70,   85,  2, 4, false, 'EMOM doubles at 85%'),
    mk('demo-s3',  'suvinon', '2026-08-18', 'squat_snatch',   88,   100, 1, 1, true,  'Crisp bottom catch'),
    mk('demo-s4',  'suvinon', '2026-10-08', 'squat_snatch',   79,   90,  1, 4, false, 'Heavy singles at 90%'),
    mk('demo-s5',  'suvinon', '2026-11-24', 'squat_snatch',   95,   100, 1, 1, true,  'New PR! Smooth third pull'),
    mk('demo-s6',  'suvinon', '2026-11-29', 'squat_snatch',   81,   85,  2, 4, false, 'Working sets at 85%'),

    mk('demo-s7',  'suvinon', '2026-08-10', 'power_snatch',   76,   100, 1, 1, true,  'High pull turnover'),
    mk('demo-s8',  'suvinon', '2026-11-10', 'power_snatch',   82,   100, 1, 1, true,  'Caught well above parallel'),
    mk('demo-s9',  'suvinon', '2026-10-20', 'muscle_snatch',  62,   100, 1, 1, true,  'No knee rebend'),
    mk('demo-s10', 'suvinon', '2026-11-15', 'snatch_balance', 98,   100, 1, 1, true,  'Fast drop under bar'),
    mk('demo-s11', 'suvinon', '2026-11-01', 'drop_snatch',    78,   100, 1, 1, true,  'No dip — pure speed'),

    mk('demo-s12', 'suvinon', '2026-07-15', 'squat_clean',    108,  100, 1, 1, true,  'Solid bounce out of hole'),
    mk('demo-s13', 'suvinon', '2026-09-20', 'squat_clean',    115,  100, 1, 1, true,  'Fast elbows'),
    mk('demo-s14', 'suvinon', '2026-11-20', 'squat_clean',    122,  100, 1, 1, true,  'New PR! Felt strong'),
    mk('demo-s15', 'suvinon', '2026-11-28', 'squat_clean',    103.5,85,  2, 4, false, '85% doubles'),
    mk('demo-s16', 'suvinon', '2026-11-05', 'power_clean',    105,  100, 1, 1, true,  'Sharp rack position'),
    mk('demo-s17', 'suvinon', '2026-10-14', 'muscle_clean',   82,   100, 1, 1, true,  'Strict turnover'),

    mk('demo-s18', 'suvinon', '2026-07-19', 'back_squat',     142,  100, 1, 1, true,  'High-bar beltless to 135'),
    mk('demo-s19', 'suvinon', '2026-09-25', 'back_squat',     150,  100, 1, 1, true,  'Hit 150 milestone'),
    mk('demo-s20', 'suvinon', '2026-11-18', 'back_squat',     155,  100, 1, 1, true,  'Strong upright torso'),
    mk('demo-s21', 'suvinon', '2026-11-27', 'back_squat',     132,  85,  3, 4, false, '4x3 @ 85%'),
    mk('demo-s22', 'suvinon', '2026-11-14', 'front_squat',    132.5,100, 1, 1, true,  'Elbows stayed high'),
    mk('demo-s23', 'suvinon', '2026-11-12', 'overhead_squat', 105,  100, 1, 1, true,  'Paused bottom rep'),

    mk('demo-s24', 'suvinon', '2026-10-22', 'strict_press',   67.5, 100, 1, 1, true,  'Strict lockout'),
    mk('demo-s25', 'suvinon', '2026-10-25', 'push_press',     92.5, 100, 1, 1, true,  'Vertical dip & drive'),
    mk('demo-s26', 'suvinon', '2026-11-02', 'push_jerk',      108,  100, 1, 1, true,  'Clean timing'),
    mk('demo-s27', 'suvinon', '2026-11-09', 'behind_neck_jerk',122, 100, 1, 1, true,  'Locked solid overhead'),
    mk('demo-s37', 'suvinon', '2026-11-13', 'barbell_thruster',95,  100, 1, 1, true,  'Fast drive out of bottom'),

    mk('demo-s28', 'suvinon', '2026-11-16', 'snatch_pull',    108,  100, 1, 1, true,  'Full triple extension'),
    mk('demo-s29', 'suvinon', '2026-11-17', 'clean_pull',     140,  100, 1, 1, true,  'Controlled tempo'),
    mk('demo-s30', 'suvinon', '2026-11-04', 'snatch_high_pull',92,  100, 1, 1, true,  'Elbows high & outside'),
    mk('demo-s31', 'suvinon', '2026-11-07', 'clean_high_pull',115,  100, 1, 1, true,  'Explosive hip drive'),
    mk('demo-s35', 'suvinon', '2026-08-22', 'deadlift',       170,  100, 1, 1, true,  'Solid conventional pull'),
    mk('demo-s36', 'suvinon', '2026-11-19', 'deadlift',       180,  100, 1, 1, true,  'Clean lockout PR'),
    mk('demo-s38', 'suvinon', '2026-11-21', 'weighted_pull_up',35,  100, 1, 1, true,  'Strict chin over bar +35 kg'),

    mk('demo-s32', 'suvinon', '2026-09-12', 'split_jerk',     112,  100, 1, 1, true,  'Balanced footwork'),
    mk('demo-s33', 'suvinon', '2026-11-28', 'split_jerk',     120,  100, 1, 1, true,  'Snappy lockout PR'),
    mk('demo-s34', 'suvinon', '2026-11-11', 'power_jerk',     110,  100, 1, 1, true,  'Solid quarter-squat catch'),

    // Carl sample timeline
    mk('demo-c1',  'carl',    '2026-06-15', 'squat_snatch',   78,   100, 1, 1, true,  'Starting cycle'),
    mk('demo-c2',  'carl',    '2026-08-20', 'squat_snatch',   84,   100, 1, 1, true,  'Better hip contact'),
    mk('demo-c3',  'carl',    '2026-11-21', 'squat_snatch',   90,   100, 1, 1, true,  'Hit 90 kg club!'),
    mk('demo-c4',  'carl',    '2026-11-29', 'squat_snatch',   76.5, 85,  2, 4, false, '85% technical doubles'),
    mk('demo-c5',  'carl',    '2026-11-08', 'power_snatch',   78,   100, 1, 1, true,  'Quick turnover'),
    mk('demo-c6',  'carl',    '2026-11-14', 'snatch_balance', 94,   100, 1, 1, true,  'Confident overhead'),
    mk('demo-c7',  'carl',    '2026-08-12', 'squat_clean',    110,  100, 1, 1, true,  'Clean progression'),
    mk('demo-c8',  'carl',    '2026-11-22', 'squat_clean',    118,  100, 1, 1, true,  'Big PR!'),
    mk('demo-c9',  'carl',    '2026-11-15', 'power_clean',    102,  100, 1, 1, true,  'Explosive second pull'),
    mk('demo-c10', 'carl',    '2026-08-25', 'back_squat',     152,  100, 1, 1, true,  'Solid leg strength'),
    mk('demo-c11', 'carl',    '2026-11-19', 'back_squat',     162,  100, 1, 1, true,  'Strong squat cycle PR'),
    mk('demo-c12', 'carl',    '2026-11-17', 'front_squat',    138,  100, 1, 1, true,  'Easy recovery'),
    mk('demo-c13', 'carl',    '2026-11-10', 'overhead_squat', 100,  100, 1, 1, true,  'Steady overhead'),
    mk('demo-c14', 'carl',    '2026-11-25', 'split_jerk',     116,  100, 1, 1, true,  'Clean split recovery'),
    mk('demo-c15', 'carl',    '2026-11-03', 'power_jerk',     106,  100, 1, 1, true,  'Strong dip'),
    mk('demo-c16', 'carl',    '2026-10-28', 'push_press',     95,   100, 1, 1, true,  'Heavy press day'),
    mk('demo-c17', 'carl',    '2026-11-16', 'clean_pull',     145,  100, 1, 1, true,  'Strong pull'),
    mk('demo-c18', 'carl',    '2026-11-20', 'deadlift',       185,  100, 1, 1, true,  'Strong off the floor'),
    mk('demo-c19', 'carl',    '2026-11-18', 'barbell_thruster',92.5,100, 1, 1, true,  'Smooth squat-to-press'),
    mk('demo-c20', 'carl',    '2026-11-23', 'weighted_pull_up',32.5,100, 1, 1, true,  'Strict dip belt pull-up')
  ];
}
