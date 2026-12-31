/* ==========================================================================
   js/data.js — Plantilla PPL v2, catálogo muscular, presets y utilidades
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  GymApp.MUSCLE_GROUPS = [
    'Pecho',
    'Espalda',
    'Hombro',
    'Pierna',
    'Glúteo',
    'Bíceps',
    'Tríceps',
    'Core',
    'Otro'
  ];

  GymApp.DAY_TAGS = ['LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB', 'DOM'];

  GymApp.TIMER_PRESETS = [
    { sec: 60, label: '60s' },
    { sec: 90, label: '90s' },
    { sec: 120, label: '2m' },
    { sec: 150, label: '2m30s' }
  ];

  GymApp.EFFORT_OPTIONS = [
    { id: 'easy', label: 'Sobrado' },
    { id: 'just_right', label: 'Justo' },
    { id: 'limit', label: 'Al límite' }
  ];

  const LEGACY_MUSCLE_MAP = {
    wed_incline_db: 'Pecho',
    wed_lat_pulldown: 'Espalda',
    wed_lat_raise: 'Hombro',
    wed_bb_row: 'Espalda',
    wed_bb_curl: 'Bíceps',
    wed_tri_vbar: 'Tríceps',
    thu_leg_press: 'Pierna',
    thu_leg_curl: 'Pierna',
    thu_rev_lunge: 'Glúteo',
    thu_leg_ext: 'Pierna',
    thu_calf_raise: 'Pierna',
    thu_rkc_plank: 'Core',
    sat_incline_machine: 'Pecho',
    sat_uni_row: 'Espalda',
    sat_incline_db_fly: 'Pecho',
    sat_low_to_high_fly: 'Pecho',
    sat_lat_raise: 'Hombro',
    sat_facepull: 'Hombro',
    sat_incline_curl: 'Bíceps',
    sat_tri_vbar: 'Tríceps',
    sat_tri_ext: 'Tríceps',
    sat_cable_crunch: 'Core'
  };

  function inferMuscleGroup(ex) {
    if (!ex) return 'Otro';
    if (ex.muscleGroup && GymApp.MUSCLE_GROUPS.includes(ex.muscleGroup)) return ex.muscleGroup;
    if (ex.id && LEGACY_MUSCLE_MAP[ex.id]) return LEGACY_MUSCLE_MAP[ex.id];
    const n = String(ex.name || '').toLowerCase();
    if (/pecho|press.*banca|press inclinado|apertura|cruce|fondos/.test(n)) return 'Pecho';
    if (/espalda|jal[oó]n|remo|dominada|pullover/.test(n)) return 'Espalda';
    if (/hombro|lateral|militar|facepull|p[aá]jaro|deltoid/.test(n)) return 'Hombro';
    if (/gl[uú]teo|hip thrust|zancada|b[uú]lgara|rumano/.test(n)) return 'Glúteo';
    if (/pierna|sentadilla|prensa|hack|femoral|cu[aá]driceps|talon|gemelo/.test(n)) return 'Pierna';
    if (/b[ií]ceps|curl(?! femoral)|martillo/.test(n)) return 'Bíceps';
    if (/tr[ií]ceps|franc[eé]s|extensi[oó]n.*polea/.test(n)) return 'Tríceps';
    if (/core|plancha|crunch|abdom|rodillas/.test(n)) return 'Core';
    return 'Otro';
  }

  GymApp.inferMuscleGroup = inferMuscleGroup;

  /**
   * Plantilla PPL limpia (3 días: Empuje, Tirón, Pierna) para usuarios nuevos.
   * Sin pesos predefinidos: se autocalibran en la primera sesión.
   */
  function createPPLTemplate() {
    return [
      {
        id: 'ppl_push',
        dow: 'D1',
        weekdayNum: null,
        shortLabel: 'Empuje',
        title: 'Empuje',
        exercises: [
          {
            id: 'ppl_bench',
            type: 'strength',
            name: 'Press de banca',
            muscleGroup: 'Pecho',
            sets: 4,
            repMin: 6,
            repMax: 10,
            repSuffix: '',
            restSec: 150,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'barbell',
            incrementKg: 2.5
          },
          {
            id: 'ppl_incline_db',
            type: 'strength',
            name: 'Press inclinado con mancuernas',
            muscleGroup: 'Pecho',
            sets: 3,
            repMin: 8,
            repMax: 12,
            repSuffix: '',
            restSec: 120,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'dumbbell',
            incrementKg: 2.5
          },
          {
            id: 'ppl_ohp',
            type: 'strength',
            name: 'Press militar con mancuernas',
            muscleGroup: 'Hombro',
            sets: 3,
            repMin: 8,
            repMax: 12,
            repSuffix: '',
            restSec: 120,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'dumbbell',
            incrementKg: 2.5
          },
          {
            id: 'ppl_lat_raise',
            type: 'strength',
            name: 'Elevaciones laterales',
            muscleGroup: 'Hombro',
            sets: 4,
            repMin: 12,
            repMax: 15,
            repSuffix: '',
            restSec: 60,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5
          },
          {
            id: 'ppl_tri_ext',
            type: 'strength',
            name: 'Extensión de tríceps en polea',
            muscleGroup: 'Tríceps',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5
          }
        ]
      },
      {
        id: 'ppl_pull',
        dow: 'D2',
        weekdayNum: null,
        shortLabel: 'Tirón',
        title: 'Tirón',
        exercises: [
          {
            id: 'ppl_pulldown',
            type: 'strength',
            name: 'Jalón al pecho o dominadas',
            muscleGroup: 'Espalda',
            sets: 4,
            repMin: 8,
            repMax: 12,
            repSuffix: '',
            restSec: 120,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5
          },
          {
            id: 'ppl_row',
            type: 'strength',
            name: 'Remo en máquina o con barra',
            muscleGroup: 'Espalda',
            sets: 3,
            repMin: 8,
            repMax: 12,
            repSuffix: '',
            restSec: 120,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'machine',
            incrementKg: 2.5
          },
          {
            id: 'ppl_facepull',
            type: 'strength',
            name: 'Facepull en polea',
            muscleGroup: 'Hombro',
            sets: 3,
            repMin: 12,
            repMax: 15,
            repSuffix: '',
            restSec: 60,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5
          },
          {
            id: 'ppl_curl',
            type: 'strength',
            name: 'Curl de bíceps',
            muscleGroup: 'Bíceps',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'barbell',
            incrementKg: 2.5
          },
          {
            id: 'ppl_hammer',
            type: 'strength',
            name: 'Curl martillo',
            muscleGroup: 'Bíceps',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 60,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'dumbbell',
            incrementKg: 2.5
          }
        ]
      },
      {
        id: 'ppl_legs',
        dow: 'D3',
        weekdayNum: null,
        shortLabel: 'Pierna',
        title: 'Pierna',
        exercises: [
          {
            id: 'ppl_squat',
            type: 'strength',
            name: 'Sentadilla o Prensa inclinada',
            muscleGroup: 'Pierna',
            sets: 4,
            repMin: 6,
            repMax: 10,
            repSuffix: '',
            restSec: 150,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'machine',
            incrementKg: 2.5
          },
          {
            id: 'ppl_rdl',
            type: 'strength',
            name: 'Peso muerto rumano',
            muscleGroup: 'Glúteo',
            sets: 3,
            repMin: 8,
            repMax: 10,
            repSuffix: '',
            restSec: 120,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'barbell',
            incrementKg: 2.5
          },
          {
            id: 'ppl_leg_curl',
            type: 'strength',
            name: 'Curl femoral',
            muscleGroup: 'Pierna',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'machine',
            incrementKg: 2.5
          },
          {
            id: 'ppl_calves',
            type: 'strength',
            name: 'Elevación de talones',
            muscleGroup: 'Pierna',
            sets: 3,
            repMin: 12,
            repMax: 15,
            repSuffix: '',
            restSec: 60,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'machine',
            incrementKg: 2.5
          },
          {
            id: 'ppl_plank',
            type: 'time',
            name: 'Plancha abdominal',
            muscleGroup: 'Core',
            sets: 3,
            repMin: 30,
            repMax: 45,
            repSuffix: 's',
            restSec: 60,
            initialLastRecord: '',
            targetWeight: null,
            unit: 's',
            equipment: 'bodyweight',
            incrementKg: 5
          }
        ]
      }
    ];
  }

  GymApp.createPPLTemplate = createPPLTemplate;
  GymApp.createDefaultRoutine = createPPLTemplate;

  /* ---- Formatters & Parsers ---- */

  GymApp.utils = {
    escapeHtml(str) {
      if (str === null || str === undefined) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    parseDecimal(raw) {
      if (raw === null || raw === undefined) return null;
      const cleaned = String(raw).trim().replace(',', '.').replace(/[^0-9.]/g, '');
      if (!cleaned || cleaned === '.') return null;
      const num = parseFloat(cleaned);
      return Number.isFinite(num) && num >= 0 ? num : null;
    },

    parseIntSafe(raw) {
      if (raw === null || raw === undefined) return null;
      const cleaned = String(raw).trim().replace(/[^0-9]/g, '');
      if (!cleaned) return null;
      const num = parseInt(cleaned, 10);
      return Number.isFinite(num) && num >= 0 ? num : null;
    },

    formatNum(n, maxDecimals = 2) {
      if (n === null || n === undefined || !Number.isFinite(n)) return '—';
      const rounded = Math.round(n * Math.pow(10, maxDecimals)) / Math.pow(10, maxDecimals);
      return rounded.toLocaleString('es-ES', {
        minimumFractionDigits: 0,
        maximumFractionDigits: maxDecimals
      });
    },

    formatInputWeight(n) {
      if (n === null || n === undefined || !Number.isFinite(n)) return '';
      return String(Math.round(n * 100) / 100).replace('.', ',');
    },

    formatWeight(n, unit = 'kg') {
      if (n === null || n === undefined || !Number.isFinite(n)) return 'Pendiente';
      return `${GymApp.utils.formatNum(n)} ${unit}`;
    },

    formatRest(sec) {
      if (!sec || sec <= 0) return '0s';
      if (sec < 120) return `${sec}s`;
      const m = Math.floor(sec / 60);
      const s = sec % 60;
      return s === 0 ? `${m}m` : `${m}m ${s}s`;
    },

    formatClock(sec) {
      const safe = Math.max(0, Math.floor(sec));
      const m = Math.floor(safe / 60);
      const s = safe % 60;
      return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    },

    formatSpec(ex) {
      if (ex.type === 'activity') return ex.targetLabel || 'Actividad';
      const suffix = ex.repSuffix ? ` ${ex.repSuffix}` : '';
      if (ex.type === 'time') {
        return `${ex.sets} × ${ex.repMin}–${ex.repMax} s`;
      }
      return `${ex.sets} × ${ex.repMin}–${ex.repMax}${suffix}`;
    },

    toDateKey(date = new Date()) {
      const d = date instanceof Date ? date : new Date(date);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    },

    fromDateKey(key) {
      const [y, m, d] = key.split('-').map(Number);
      return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
    },

    shiftDateKey(key, deltaDays) {
      const d = GymApp.utils.fromDateKey(key);
      d.setDate(d.getDate() + deltaDays);
      return GymApp.utils.toDateKey(d);
    },

    formatDateShort(key) {
      const d = GymApp.utils.fromDateKey(key);
      const dows = ['DOM', 'LUN', 'MAR', 'MIÉ', 'JUE', 'VIE', 'SÁB'];
      const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
      return `${dows[d.getDay()]} ${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]}`;
    },

    formatDateCompact(key) {
      const [, m, d] = key.split('-');
      return `${d}/${m}`;
    },

    formatMonthYear(year, monthIndex) {
      const months = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
      return `${months[monthIndex]} ${year}`;
    },

    getWeekMonday(dateKey) {
      const d = GymApp.utils.fromDateKey(dateKey);
      const dow = d.getDay();
      const diff = dow === 0 ? -6 : 1 - dow;
      d.setDate(d.getDate() + diff);
      return d;
    },

    parseWeightSteps(raw) {
      if (Array.isArray(raw)) {
        return raw.filter((n) => Number.isFinite(n) && n > 0).sort((a, b) => a - b);
      }
      if (!raw || typeof raw !== 'string') return [];
      const parts = raw.split(/[;\n|]+|,\s+(?=\d)|(?<=\d)\s+(?=\d)/);
      const nums = [];
      parts.forEach((p) => {
        const v = GymApp.utils.parseDecimal(p);
        if (v !== null && v > 0) nums.push(v);
      });
      return Array.from(new Set(nums)).sort((a, b) => a - b);
    },

    getNextWeightStep(currentWeight, exDef) {
      const inc = exDef.incrementKg || (exDef.unit === 'kg/lado' ? 1.25 : 2.5);
      const steps = GymApp.utils.parseWeightSteps(exDef.weightSteps);
      if (steps.length) {
        const nextInRack = steps.find((s) => s > currentWeight + 0.001);
        if (nextInRack !== undefined) {
          return { nextWeight: nextInRack, delta: Math.round((nextInRack - currentWeight) * 100) / 100, fromRack: true };
        }
      }
      const nextWeight = Math.round((currentWeight + inc) * 100) / 100;
      return { nextWeight, delta: inc, fromRack: false };
    },

    uid(prefix = 'id') {
      return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }
  };
})();
