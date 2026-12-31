/* ==========================================================================
   js/storage.js — Persistencia v2 en localStorage + Migración segura v1 → v2
   - Si existen datos v1, los migra sin pérdidas ni pantalla de bienvenida.
   - Si está vacío, arranca en modo onboarding para usuario nuevo.
   - Acepta backups JSON tanto v1 como v2 en la importación.
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  const STORAGE_KEY_V2 = 'axis_gym_state_v2';
  const STORAGE_KEY_V1 = 'axis_gym_state_v1';
  const SCHEMA_VERSION = 2;

  function createEmptyNewUserState() {
    return {
      version: SCHEMA_VERSION,
      onboardingCompleted: false,
      userName: '',
      stepGoal: 8000,
      customActivities: [],
      routine: [],
      history: [],
      dailyLogs: {},
      drafts: {},
      ui: {
        activeTab: 'train',
        activeDayId: null,
        selectedDateKey: GymApp.utils.toDateKey(),
        calendarMode: 'week',
        progressPeriod: 'week',
        selectedExerciseId: null,
        editingRoutine: false,
        editorDayId: null
      },
      prefs: {
        autoStartRest: true,
        soundEnabled: true,
        keepScreenAwake: true
      },
      meta: {
        lastBackupAt: null
      }
    };
  }

  function normalizeRoutineV2(routine) {
    if (!Array.isArray(routine)) return [];
    return routine.map((day, idx) => {
      const cleanDay = Object.assign({}, day);
      cleanDay.id = cleanDay.id || GymApp.utils.uid('day');
      cleanDay.title = cleanDay.title || cleanDay.shortLabel || `Día ${idx + 1}`;
      cleanDay.shortLabel = cleanDay.shortLabel || cleanDay.title;
      cleanDay.dow = cleanDay.dow || `D${idx + 1}`;
      const exList = Array.isArray(cleanDay.exercises) ? cleanDay.exercises : [];
      cleanDay.exercises = exList.map((ex) => {
        const cleanEx = Object.assign({}, ex);
        cleanEx.id = cleanEx.id || GymApp.utils.uid('ex');
        cleanEx.type = cleanEx.type || 'strength';
        if (cleanEx.type !== 'activity') {
          cleanEx.muscleGroup = GymApp.inferMuscleGroup(cleanEx);
          cleanEx.sets = Math.max(1, parseInt(cleanEx.sets, 10) || 3);
          cleanEx.repMin = Math.max(1, parseInt(cleanEx.repMin, 10) || (cleanEx.type === 'time' ? 30 : 8));
          cleanEx.repMax = Math.max(cleanEx.repMin, parseInt(cleanEx.repMax, 10) || (cleanEx.type === 'time' ? 45 : 12));
          cleanEx.restSec = Math.max(15, parseInt(cleanEx.restSec, 10) || 90);
          cleanEx.unit = cleanEx.type === 'time' ? 's' : cleanEx.unit || 'kg';
          cleanEx.incrementKg = cleanEx.incrementKg || (cleanEx.unit === 'kg/lado' ? 1.25 : 2.5);
        }
        return cleanEx;
      });
      return cleanDay;
    });
  }

  function applyV1RoutinePatches(routine) {
    if (!Array.isArray(routine)) return [];
    return routine.map((day) => {
      const d = Object.assign({}, day);
      if (d.id === 'sat' && Array.isArray(d.exercises)) {
        d.exercises = d.exercises.filter((ex) => ex.id !== 'sat_pool_opt');
      }
      d.exercises = (d.exercises || []).map((ex) => {
        const c = Object.assign({}, ex);
        if (c.id === 'wed_lat_raise' || c.id === 'sat_lat_raise') {
          c.exerciseKey = c.exerciseKey || 'lat_raise_cable_uni';
          if (!Array.isArray(c.weightSteps)) c.weightSteps = [5, 7.5, 9, 11.5, 14];
        }
        if (c.id === 'wed_tri_vbar' || c.id === 'sat_tri_vbar') {
          c.exerciseKey = c.exerciseKey || 'tri_vbar_cable';
        }
        if (d.id === 'sat' && c.id === 'sat_low_to_high_fly') {
          return {
            id: 'sat_incline_db_fly',
            type: 'strength',
            name: 'Aperturas con mancuernas en banco inclinado (30°)',
            muscleGroup: 'Pecho',
            sets: 3,
            repMin: 12,
            repMax: 15,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'dumbbell',
            incrementKg: 2.5
          };
        }
        if (d.id === 'sat' && c.id === 'sat_tri_ext') {
          return {
            id: 'sat_tri_vbar',
            exerciseKey: 'tri_vbar_cable',
            type: 'strength',
            name: 'Extensión de tríceps en polea (agarre V)',
            muscleGroup: 'Tríceps',
            sets: 3,
            repMin: 10,
            repMax: 12,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: 'Ref. miércoles: 45 kg',
            targetWeight: 45,
            unit: 'kg',
            equipment: 'cable',
            incrementKg: 2.5
          };
        }
        if (d.id === 'thu' && (c.id === 'thu_rev_lunge' || /zancada.*mancuerna|b[uú]lgara ligera/i.test(c.name || ''))) {
          return {
            id: 'thu_leg_ext',
            type: 'strength',
            name: 'Extensión de cuádriceps en máquina',
            muscleGroup: 'Pierna',
            sets: 3,
            repMin: 12,
            repMax: 15,
            repSuffix: '',
            restSec: 90,
            initialLastRecord: '',
            targetWeight: null,
            unit: 'kg',
            equipment: 'machine',
            incrementKg: 2.5
          };
        }
        return c;
      });
      return d;
    });
  }

  /**
   * Migra de forma segura cualquier estado v1 (localStorage o backup JSON v1)
   * al esquema v2 conservando rutina, historial, pesos objetivo y actividades.
   */
  function migrateV1ToV2(rawV1) {
    const base = createEmptyNewUserState();
    const routine = normalizeRoutineV2(applyV1RoutinePatches(rawV1.routine || []));

    // Actividades personalizadas migradas desde v1 (Piscina y Pádel)
    const customActivities = [
      { id: 'act_pool', name: 'Piscina' },
      { id: 'act_padel', name: 'Pádel' }
    ];

    // Migrar dailyLogs de v1 (pool/padel booleanos -> activities map)
    const dailyLogs = {};
    const rawLogs = rawV1.dailyLogs && typeof rawV1.dailyLogs === 'object' ? rawV1.dailyLogs : {};
    Object.keys(rawLogs).forEach((dateKey) => {
      const old = rawLogs[dateKey] || {};
      const activities = Object.assign({}, old.activities || {});
      if (old.pool) activities.act_pool = true;
      if (old.padel) activities.act_padel = true;
      dailyLogs[dateKey] = {
        steps: Number.isFinite(old.steps) ? old.steps : 0,
        bodyWeight: old.bodyWeight !== undefined ? old.bodyWeight : null,
        activities
      };
    });

    // Asegurar muscleGroup en historial previo para el gráfico por zona muscular
    const exLookup = {};
    routine.forEach((d) => {
      (d.exercises || []).forEach((ex) => {
        exLookup[ex.id] = ex;
      });
    });
    const history = (Array.isArray(rawV1.history) ? rawV1.history : []).map((ses) => {
      const cleanSes = Object.assign({}, ses);
      cleanSes.exercises = (ses.exercises || []).map((ex) => {
        const def = exLookup[ex.exerciseId];
        return Object.assign({}, ex, {
          muscleGroup: ex.muscleGroup || (def ? def.muscleGroup : GymApp.inferMuscleGroup(ex))
        });
      });
      return cleanSes;
    });

    const stepGoal =
      rawV1.prefs && rawV1.prefs.defaultStepMode === 'vacation' ? 10000 : 8000;

    const firstDayId = routine.length ? routine[0].id : null;
    const activeDayId =
      rawV1.ui && rawV1.ui.activeDayId && routine.some((d) => d.id === rawV1.ui.activeDayId)
        ? rawV1.ui.activeDayId
        : firstDayId;

    return {
      version: SCHEMA_VERSION,
      onboardingCompleted: true,
      userName:
        typeof rawV1.userName === 'string' && rawV1.userName.trim()
          ? rawV1.userName.trim()
          : 'Adrián',
      stepGoal,
      customActivities,
      routine,
      history,
      dailyLogs,
      drafts: rawV1.drafts && typeof rawV1.drafts === 'object' ? rawV1.drafts : {},
      ui: Object.assign({}, base.ui, rawV1.ui || {}, {
        activeDayId,
        editingRoutine: false,
        editorDayId: firstDayId
      }),
      prefs: Object.assign({}, base.prefs, {
        autoStartRest: rawV1.prefs ? rawV1.prefs.autoStartRest !== false : true,
        soundEnabled: rawV1.prefs ? rawV1.prefs.soundEnabled !== false : true,
        keepScreenAwake: rawV1.prefs ? rawV1.prefs.keepScreenAwake !== false : true
      }),
      meta: Object.assign({}, base.meta, rawV1.meta || {})
    };
  }

  function normalizeV2State(raw) {
    if (!raw || typeof raw !== 'object') return createEmptyNewUserState();
    // Si viene de esquema v1 (version !== 2 o sin customActivities y con rutina v1), migrar
    if ((raw.version && raw.version < 2) || (!Array.isArray(raw.customActivities) && raw.onboardingCompleted === undefined)) {
      return migrateV1ToV2(raw);
    }

    const base = createEmptyNewUserState();
    const routine = normalizeRoutineV2(applyV1RoutinePatches(raw.routine || []));
    const drafts = raw.drafts && typeof raw.drafts === 'object' ? Object.assign({}, raw.drafts) : {};
    if (drafts.thu && drafts.thu.exercises && drafts.thu.exercises.thu_rev_lunge) {
      delete drafts.thu.exercises.thu_rev_lunge;
    }
    const customActivities = Array.isArray(raw.customActivities)
      ? raw.customActivities.filter((a) => a && a.id && a.name)
      : [];

    const firstDayId = routine.length ? routine[0].id : null;
    const activeDayId =
      raw.ui && raw.ui.activeDayId && routine.some((d) => d.id === raw.ui.activeDayId)
        ? raw.ui.activeDayId
        : firstDayId;

    return {
      version: SCHEMA_VERSION,
      onboardingCompleted: Boolean(raw.onboardingCompleted),
      userName: typeof raw.userName === 'string' ? raw.userName : '',
      stepGoal: Math.max(1000, parseInt(raw.stepGoal, 10) || 8000),
      customActivities,
      routine,
      history: Array.isArray(raw.history) ? raw.history : [],
      dailyLogs: raw.dailyLogs && typeof raw.dailyLogs === 'object' ? raw.dailyLogs : {},
      drafts,
      ui: Object.assign({}, base.ui, raw.ui || {}, {
        activeDayId,
        editingRoutine: Boolean(raw.ui && raw.ui.editingRoutine),
        editorDayId:
          raw.ui && raw.ui.editorDayId && routine.some((d) => d.id === raw.ui.editorDayId)
            ? raw.ui.editorDayId
            : firstDayId
      }),
      prefs: Object.assign({}, base.prefs, raw.prefs || {}),
      meta: Object.assign({}, base.meta, raw.meta || {})
    };
  }

  GymApp.storage = {
    KEY: STORAGE_KEY_V2,
    KEY_V1: STORAGE_KEY_V1,

    createEmptyNewUserState,
    migrateV1ToV2,

    load() {
      try {
        const v2Text = window.localStorage.getItem(STORAGE_KEY_V2);
        if (v2Text) {
          const normalized = normalizeV2State(JSON.parse(v2Text));
          if (JSON.stringify(normalized) !== v2Text) {
            this.save(normalized);
          }
          return normalized;
        }

        // Migración automática silenciosa desde v1 si existían datos previos
        const v1Text = window.localStorage.getItem(STORAGE_KEY_V1);
        if (v1Text) {
          const migrated = migrateV1ToV2(JSON.parse(v1Text));
          this.save(migrated);
          return migrated;
        }

        // Usuario completamente nuevo -> mostrar pantalla de bienvenida (onboarding)
        return createEmptyNewUserState();
      } catch (err) {
        console.error('Error leyendo localStorage:', err);
        return createEmptyNewUserState();
      }
    },

    save(state) {
      try {
        window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(state));
        return true;
      } catch (err) {
        console.error('Error guardando localStorage:', err);
        return false;
      }
    },

    resetAll() {
      const fresh = createEmptyNewUserState();
      try {
        window.localStorage.removeItem(STORAGE_KEY_V2);
        window.localStorage.removeItem(STORAGE_KEY_V1);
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
      a.download = `axis-backup-${GymApp.utils.toDateKey()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    validateAndParseImport(jsonText) {
      const parsed = JSON.parse(jsonText);
      const isWrapped = parsed && parsed.data && typeof parsed.data === 'object';
      const candidate = isWrapped ? parsed.data : parsed;
      const declaredVersion = (parsed && parsed.version) || (candidate && candidate.version) || 1;

      if (!candidate || !Array.isArray(candidate.routine)) {
        throw new Error('Formato de copia inválido.');
      }
      if (candidate.history && !Array.isArray(candidate.history)) {
        throw new Error('Historial corrupto en la copia.');
      }

      if (declaredVersion < 2 || !Array.isArray(candidate.customActivities)) {
        return migrateV1ToV2(candidate);
      }

      const restored = normalizeV2State(candidate);
      restored.onboardingCompleted = true;
      restored.ui.editingRoutine = false;
      return restored;
    }
  };
})();
