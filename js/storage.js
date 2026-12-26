/* ==========================================================================
   js/storage.js — Persistencia en tiempo real en localStorage + Backup JSON
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  const STORAGE_KEY = 'axis_gym_state_v1';
  const SCHEMA_VERSION = 1;

  function detectInitialDayId() {
    const dow = new Date().getDay();
    if (dow === 3) return 'wed';
    if (dow === 4) return 'thu';
    if (dow === 5) return 'fri';
    if (dow === 6) return 'sat';
    return 'wed';
  }

  function createFreshState() {
    return {
      version: SCHEMA_VERSION,
      userName: 'Adrián',
      routine: GymApp.createDefaultRoutine(),
      history: [],
      dailyLogs: {},
      drafts: {},
      ui: {
        activeTab: 'train',
        activeDayId: detectInitialDayId(),
        selectedDateKey: GymApp.utils.toDateKey(),
        calendarMode: 'week',
        progressPeriod: 'week',
        selectedExerciseId: 'wed_incline_db',
        progressMetric: 'maxWeight',
        settingsDayId: 'wed'
      },
      prefs: {
        autoStartRest: true,
        soundEnabled: true,
        autoFillEmptySets: true,
        autoCollapseDone: false,
        keepScreenAwake: true,
        defaultStepMode: 'exams'
      },
      meta: {
        lastBackupAt: null
      }
    };
  }

  function migrateRoutineLinks(routine) {
    routine.forEach((day) => {
      if (day.id === 'sat' && Array.isArray(day.exercises)) {
        // Elimina bloque de piscina del sábado si existía en localStorage
        day.exercises = day.exercises.filter((ex) => ex.id !== 'sat_pool_opt');
      }
      (day.exercises || []).forEach((ex, idx) => {
        if (ex.id === 'wed_lat_raise' || ex.id === 'sat_lat_raise') {
          if (!ex.exerciseKey) ex.exerciseKey = 'lat_raise_cable_uni';
          if (!Array.isArray(ex.weightSteps)) ex.weightSteps = [5, 7.5, 9, 11.5, 14];
        }
        if (ex.id === 'wed_tri_vbar' || ex.id === 'sat_tri_vbar') {
          if (!ex.exerciseKey) ex.exerciseKey = 'tri_vbar_cable';
        }
        // Sustituye Cruces en polea por Aperturas con mancuernas en banco inclinado (30°) en Sábado
        if (day.id === 'sat' && ex.id === 'sat_low_to_high_fly') {
          day.exercises[idx] = {
            id: 'sat_incline_db_fly',
            type: 'strength',
            name: 'Aperturas con mancuernas en banco inclinado (30°)',
            sets: 3,
            repMin: 12,
            repMax: 15,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'dumbbell',
            incrementKg: 2.5,
            note: ''
          };
        }
        // Sustituye Tríceps cuerda/francés por Extensión de tríceps en polea (agarre V) en Sábado
        if (day.id === 'sat' && ex.id === 'sat_tri_ext') {
          day.exercises[idx] = {
            id: 'sat_tri_vbar',
            exerciseKey: 'tri_vbar_cable',
            type: 'strength',
            name: 'Extensión de tríceps en polea (agarre V)',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: 'Ref. miércoles: 45 kg',
            targetWeight: 45,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5,
            note: ''
          };
        }
      });
    });
    return routine;
  }

  function mergeLoadedState(raw) {
    const fresh = createFreshState();
    if (!raw || typeof raw !== 'object') return fresh;
    const routine = Array.isArray(raw.routine) && raw.routine.length ? raw.routine : fresh.routine;
    return {
      version: SCHEMA_VERSION,
      userName: typeof raw.userName === 'string' && raw.userName.trim() ? raw.userName : fresh.userName,
      routine: migrateRoutineLinks(routine),
      history: Array.isArray(raw.history) ? raw.history : [],
      dailyLogs: raw.dailyLogs && typeof raw.dailyLogs === 'object' ? raw.dailyLogs : {},
      drafts: raw.drafts && typeof raw.drafts === 'object' ? raw.drafts : {},
      ui: Object.assign({}, fresh.ui, raw.ui || {}),
      prefs: Object.assign({}, fresh.prefs, raw.prefs || {}),
      meta: Object.assign({}, fresh.meta, raw.meta || {})
    };
  }

  GymApp.storage = {
    KEY: STORAGE_KEY,

    load() {
      try {
        const text = window.localStorage.getItem(STORAGE_KEY);
        if (!text) {
          const initial = createFreshState();
          this.save(initial);
          return initial;
        }
        return mergeLoadedState(JSON.parse(text));
      } catch (err) {
        console.error('Error leyendo localStorage:', err);
        return createFreshState();
      }
    },

    save(state) {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        return true;
      } catch (err) {
        console.error('Error guardando localStorage:', err);
        return false;
      }
    },

    resetAll() {
      const fresh = createFreshState();
      this.save(fresh);
      try {
        window.localStorage.removeItem('axis_gym_timer_v1');
        window.localStorage.removeItem('axis_gym_timer_v2');
        window.localStorage.removeItem('axis_gym_timer_v3');
      } catch (_) {}
      return fresh;
    },

    exportJson(state) {
      state.meta = state.meta || {};
      state.meta.lastBackupAt = Date.now();
      this.save(state);
      const payload = {
        app: 'AXIS_GYM_PWA',
        exportedAt: new Date().toISOString(),
        version: SCHEMA_VERSION,
        data: state
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `axis-gym-backup-${GymApp.utils.toDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    validateAndParseImport(jsonText) {
      const parsed = JSON.parse(jsonText);
      const candidate = parsed && parsed.data && parsed.data.routine ? parsed.data : parsed;
      if (!candidate || !Array.isArray(candidate.routine) || candidate.routine.length === 0) {
        throw new Error('Formato de backup inválido: falta la rutina.');
      }
      if (candidate.history && !Array.isArray(candidate.history)) {
        throw new Error('Formato de backup inválido: historial corrupto.');
      }
      return mergeLoadedState(candidate);
    },

    getTelemetry(state) {
      let bytes = 0;
      try {
        const mainStr = window.localStorage.getItem(STORAGE_KEY) || '';
        const timerStr = window.localStorage.getItem('axis_gym_timer_v1') || '';
        bytes = (mainStr.length + timerStr.length) * 2;
      } catch (_) {}
      const exerciseCount = state.routine.reduce((acc, day) => acc + day.exercises.length, 0);
      const dailyCount = Object.values(state.dailyLogs || {}).filter(
        (l) => l && (l.steps > 0 || l.pool || l.padel || (l.bodyWeight !== null && l.bodyWeight !== undefined))
      ).length;
      const lastBackupAt = state.meta && state.meta.lastBackupAt ? state.meta.lastBackupAt : null;
      const daysSinceBackup = lastBackupAt
        ? Math.floor((Date.now() - lastBackupAt) / (1000 * 60 * 60 * 24))
        : null;
      const backupDue =
        state.history.length >= 1 && (lastBackupAt === null || daysSinceBackup >= 14);
      return {
        kbUsed: (bytes / 1024).toFixed(1),
        sessionsCount: state.history.length,
        dailyCount,
        exerciseCount,
        lastBackupAt,
        daysSinceBackup,
        backupDue
      };
    }
  };
})();
