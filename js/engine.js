/* ==========================================================================
   js/engine.js — Motor 100% determinista de diagnóstico y progresión (sin IA)
   Incluye:
     - Reglas: SUBIR PESO (con saltos reales de rack/mancuerna), FATIGA,
       ESTANCAMIENTO (con soporte cross-day por media de reps/serie) y PROGRESO.
     - e1RM (Epley): peso × (1 + reps/30) para medir fuerza real.
     - Vínculo entre ejercicios repetidos en distintos días (exerciseKey).
     - Panel "Dónde mejorar" y generador de resumen en texto plano.
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  function roundStep(val) {
    return Math.round(val * 100) / 100;
  }

  function calcEpley1RM(weight, reps) {
    if (!weight || weight <= 0 || !reps || reps <= 0) return 0;
    if (reps === 1) return roundStep(weight);
    return roundStep(weight * (1 + reps / 30));
  }

  function getTrackKey(exDef) {
    return (exDef && (exDef.exerciseKey || exDef.id)) || '';
  }

  function entryMatchesExercise(entry, exDef, includeLinked) {
    if (!entry || !exDef) return false;
    if (entry.exerciseId === exDef.id) return true;
    if (includeLinked && exDef.exerciseKey) {
      if (entry.exerciseKey && entry.exerciseKey === exDef.exerciseKey) return true;
      // Fallback for legacy history entries of lat_raise before exerciseKey existed
      if (
        exDef.exerciseKey === 'lat_raise_cable_uni' &&
        (entry.exerciseId === 'wed_lat_raise' || entry.exerciseId === 'sat_lat_raise')
      ) {
        return true;
      }
      if (
        exDef.exerciseKey === 'tri_vbar_cable' &&
        (entry.exerciseId === 'wed_tri_vbar' || entry.exerciseId === 'sat_tri_vbar')
      ) {
        return true;
      }
    }
    return false;
  }

  function summarizeStrengthEntry(entry) {
    const doneSets = (entry.sets || []).filter(
      (s) => s.done && s.reps !== null && Number.isFinite(s.reps) && s.reps >= 0
    );
    if (!doneSets.length) return null;

    const weights = doneSets.map((s) => (s.weight !== null && Number.isFinite(s.weight) ? s.weight : null));
    const validWeights = weights.filter((w) => w !== null && w > 0);
    const allHaveWeight = validWeights.length === doneSets.length;
    const isFixedWeight =
      allHaveWeight && validWeights.every((w) => Math.abs(w - validWeights[0]) < 0.001);

    const workingWeight = weights[0] !== null ? weights[0] : (validWeights[0] || 0);
    const maxWeight = validWeights.length ? Math.max(...validWeights) : 0;
    const avgWeight = validWeights.length
      ? validWeights.reduce((a, b) => a + b, 0) / validWeights.length
      : 0;
    const totalReps = doneSets.reduce((a, s) => a + s.reps, 0);
    const avgReps = totalReps / doneSets.length;
    const volume = doneSets.reduce((a, s) => a + (s.weight || 0) * s.reps, 0);
    const bestE1RM = doneSets.reduce(
      (best, s) => Math.max(best, calcEpley1RM(s.weight || 0, s.reps || 0)),
      0
    );

    return {
      doneSets,
      setCount: doneSets.length,
      allHaveWeight,
      isFixedWeight,
      workingWeight,
      maxWeight,
      avgWeight,
      totalReps,
      avgReps,
      volume,
      bestE1RM
    };
  }

  function sameWeightProfile(a, b) {
    if (!a || !b) return false;
    return (
      Math.abs(a.workingWeight - b.workingWeight) < 0.001 &&
      Math.abs(a.avgWeight - b.avgWeight) < 0.001
    );
  }

  function hasStalledAgainst(curr, prev) {
    if (!sameWeightProfile(curr, prev)) return false;
    // Si tienen distinto número de series (ej. Mié 4 series vs Sáb 3 series), compara media de reps/serie
    if (curr.setCount !== prev.setCount) {
      return curr.avgReps <= prev.avgReps + 0.001;
    }
    return curr.totalReps <= prev.totalReps;
  }

  function evaluateStrength(exDef, currentEntry, previousEntries) {
    const U = GymApp.utils;
    const curr = summarizeStrengthEntry(currentEntry);
    if (!curr) return null;

    const prevSummaries = (previousEntries || [])
      .map(summarizeStrengthEntry)
      .filter(Boolean);
    const prev = prevSummaries.length ? prevSummaries[prevSummaries.length - 1] : null;

    const plannedSets = exDef.sets || 3;
    const repMin = exDef.repMin || 8;
    const repMax = exDef.repMax || 12;
    const unit = exDef.unit || 'kg';

    const repsText = curr.doneSets.map((s) => s.reps).join('-');
    const effort = currentEntry.effort || null; // 'easy' | 'just_right' | 'limit' | null
    const hitAllTop =
      curr.doneSets.length >= plannedSets &&
      curr.isFixedWeight &&
      curr.doneSets.every((s) => s.reps >= repMax);

    const anyBelowMin = curr.doneSets.some((s) => s.reps < repMin);
    const repDrop =
      curr.doneSets.length >= 2
        ? curr.doneSets[0].reps - curr.doneSets[curr.doneSets.length - 1].reps
        : 0;
    const fatigueTriggered = effort === 'limit' || anyBelowMin || repDrop > 3;

    // 1. ALERTA DE FATIGA / ESFUERZO AL LÍMITE (nunca subir peso si marcó "Al límite" o cayó del mínimo)
    if (fatigueTriggered) {
      const reasons = [];
      if (effort === 'limit') reasons.push('esfuerzo al límite');
      if (anyBelowMin) reasons.push(`serie < ${repMin} reps`);
      if (repDrop > 3) reasons.push(`caída de ${repDrop} reps`);
      return {
        status: 'fatigue',
        badge: 'FATIGA / CARGA',
        shortAction: `Mantener ${U.formatWeight(curr.workingWeight, unit)}`,
        message: `Mantén peso y controla fatiga/descanso (${reasons.join(' · ')}).`,
        recommendedWeight: curr.workingWeight || exDef.targetWeight,
        metrics: curr
      };
    }

    // 2. SUBIR PESO: llega al tope de reps con esfuerzo Sobrado / Justo (o sin marcar)
    if (hitAllTop) {
      const stepInfo = U.getNextWeightStep(curr.workingWeight, exDef);
      const nextWeight = stepInfo.nextWeight;
      let incLabel;
      if (stepInfo.fromRack) {
        incLabel = `+${U.formatNum(stepInfo.delta)} ${unit}`;
      } else if (unit === 'kg/lado') {
        incLabel = `+${U.formatNum(stepInfo.delta * 2)} kg total`;
      } else {
        incLabel = `+${U.formatNum(stepInfo.delta)} ${unit}`;
      }
      return {
        status: 'increase',
        badge: 'SUBIR PESO',
        shortAction: `Subir a ${U.formatWeight(nextWeight, unit)}`,
        message: `Tope completado (${repsText}). Sube ${incLabel} → ${U.formatWeight(nextWeight, unit)}.`,
        recommendedWeight: nextWeight,
        metrics: curr
      };
    }

    // 3. AVISO DE ESTANCAMIENTO (>= 2 sesiones seguidas mismo peso y <= reps)
    if (prev && hasStalledAgainst(curr, prev)) {
      let streak = 2;
      for (let i = prevSummaries.length - 1; i >= 1; i--) {
        if (hasStalledAgainst(prevSummaries[i], prevSummaries[i - 1])) {
          streak += 1;
        } else {
          break;
        }
      }
      return {
        status: 'stall',
        badge: `ESTANCADO · ${streak} SES.`,
        shortAction: `Revisar carga (${U.formatWeight(curr.workingWeight, unit)})`,
        message: `Estancado ${streak} sesiones: revisa descanso, técnica/RIR o haz microdescarga.`,
        recommendedWeight: curr.workingWeight || exDef.targetWeight,
        metrics: curr
      };
    }

    // 4. PROGRESANDO BIEN (MANTENER PESO)
    let progressMsg;
    if (prev && curr.workingWeight > prev.workingWeight + 0.001) {
      progressMsg = `Subida de peso asimilada dentro de rango (${repsText}). Mantén ${U.formatWeight(curr.workingWeight, unit)} y progresa reps.`;
    } else if (prev && sameWeightProfile(curr, prev)) {
      if (curr.setCount !== prev.setCount) {
        const diffAvg = curr.avgReps - prev.avgReps;
        progressMsg = `+${U.formatNum(diffAvg, 1)} reps/serie con ${U.formatWeight(curr.workingWeight, unit)}. Mantén peso hacia ${plannedSets}×${repMax}.`;
      } else {
        const diff = curr.totalReps - prev.totalReps;
        progressMsg = `+${diff} ${diff === 1 ? 'rep' : 'reps'} totales con ${U.formatWeight(curr.workingWeight, unit)}. Mantén peso hasta completar ${plannedSets}×${repMax}.`;
      }
    } else if (curr.doneSets.length < plannedSets) {
      progressMsg = `Registradas ${curr.doneSets.length}/${plannedSets} series en rango (${repsText}). Mantén ${U.formatWeight(curr.workingWeight, unit)}.`;
    } else {
      progressMsg = `Progresando bien (${repsText} con ${U.formatWeight(curr.workingWeight, unit)}). Mantén peso y suma reps hacia ${repMax}.`;
    }

    return {
      status: 'progress',
      badge: 'PROGRESANDO',
      shortAction: `Mantener ${U.formatWeight(curr.workingWeight, unit)}`,
      message: progressMsg,
      recommendedWeight: curr.workingWeight || exDef.targetWeight,
      metrics: curr
    };
  }

  function evaluateTimed(exDef, currentEntry, previousEntries) {
    const doneSets = (currentEntry.sets || []).filter(
      (s) => s.done && s.reps !== null && Number.isFinite(s.reps) && s.reps > 0
    );
    if (!doneSets.length) return null;

    const plannedSets = exDef.sets || 3;
    const minSec = exDef.repMin || 30;
    const maxSec = exDef.repMax || 45;
    const totalSec = doneSets.reduce((a, s) => a + s.reps, 0);
    const maxVal = Math.max(...doneSets.map((s) => s.reps));
    const secText = doneSets.map((s) => `${s.reps}s`).join('-');

    const prevTotals = (previousEntries || [])
      .map((e) => (e.sets || []).filter((s) => s.done && s.reps > 0).reduce((a, s) => a + s.reps, 0))
      .filter((t) => t > 0);
    const prevTotal = prevTotals.length ? prevTotals[prevTotals.length - 1] : null;

    const effort = currentEntry.effort || null;
    const anyBelow = doneSets.some((s) => s.reps < minSec);
    const drop = doneSets.length >= 2 ? doneSets[0].reps - doneSets[doneSets.length - 1].reps : 0;
    if (effort === 'limit' || anyBelow || drop > 10) {
      return {
        status: 'fatigue',
        badge: 'FATIGA / CORE',
        shortAction: 'Respetar descanso',
        message: 'Esfuerzo al límite o fatiga: mantén técnica estricta y respeta el descanso.',
        recommendedWeight: null,
        metrics: { totalReps: totalSec, maxWeight: maxVal, volume: totalSec, bestE1RM: maxVal, doneSets }
      };
    }

    if (doneSets.length >= plannedSets && doneSets.every((s) => s.reps >= maxSec)) {
      return {
        status: 'increase',
        badge: 'SUBIR NIVEL',
        shortAction: 'Aumentar tensión o +5s',
        message: `Tope completado (${secText}). Aumenta tensión o sube +5 s.`,
        recommendedWeight: null,
        metrics: { totalReps: totalSec, maxWeight: maxVal, volume: totalSec, bestE1RM: maxVal, doneSets }
      };
    }

    if (prevTotal !== null && totalSec <= prevTotal) {
      return {
        status: 'stall',
        badge: 'ESTANCADO',
        shortAction: 'Revisar técnica',
        message: 'Estancado 2 sesiones: revisa descanso, retroversión pélvica o respiración.',
        recommendedWeight: null,
        metrics: { totalReps: totalSec, maxWeight: maxVal, volume: totalSec, bestE1RM: maxVal, doneSets }
      };
    }

    return {
      status: 'progress',
      badge: 'PROGRESANDO',
      shortAction: 'Mantener progresión',
      message: `Buena ejecución (${secText}). Mantén técnica RKC hasta completar ${plannedSets}×${maxSec}s.`,
      recommendedWeight: null,
      metrics: { totalReps: totalSec, maxWeight: maxVal, volume: totalSec, bestE1RM: maxVal, doneSets }
    };
  }

  function formatSetsCompact(entry, exDef) {
    const U = GymApp.utils;
    const done = (entry.sets || []).filter((s) => s.done);
    if (!done.length) return 'Sin series';
    if (exDef && exDef.type === 'time') {
      return done.map((s) => `${s.reps || 0}s`).join(' · ');
    }
    const unit = (exDef && exDef.unit) || 'kg';
    const allSameWeight =
      done.every((s) => s.weight !== null && Math.abs(s.weight - done[0].weight) < 0.001);
    if (allSameWeight && done[0].weight !== null) {
      return `${U.formatWeight(done[0].weight, unit)} × [${done.map((s) => s.reps || 0).join('-')}]`;
    }
    return done
      .map((s) => `${U.formatNum(s.weight || 0)}${unit === 'kg/lado' ? '/l' : ''}×${s.reps || 0}`)
      .join(', ');
  }

  GymApp.engine = {
    calcEpley1RM,
    getTrackKey,
    formatSetsCompact,

    evaluateExercise(exDef, currentEntry, previousEntries) {
      if (!exDef || !currentEntry) return null;
      if (exDef.type === 'activity') return null;
      if (exDef.type === 'time') return evaluateTimed(exDef, currentEntry, previousEntries);
      return evaluateStrength(exDef, currentEntry, previousEntries);
    },

    /**
     * Historial y recomendación vigente de un ejercicio (vinculando exerciseKey
     * cuando comparte movimiento entre días, p. ej. Elevaciones laterales Mié ↔ Sáb).
     */
    getExerciseState(exDef, history, opts = {}) {
      const includeLinked = opts.includeLinked !== false;
      const sorted = [...(history || [])].sort((a, b) => a.timestamp - b.timestamp);
      const entries = [];

      for (const session of sorted) {
        const found = (session.exercises || []).find((e) =>
          entryMatchesExercise(e, exDef, includeLinked)
        );
        if (found) {
          const hasDone = (found.sets || []).some((s) => s.done && s.reps !== null);
          if (hasDone) {
            entries.push({
              dateKey: session.dateKey,
              dayDow: session.dayDow,
              timestamp: session.timestamp,
              sessionId: session.id,
              isFromOtherDay: found.exerciseId !== exDef.id,
              entry: found
            });
          }
        }
      }

      if (!entries.length) {
        return {
          hasHistory: false,
          sessionsCount: 0,
          evaluation: {
            status: 'neutral',
            badge: exDef.targetWeight !== null ? 'OBJETIVO BASE' : 'PENDIENTE',
            message: null,
            recommendedWeight: exDef.targetWeight
          },
          lastRecordText: exDef.initialLastRecord || 'Sin registro previo',
          lastSets: [],
          recommendedWeight: exDef.targetWeight,
          prWeight: null,
          prE1RM: null,
          series: []
        };
      }

      const prevEntries = entries.slice(0, -1).map((x) => x.entry);
      const latest = entries[entries.length - 1];
      // Si el último registro vino de otro día vinculado, respetamos la evaluación guardada de esa sesión para no exigir 4 series a una sesión de 3 (ni viceversa)
      const evalDef =
        latest.isFromOtherDay && latest.entry.plannedSets
          ? Object.assign({}, exDef, { sets: latest.entry.plannedSets })
          : exDef;
      const evaluation = this.evaluateExercise(evalDef, latest.entry, prevEntries);

      const series = entries.map((item) => {
        const done = (item.entry.sets || []).filter((s) => s.done && s.reps !== null);
        const maxWeight =
          exDef.type === 'time'
            ? Math.max(...done.map((s) => s.reps || 0), 0)
            : Math.max(...done.map((s) => s.weight || 0), 0);
        const totalReps = done.reduce((a, s) => a + (s.reps || 0), 0);
        const volume =
          exDef.type === 'time'
            ? totalReps
            : done.reduce((a, s) => a + (s.weight || 0) * (s.reps || 0), 0);
        const e1rm =
          exDef.type === 'time'
            ? maxWeight
            : done.reduce((best, s) => Math.max(best, calcEpley1RM(s.weight || 0, s.reps || 0)), 0);
        return {
          dateKey: item.dateKey,
          dayDow: item.dayDow,
          sessionId: item.sessionId,
          maxWeight,
          e1rm,
          volume: roundStep(volume),
          totalReps,
          setsLabel: `${item.dayDow ? item.dayDow + ' · ' : ''}${formatSetsCompact(item.entry, exDef)}`
        };
      });

      const prWeight = series.reduce((m, p) => Math.max(m, p.maxWeight), 0);
      const prE1RM = series.reduce((m, p) => Math.max(m, p.e1rm), 0);
      const lastDoneSets = (latest.entry.sets || [])
        .filter((s) => s.done && s.reps !== null)
        .map((s) => ({ weight: s.weight, reps: s.reps }));

      const originTag = latest.isFromOtherDay && latest.dayDow ? ` · ${latest.dayDow}` : '';

      return {
        hasHistory: true,
        sessionsCount: entries.length,
        lastDateKey: latest.dateKey,
        lastRecordText: `${formatSetsCompact(latest.entry, exDef)} (${GymApp.utils.formatDateCompact(latest.dateKey)}${originTag})`,
        lastSets: lastDoneSets,
        linkedFromOtherDay: latest.isFromOtherDay,
        recommendedWeight:
          evaluation && evaluation.recommendedWeight !== null && evaluation.recommendedWeight !== undefined
            ? evaluation.recommendedWeight
            : exDef.targetWeight,
        evaluation,
        prWeight,
        prE1RM,
        series
      };
    },

    /**
     * Genera el tablero accionable "Dónde mejorar" agrupando ejercicios únicos:
     * - readyToIncrease (subir peso ahora)
     * - needsAttention (fatiga o estancamiento)
     * - pendingCalibration (sin peso base ni historial)
     */
    getActionDashboard(routine, history) {
      const seenKeys = new Set();
      const readyToIncrease = [];
      const needsAttention = [];
      const pendingCalibration = [];

      (routine || []).forEach((day) => {
        (day.exercises || []).forEach((ex) => {
          if (ex.type === 'activity') return;
          const tKey = getTrackKey(ex);
          if (seenKeys.has(tKey)) return;
          seenKeys.add(tKey);

          const st = this.getExerciseState(ex, history, { includeLinked: true });
          const ev = st.evaluation;
          if (!st.hasHistory) {
            if (ex.type === 'strength' && (ex.targetWeight === null || ex.targetWeight === undefined)) {
              pendingCalibration.push({
                exId: ex.id,
                dayDow: day.dow,
                dayLabel: day.shortLabel,
                name: ex.name
              });
            }
            return;
          }

          if (ev && ev.status === 'increase') {
            readyToIncrease.push({
              exId: ex.id,
              dayDow: day.dow,
              name: ex.name,
              shortAction: ev.shortAction,
              recommendedWeight: ev.recommendedWeight,
              unit: ex.unit || 'kg'
            });
          } else if (ev && (ev.status === 'fatigue' || ev.status === 'stall')) {
            needsAttention.push({
              exId: ex.id,
              dayDow: day.dow,
              name: ex.name,
              status: ev.status,
              badge: ev.badge,
              message: ev.message
            });
          }
        });
      });

      return { readyToIncrease, needsAttention, pendingCalibration };
    },

    /**
     * Finaliza una sesión y devuelve el registro listo para historial +
     * lista de ejercicios pendientes calibrados automáticamente.
     */
    buildSessionRecord(dayDef, draft, history) {
      const priorSorted = [...(history || [])].sort((a, b) => a.timestamp - b.timestamp);
      const priorSameDay = priorSorted.filter((s) => s.dayId === dayDef.id);
      const lastSameDay = priorSameDay.length ? priorSameDay[priorSameDay.length - 1] : null;

      let totalVolume = 0;
      let completedSetsTotal = 0;
      const recordedExercises = [];
      const readyToIncrease = [];
      const alerts = [];
      const activities = [];
      const calibrated = [];

      for (const exDef of dayDef.exercises) {
        if (exDef.type === 'activity') {
          const actDraft = (draft.activities && draft.activities[exDef.id]) || {};
          if (actDraft.done) {
            activities.push({
              exerciseId: exDef.id,
              activityType: exDef.activityType,
              name: exDef.name,
              done: true,
              minutes: actDraft.minutes || null,
              meters: actDraft.meters || null,
              energy: actDraft.energy || null,
              note: (actDraft.note || '').trim()
            });
          }
          continue;
        }

        const setsDraft = (draft.exercises && draft.exercises[exDef.id]) || [];
        const cleanSets = setsDraft.map((s) => ({
          weight: s.weight !== null && s.weight !== undefined && s.weight !== '' ? Number(s.weight) : null,
          reps: s.reps !== null && s.reps !== undefined && s.reps !== '' ? Number(s.reps) : null,
          done: Boolean(s.done)
        }));

        const doneSets = cleanSets.filter((s) => s.done && s.reps !== null);
        if (!doneSets.length) continue;

        completedSetsTotal += doneSets.length;
        const exVolume =
          exDef.type === 'time'
            ? 0
            : doneSets.reduce((acc, s) => acc + (s.weight || 0) * (s.reps || 0), 0);
        totalVolume += exVolume;

        const prevEntries = priorSorted
          .map((s) => (s.exercises || []).find((e) => entryMatchesExercise(e, exDef, true)))
          .filter((e) => e && (e.sets || []).some((s) => s.done && s.reps !== null));

        const effortVal = (draft.efforts && draft.efforts[exDef.id]) || null;

        const entry = {
          exerciseId: exDef.id,
          exerciseKey: exDef.exerciseKey || null,
          muscleGroup: exDef.muscleGroup || GymApp.inferMuscleGroup(exDef),
          plannedSets: exDef.sets || 3,
          name: exDef.name,
          type: exDef.type,
          unit: exDef.unit || 'kg',
          effort: effortVal,
          sets: cleanSets,
          volume: roundStep(exVolume)
        };

        const evaluation = this.evaluateExercise(exDef, entry, prevEntries);
        entry.evaluation = evaluation
          ? {
              status: evaluation.status,
              badge: evaluation.badge,
              shortAction: evaluation.shortAction,
              message: evaluation.message,
              recommendedWeight: evaluation.recommendedWeight
            }
          : null;

        // Calibración automática para ejercicios que estaban en "Pendiente"
        if (
          exDef.type === 'strength' &&
          (exDef.targetWeight === null || exDef.targetWeight === undefined) &&
          evaluation &&
          evaluation.recommendedWeight !== null &&
          evaluation.recommendedWeight > 0
        ) {
          calibrated.push({
            exerciseId: exDef.id,
            name: exDef.name,
            weight: evaluation.recommendedWeight,
            unit: exDef.unit || 'kg'
          });
        }

        recordedExercises.push(entry);

        if (evaluation && evaluation.status === 'increase') {
          readyToIncrease.push({
            name: exDef.name,
            unit: exDef.unit || 'kg',
            shortAction: evaluation.shortAction,
            recommendedWeight: evaluation.recommendedWeight,
            message: evaluation.message
          });
        } else if (evaluation && (evaluation.status === 'fatigue' || evaluation.status === 'stall')) {
          alerts.push({
            name: exDef.name,
            status: evaluation.status,
            badge: evaluation.badge,
            message: evaluation.message
          });
        }
      }

      totalVolume = roundStep(totalVolume);
      let volumeDeltaPct = null;
      if (lastSameDay && lastSameDay.totalVolume > 0 && totalVolume > 0) {
        volumeDeltaPct = roundStep(((totalVolume - lastSameDay.totalVolume) / lastSameDay.totalVolume) * 100);
      }

      const now = Date.now();
      const startedAt = draft.startedAt || now;
      const durationMin = Math.max(1, Math.round((now - startedAt) / 60000));

      return {
        id: GymApp.utils.uid('ses'),
        dayId: dayDef.id,
        dayDow: dayDef.dow,
        dayTitle: dayDef.title,
        dateKey: GymApp.utils.toDateKey(new Date(now)),
        timestamp: now,
        durationMin,
        totalVolume,
        previousVolume: lastSameDay ? lastSameDay.totalVolume : null,
        volumeDeltaPct,
        completedSetsTotal,
        exercises: recordedExercises,
        activities,
        readyToIncrease,
        alerts,
        calibrated
      };
    },

    /**
     * Genera resumen técnico en texto plano listo para pegar en Apple Notes.
     */
    formatSessionPlainText(record) {
      const U = GymApp.utils;
      const lines = [];
      lines.push(`AXIS // ${record.dayDow} · ${record.dayTitle} (${U.formatDateShort(record.dateKey)})`);
      const deltaTxt =
        record.volumeDeltaPct !== null && record.volumeDeltaPct !== undefined
          ? ` (${record.volumeDeltaPct > 0 ? '+' : ''}${U.formatNum(record.volumeDeltaPct, 1)}% vs última)`
          : '';
      lines.push(
        `Volumen: ${U.formatNum(record.totalVolume, 1)} kg${deltaTxt} · ${record.completedSetsTotal} series · ${record.durationMin} min`
      );
      lines.push('');
      (record.exercises || []).forEach((ex) => {
        const badge = ex.evaluation ? ` [${ex.evaluation.badge}]` : '';
        lines.push(`- ${ex.name}: ${formatSetsCompact(ex, ex)}${badge}`);
      });
      (record.activities || []).forEach((act) => {
        const meta = [
          act.minutes ? `${act.minutes} min` : null,
          act.meters ? `${act.meters} m` : null,
          act.energy ? `Energía ${act.energy}/5` : null,
          act.note ? `"${act.note}"` : null
        ]
          .filter(Boolean)
          .join(' · ');
        lines.push(`- ${act.name}: ${meta || 'Completado'}`);
      });
      if (record.readyToIncrease && record.readyToIncrease.length) {
        lines.push('');
        lines.push('Subir peso próxima sesión:');
        record.readyToIncrease.forEach((r) => {
          lines.push(`  * ${r.name} -> ${r.shortAction}`);
        });
      }
      return lines.join('\n');
    },

    /**
     * Estadísticas de periodo (Semana | Mes | Año) para el dashboard gráfico de PROGRESO:
     * - totalVolume, previousVolume, deltaPct
     * - bars: [{ label, value, active, isActivityOnly }]
     */
    getPeriodStats(history, period = 'week') {
      const U = GymApp.utils;
      const now = new Date();
      const todayKey = U.toDateKey(now);
      const list = history || [];

      if (period === 'week') {
        const mon = U.getWeekMonday(todayKey);
        const prevMon = new Date(mon);
        prevMon.setDate(mon.getDate() - 7);

        const labels = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
        const bars = [];
        let totalVolume = 0;
        let prevVolume = 0;
        const periodDurations = [];

        for (let i = 0; i < 7; i++) {
          const d = new Date(mon);
          d.setDate(mon.getDate() + i);
          const dk = U.toDateKey(d);
          const daySessions = list.filter((s) => s.dateKey === dk);
          const vol = daySessions.reduce((a, s) => a + (s.totalVolume || 0), 0);
          daySessions.forEach((s) => {
            if (s.durationMin > 0) periodDurations.push(s.durationMin);
          });
          totalVolume += vol;
          bars.push({
            label: labels[i],
            value: roundStep(vol),
            active: daySessions.length > 0,
            isActivityOnly: daySessions.length > 0 && vol === 0,
            isToday: dk === todayKey
          });

          const pd = new Date(prevMon);
          pd.setDate(prevMon.getDate() + i);
          const pdk = U.toDateKey(pd);
          prevVolume += list
            .filter((s) => s.dateKey === pdk)
            .reduce((a, s) => a + (s.totalVolume || 0), 0);
        }

        const deltaPct =
          prevVolume > 0 ? roundStep(((totalVolume - prevVolume) / prevVolume) * 100) : null;
        const avgDurationMin = periodDurations.length
          ? Math.round(periodDurations.reduce((a, b) => a + b, 0) / periodDurations.length)
          : null;
        return { totalVolume: roundStep(totalVolume), prevVolume: roundStep(prevVolume), deltaPct, avgDurationMin, bars };
      }

      if (period === 'month') {
        const y = now.getFullYear();
        const m = now.getMonth();
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const numWeeks = Math.ceil(daysInMonth / 7);
        const bars = [];
        let totalVolume = 0;
        const periodDurations = [];

        for (let w = 0; w < numWeeks; w++) {
          const startDay = w * 7 + 1;
          const endDay = Math.min(daysInMonth, (w + 1) * 7);
          let wVol = 0;
          let wCount = 0;
          for (let day = startDay; day <= endDay; day++) {
            const dk = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const daySessions = list.filter((s) => s.dateKey === dk);
            wCount += daySessions.length;
            wVol += daySessions.reduce((a, s) => a + (s.totalVolume || 0), 0);
            daySessions.forEach((s) => {
              if (s.durationMin > 0) periodDurations.push(s.durationMin);
            });
          }
          totalVolume += wVol;
          bars.push({
            label: `S${w + 1}`,
            value: roundStep(wVol),
            active: wCount > 0,
            isActivityOnly: wCount > 0 && wVol === 0
          });
        }

        const prevMonthDate = new Date(y, m - 1, 1);
        const py = prevMonthDate.getFullYear();
        const pm = String(prevMonthDate.getMonth() + 1).padStart(2, '0');
        const prevPrefix = `${py}-${pm}-`;
        const prevVolume = list
          .filter((s) => (s.dateKey || '').startsWith(prevPrefix))
          .reduce((a, s) => a + (s.totalVolume || 0), 0);
        const deltaPct =
          prevVolume > 0 ? roundStep(((totalVolume - prevVolume) / prevVolume) * 100) : null;
        const avgDurationMin = periodDurations.length
          ? Math.round(periodDurations.reduce((a, b) => a + b, 0) / periodDurations.length)
          : null;
        return { totalVolume: roundStep(totalVolume), prevVolume: roundStep(prevVolume), deltaPct, avgDurationMin, bars };
      }

      // year
      const y = now.getFullYear();
      const monthLetters = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
      const bars = [];
      let totalVolume = 0;
      const periodDurations = [];
      for (let m = 0; m < 12; m++) {
        const prefix = `${y}-${String(m + 1).padStart(2, '0')}-`;
        const mSessions = list.filter((s) => (s.dateKey || '').startsWith(prefix));
        const mVol = mSessions.reduce((a, s) => a + (s.totalVolume || 0), 0);
        mSessions.forEach((s) => {
          if (s.durationMin > 0) periodDurations.push(s.durationMin);
        });
        totalVolume += mVol;
        bars.push({
          label: monthLetters[m],
          value: roundStep(mVol),
          active: mSessions.length > 0,
          isActivityOnly: mSessions.length > 0 && mVol === 0,
          isToday: m === now.getMonth()
        });
      }
      const prevYearPrefix = `${y - 1}-`;
      const prevVolume = list
        .filter((s) => (s.dateKey || '').startsWith(prevYearPrefix))
        .reduce((a, s) => a + (s.totalVolume || 0), 0);
      const deltaPct =
        prevVolume > 0 ? roundStep(((totalVolume - prevVolume) / prevVolume) * 100) : null;
      const avgDurationMin = periodDurations.length
        ? Math.round(periodDurations.reduce((a, b) => a + b, 0) / periodDurations.length)
        : null;
      return { totalVolume: roundStep(totalVolume), prevVolume: roundStep(prevVolume), deltaPct, avgDurationMin, bars };
    },

    /**
     * Media de duración en minutos (por rutina concreta si hay historial, o general).
     */
    getAverageDuration(history, dayId = null) {
      const list = (history || []).filter((s) => s.durationMin && s.durationMin > 0);
      if (!list.length) return null;
      if (dayId) {
        const sameDay = list.filter((s) => s.dayId === dayId);
        if (sameDay.length) {
          return Math.round(sameDay.reduce((a, s) => a + s.durationMin, 0) / sameDay.length);
        }
      }
      return Math.round(list.reduce((a, s) => a + s.durationMin, 0) / list.length);
    },

    /**
     * Reto semanal (días únicos entrenados esta semana / 4) y racha en semanas consecutivas.
     */
    getWeeklyChallenge(history, goalDays = 4) {
      const U = GymApp.utils;
      const todayKey = U.toDateKey();
      const currMonday = U.getWeekMonday(todayKey);

      function countWeekDays(monDate) {
        const set = new Set();
        const startKey = U.toDateKey(monDate);
        const endDate = new Date(monDate);
        endDate.setDate(monDate.getDate() + 6);
        const endKey = U.toDateKey(endDate);
        (history || []).forEach((s) => {
          if (s.dateKey >= startKey && s.dateKey <= endKey) {
            set.add(s.dateKey);
          }
        });
        return set.size;
      }

      const thisWeekDays = countWeekDays(currMonday);
      let streakWeeks = 0;

      // Si esta semana ya cumplió la meta, cuenta desde esta semana; si no, cuenta desde la semana pasada
      let cursor = new Date(currMonday);
      if (thisWeekDays >= goalDays) {
        streakWeeks = 1;
        cursor.setDate(cursor.getDate() - 7);
      } else {
        cursor.setDate(cursor.getDate() - 7);
      }

      for (let i = 0; i < 52; i++) {
        if (countWeekDays(cursor) >= goalDays) {
          streakWeeks += 1;
          cursor.setDate(cursor.getDate() - 7);
        } else {
          break;
        }
      }

      return { thisWeekDays, goalDays, streakWeeks };
    },

    /**
     * Series completadas esta semana agrupadas por zona muscular.
     */
    getWeeklyMuscleSets(history, routine) {
      const U = GymApp.utils;
      const todayKey = U.toDateKey();
      const monKey = U.toDateKey(U.getWeekMonday(todayKey));
      const exMap = {};
      (routine || []).forEach((d) => {
        (d.exercises || []).forEach((ex) => {
          exMap[ex.id] = ex;
        });
      });

      const counts = {};
      (history || []).forEach((ses) => {
        if (!ses.dateKey || ses.dateKey < monKey) return;
        (ses.exercises || []).forEach((ex) => {
          const doneCount = (ex.sets || []).filter((s) => s.done && s.reps !== null).length;
          if (!doneCount) return;
          const def = exMap[ex.exerciseId];
          const mg = ex.muscleGroup || (def && def.muscleGroup) || GymApp.inferMuscleGroup(ex);
          counts[mg] = (counts[mg] || 0) + doneCount;
        });
      });

      return Object.keys(counts)
        .map((group) => ({ group, sets: counts[group] }))
        .sort((a, b) => b.sets - a.sets);
    }
  };
})();
