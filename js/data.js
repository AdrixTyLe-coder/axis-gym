/* ==========================================================================
   js/data.js — Datos iniciales precargados, perfil y utilidades de formato
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  GymApp.PROFILE = {
    goal: 'Recomposición corporal',
    sex: 'Hombre',
    age: 24,
    heightCm: 170,
    weightKg: 70
  };

  GymApp.STEP_MODES = {
    exams: {
      id: 'exams',
      label: 'Época de exámenes',
      shortLabel: 'Exámenes',
      min: 7500,
      max: 8500,
      rangeLabel: '7.500 – 8.500'
    },
    vacation: {
      id: 'vacation',
      label: 'Vacaciones',
      shortLabel: 'Vacaciones',
      min: 10000,
      max: 12000,
      rangeLabel: '10.000 – 12.000'
    }
  };

  GymApp.TIMER_PRESETS = [
    { sec: 60, label: '60s' },
    { sec: 90, label: '90s' },
    { sec: 120, label: '2m' },
    { sec: 150, label: '2m30s' }
  ];

  function createDefaultRoutine() {
    return [
      {
        id: 'wed',
        dow: 'MIÉ',
        weekdayNum: 3,
        shortLabel: 'Torso A',
        title: 'Torso A',
        subtitle: 'Pecho superior, espalda, hombro lateral y brazos',
        rirRule: 'RIR 1–2 (dejar 1–2 reps buenas en reserva).',
        exercises: [
          {
            id: 'wed_incline_db',
            type: 'strength',
            name: 'Press inclinado con mancuernas (30°)',
            sets: 4,
            repMin: 6,
            repMax: 10,
            repSuffix: '',
            restSec: 150,
            initialLastRecord: '2×25 kg, 2×22,5 kg',
            targetWeight: 22.5,
            unit: 'kg',
            equipment: 'dumbbell',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'wed_lat_pulldown',
            type: 'strength',
            name: 'Jalón al pecho en polea (agarre prono medio)',
            sets: 4,
            repMin: 8,
            repMax: 12,
            repSuffix: '',
            restSec: 120,
            initialLastRecord: '2×45 kg, 1×39 kg, 1×32 kg',
            targetWeight: 39,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'wed_lat_raise',
            exerciseKey: 'lat_raise_cable_uni',
            type: 'strength',
            name: 'Elevaciones laterales en polea unilateral',
            sets: 4,
            repMin: 12,
            repMax: 15,
            repSuffix: '/ lado',
            restSec: 60,
            initialLastRecord: '2×9 kg (2ª a 8 reps), 2×5 kg (~12 reps)',
            targetWeight: 5,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5,
            weightSteps: [5, 7.5, 9, 11.5, 14],
            setupNote: '',
            note: ''
          },
          {
            id: 'wed_bb_row',
            type: 'strength',
            name: 'Remo con barra larga',
            sets: 3,
            repMin: 8,
            repMax: 12,
            repSuffix: '',
            restSec: 120,
            initialLastRecord: '2×39 kg, 1×32 kg',
            targetWeight: 39,
            unit: 'kg',
            equipment: 'barbell',
            incrementKg: 2.5,
            note: '32 kg fijos si no llegas a 8 reps'
          },
          {
            id: 'wed_bb_curl',
            type: 'strength',
            name: 'Curl de bíceps con barra',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '2×5 kg/lado (2ª a 8 reps), 1×2,5 kg/lado',
            targetWeight: 5,
            unit: 'kg/lado',
            equipment: 'barbell',
            incrementKg: 1.25,
            note: ''
          },
          {
            id: 'wed_tri_vbar',
            type: 'strength',
            name: 'Extensión de tríceps en polea (agarre V)',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '1×50 kg (10 reps), 1×45 kg, 1×40 kg',
            targetWeight: 45,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5,
            note: ''
          }
        ]
      },
      {
        id: 'thu',
        dow: 'JUE',
        weekdayNum: 4,
        shortLabel: 'Pierna',
        title: 'Pierna Atlética, Core y Piscina',
        subtitle: 'Pierna atlética, core y bloque de piscina',
        rirRule: 'RIR 2–3 (evitar agujetas limitantes para el pádel del viernes). Sin peso muerto rumano ni paseo del granjero.',
        exercises: [
          {
            id: 'thu_leg_press',
            type: 'strength',
            name: 'Prensa inclinada o Sentadilla Hack',
            sets: 3,
            repMin: 8,
            repMax: 10,
            repSuffix: '',
            restSec: 150,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'machine',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'thu_leg_curl',
            type: 'strength',
            name: 'Curl femoral tumbado o sentado',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'machine',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'thu_rev_lunge',
            type: 'strength',
            name: 'Zancada atrás con mancuernas (o búlgara ligera)',
            sets: 3,
            repMin: 8,
            repMax: 10,
            repSuffix: '/ pierna',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'dumbbell',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'thu_calf_raise',
            type: 'strength',
            name: 'Elevación de talones de pie o en prensa',
            sets: 3,
            repMin: 12,
            repMax: 15,
            repSuffix: '',
            restSec: 60,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'machine',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'thu_rkc_plank',
            type: 'time',
            name: 'Plancha abdominal con retroversión pélvica (RKC)',
            sets: 3,
            repMin: 30,
            repMax: 45,
            repSuffix: 's',
            restSec: 60,
            initialLastRecord: '',
            targetWeight: null,
            unit: 's',
            equipment: 'bodyweight',
            incrementKg: 5,
            note: 'Máxima tensión de glúteos y abdomen con retroversión pélvica'
          },
          {
            id: 'thu_pool',
            type: 'activity',
            activityType: 'pool',
            name: 'Bloque Piscina',
            targetLabel: '20–25 min',
            defaultMinutes: 25,
            description: 'Nado continuo suave-moderado (crol o espalda)',
            optional: false
          }
        ]
      },
      {
        id: 'fri',
        dow: 'VIE',
        weekdayNum: 5,
        shortLabel: 'Pádel',
        title: 'Pádel',
        subtitle: 'Partido de pádel · Sensaciones y recuperación activa',
        rirRule: 'Registra el partido completado, nivel de energía/sensaciones (1–5) y nota rápida.',
        exercises: [
          {
            id: 'fri_padel',
            type: 'activity',
            activityType: 'padel',
            name: 'Partido de pádel',
            targetLabel: '60 min',
            defaultMinutes: 60,
            description: 'Partido de pádel · 60 min',
            optional: false
          }
        ]
      },
      {
        id: 'sat',
        dow: 'SÁB',
        weekdayNum: 6,
        shortLabel: 'Torso B',
        title: 'Torso B',
        subtitle: 'Hombro 3D, pecho alto, espalda, brazos y abdomen',
        rirRule: 'RIR 1–2.',
        exercises: [
          {
            id: 'sat_incline_machine',
            type: 'strength',
            name: 'Press inclinado en máquina o Multipower (30°)',
            sets: 3,
            repMin: 8,
            repMax: 12,
            repSuffix: '',
            restSec: 120,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'machine',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'sat_uni_row',
            type: 'strength',
            name: 'Remo unilateral con mancuerna o en máquina',
            sets: 3,
            repMin: 8,
            repMax: 12,
            repSuffix: '/ lado',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'dumbbell',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'sat_low_to_high_fly',
            type: 'strength',
            name: 'Cruces en polea de abajo hacia arriba (pecho superior)',
            sets: 3,
            repMin: 12,
            repMax: 15,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'sat_lat_raise',
            exerciseKey: 'lat_raise_cable_uni',
            type: 'strength',
            name: 'Elevaciones laterales en polea unilateral',
            sets: 3,
            repMin: 12,
            repMax: 15,
            repSuffix: '/ lado',
            restSec: 60,
            initialLastRecord: 'Ref. miércoles: 5 kg',
            targetWeight: 5,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5,
            weightSteps: [5, 7.5, 9, 11.5, 14],
            setupNote: '',
            note: ''
          },
          {
            id: 'sat_facepull',
            type: 'strength',
            name: 'Facepull en polea alta con cuerda',
            sets: 3,
            repMin: 12,
            repMax: 15,
            repSuffix: '',
            restSec: 60,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'sat_incline_curl',
            type: 'strength',
            name: 'Curl inclinado con mancuernas',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'dumbbell',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'sat_tri_ext',
            type: 'strength',
            name: 'Extensión de tríceps en polea (cuerda o press francés)',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'sat_cable_crunch',
            type: 'strength',
            name: 'Crunch en polea alta (o elevaciones de rodillas colgado)',
            sets: 3,
            repMin: 10,
            repMax: 15,
            repSuffix: '',
            restSec: 60,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5,
            note: ''
          },
          {
            id: 'sat_pool_opt',
            type: 'activity',
            activityType: 'pool',
            name: 'Bloque Piscina (opcional)',
            targetLabel: '20–30 min',
            defaultMinutes: 25,
            description: 'Nado continuo o series de 50–100 m',
            optional: true
          }
        ]
      }
    ];
  }

  GymApp.createDefaultRoutine = createDefaultRoutine;

  /* ---- Formatters & Parsers (Spanish decimal comma + iOS safe) ---- */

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
      const dow = d.getDay(); // 0=Sun..6=Sat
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

    formatWeightSteps(steps) {
      if (!Array.isArray(steps) || !steps.length) return '';
      return steps.map((n) => GymApp.utils.formatInputWeight(n)).join('; ');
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
