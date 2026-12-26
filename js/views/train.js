/* ==========================================================================
   js/views/train.js — Vista 1: ENTRENAR (v2.0)
   - Cronómetro de sesión automático al marcar el primer ✓ (Date.now()).
   - Barra de progreso fina (3px) bajo el título del día.
   - Check rápido adoptando peso objetivo/placeholder.
   - Registro rápido de esfuerzo (Sobrado · Justo · Al límite).
   - Auto-colapsado de ejercicios completados en fila compacta re-desplegable.
   - Resumen previo limpio (3 bloques + "Guardar sesión").
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  let activePlankTimer = null;
  let sessionClockInterval = null;
  const manualExpanded = {};

  function ensureDraft(state, dayDef) {
    if (!state.drafts[dayDef.id]) {
      state.drafts[dayDef.id] = {
        active: false,
        startedAt: null,
        exercises: {},
        efforts: {},
        activities: {}
      };
    }
    const draft = state.drafts[dayDef.id];
    draft.exercises = draft.exercises || {};
    draft.efforts = draft.efforts || {};
    draft.activities = draft.activities || {};

    dayDef.exercises.forEach((ex) => {
      if (ex.type === 'activity') {
        if (!draft.activities[ex.id]) {
          draft.activities[ex.id] = {
            done: false,
            minutes: ex.defaultMinutes || '',
            meters: '',
            energy: 3,
            note: ''
          };
        }
      } else {
        const planned = ex.sets || 3;
        const existing = draft.exercises[ex.id];
        if (!Array.isArray(existing) || existing.length !== planned) {
          const rows = [];
          for (let i = 0; i < planned; i++) {
            rows.push(existing && existing[i] ? existing[i] : { weight: '', reps: '', done: false });
          }
          draft.exercises[ex.id] = rows;
        }
      }
    });

    return draft;
  }

  function startSessionClockIfNeeded(draft) {
    if (!draft.startedAt) {
      draft.startedAt = Date.now();
      draft.active = true;
      if (GymApp.wakeLock) GymApp.wakeLock.sync();
    }
  }

  function getElapsedMinutes(startedAt) {
    if (!startedAt) return 0;
    return Math.max(0, Math.floor((Date.now() - startedAt) / 60000));
  }

  function formatHeaderCounter(draft, prog) {
    if (draft && draft.startedAt) {
      return `${getElapsedMinutes(draft.startedAt)} min · ${prog.done}/${prog.total}`;
    }
    return `${prog.done}/${prog.total}`;
  }

  function hasDayTrainedThisWeek(state, dayId) {
    const todayKey = GymApp.utils.toDateKey();
    const monday = GymApp.utils.getWeekMonday(todayKey);
    const monKey = GymApp.utils.toDateKey(monday);
    return (state.history || []).some((s) => s.dayId === dayId && s.dateKey >= monKey);
  }

  function getProgressStats(dayDef, draft) {
    let total = 0;
    let done = 0;
    dayDef.exercises.forEach((ex) => {
      if (ex.type === 'activity') {
        if (!ex.optional) {
          total += 1;
          if (draft.activities[ex.id] && draft.activities[ex.id].done) done += 1;
        }
      } else {
        const rows = draft.exercises[ex.id] || [];
        total += rows.length;
        done += rows.filter((r) => r.done).length;
      }
    });
    return { done, total };
  }

  function stopPlankTimerIfAny() {
    if (activePlankTimer) {
      clearInterval(activePlankTimer.intervalId);
      activePlankTimer = null;
    }
  }

  function getGhostForSet(exDef, exState, sIdx) {
    const lastSets = (exState && exState.lastSets) || [];
    const lastSet = lastSets[sIdx] || lastSets[lastSets.length - 1] || null;
    const ghostWeight =
      exState && exState.recommendedWeight !== null && exState.recommendedWeight !== undefined
        ? exState.recommendedWeight
        : lastSet && lastSet.weight !== null
          ? lastSet.weight
          : exDef.targetWeight !== null && exDef.targetWeight !== undefined
            ? exDef.targetWeight
            : null;
    const ghostReps = lastSet && lastSet.reps !== null && lastSet.reps !== undefined ? lastSet.reps : null;
    return { ghostWeight, ghostReps };
  }

  function getEffortLabel(effortId) {
    const found = (GymApp.EFFORT_OPTIONS || []).find((o) => o.id === effortId);
    return found ? found.label : '';
  }

  function renderEffortStripHtml(exId, currentEffort) {
    const btns = (GymApp.EFFORT_OPTIONS || [])
      .map((opt) => {
        const active = currentEffort === opt.id ? `is-active is-${opt.id}` : '';
        return `<button type="button" class="effort-btn ${active}" data-action="set-effort" data-ex-id="${exId}" data-effort="${opt.id}">${opt.label}</button>`;
      })
      .join('');
    return `<div class="effort-strip" role="group" aria-label="Esfuerzo del ejercicio">${btns}</div>`;
  }

  function renderFillPillHtml(ex, rows) {
    if (ex.type !== 'strength') return '';
    const U = GymApp.utils;
    const firstWeight = U.parseDecimal(rows[0] && rows[0].weight);
    const emptyFollowing = rows.slice(1).filter((r) => U.parseDecimal(r.weight) === null).length;

    if (firstWeight !== null && emptyFollowing > 0) {
      return `
        <button type="button" class="fill-pill num" data-action="fill-from-first" data-ex-id="${ex.id}">
          Aplicar ${U.escapeHtml(U.formatWeight(firstWeight, ex.unit || 'kg'))} a las demás series
        </button>
      `;
    }
    return '';
  }

  function renderExerciseCard(ex, draft, history) {
    const U = GymApp.utils;
    if (ex.type === 'activity') {
      return renderActivityCard(ex, draft);
    }

    const exState = GymApp.engine.getExerciseState(ex, history, { includeLinked: true });
    const evalObj = exState.evaluation;
    const rows = draft.exercises[ex.id] || [];
    const doneCount = rows.filter((r) => r.done).length;
    const isComplete = rows.length > 0 && doneCount === rows.length;
    const currentEffort = (draft.efforts && draft.efforts[ex.id]) || null;

    // Auto-colapsado al completar todas las series
    if (isComplete && !manualExpanded[ex.id]) {
      const effLabel = getEffortLabel(currentEffort);
      return `
        <div class="ex-collapsed-wrap" data-ex-card="${ex.id}">
          <button type="button" class="ex-collapsed-row" data-action="expand-ex" data-ex-id="${ex.id}" aria-expanded="false">
            <span class="ex-collapsed-row__left">
              <span class="ex-collapsed-row__check" aria-hidden="true">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5 13l4 4L19 7"></path>
                </svg>
              </span>
              <span class="ex-collapsed-row__name">${U.escapeHtml(ex.name)}</span>
            </span>
            <span class="ex-collapsed-row__right">
              ${effLabel ? `<span class="pill ${currentEffort === 'limit' ? 'pill--warn' : 'pill--neutral'}" style="padding:3px 8px;font-size:11px;">${U.escapeHtml(effLabel)}</span>` : ''}
              <span class="pill pill--ok num">${doneCount}/${rows.length}</span>
            </span>
          </button>
          ${!currentEffort ? `<div class="ex-collapsed-effort">${renderEffortStripHtml(ex.id, currentEffort)}</div>` : ''}
        </div>
      `;
    }

    const recWeight = exState.recommendedWeight;
    const unit = ex.unit || 'kg';
    const hasTarget = ex.type !== 'time' && recWeight !== null && recWeight !== undefined;
    const hasLast = Boolean(exState.hasHistory || ex.initialLastRecord);

    let statusPillHtml = '';
    if (exState.hasHistory && evalObj) {
      if (evalObj.status === 'increase') {
        statusPillHtml = `<span class="pill pill--lime">▲ Subir peso</span>`;
      } else if (evalObj.status === 'fatigue') {
        statusPillHtml = `<span class="pill pill--warn">Fatiga</span>`;
      } else if (evalObj.status === 'stall') {
        statusPillHtml = `<span class="pill pill--down">Estancado</span>`;
      } else if (evalObj.status === 'progress') {
        statusPillHtml = `<span class="pill pill--ok">Progresando</span>`;
      }
    }

    let signalLineHtml = '';
    if (exState.hasHistory && evalObj && evalObj.message && evalObj.status !== 'progress') {
      signalLineHtml = `<div class="ex-signal ex-signal--${evalObj.status}">${U.escapeHtml(evalObj.message)}</div>`;
    }

    const setsHtml = rows
      .map((row, sIdx) => {
        const doneClass = row.done ? 'is-done' : '';
        const { ghostWeight, ghostReps } = getGhostForSet(ex, exState, sIdx);

        if (ex.type === 'time') {
          const isTimingThis =
            activePlankTimer && activePlankTimer.exId === ex.id && activePlankTimer.setIdx === sIdx;
          const timerBtnLabel = isTimingThis
            ? `${Math.floor((Date.now() - activePlankTimer.startTime) / 1000)}s`
            : 'Crono';
          const ph = ghostReps !== null ? `${ghostReps}s` : `${ex.repMin}–${ex.repMax}s`;
          return `
            <div class="set-row set-row--time ${doneClass}" data-ex-id="${ex.id}" data-set-idx="${sIdx}">
              <div class="set-num num">${sIdx + 1}</div>
              <input
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                autocomplete="off"
                class="set-input num"
                data-field="reps"
                data-ex-id="${ex.id}"
                data-set-idx="${sIdx}"
                placeholder="${U.escapeHtml(ph)}"
                value="${U.escapeHtml(row.reps === '' || row.reps === null ? '' : String(row.reps))}"
                aria-label="Serie ${sIdx + 1} segundos"
              />
              <button type="button" class="set-crono-btn num ${isTimingThis ? 'is-active' : ''}" data-action="toggle-plank-timer" data-ex-id="${ex.id}" data-set-idx="${sIdx}">
                ${timerBtnLabel}
              </button>
              <button type="button" class="set-check" data-action="toggle-set" data-ex-id="${ex.id}" data-set-idx="${sIdx}" aria-label="Completar serie ${sIdx + 1}" aria-pressed="${row.done ? 'true' : 'false'}">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M5 13l4 4L19 7"></path>
                </svg>
              </button>
            </div>
          `;
        }

        const weightPlaceholder = ghostWeight !== null ? U.formatInputWeight(ghostWeight) : '—';
        const repsPlaceholder = ghostReps !== null ? String(ghostReps) : `${ex.repMin}–${ex.repMax}`;
        const weightVal =
          row.weight === '' || row.weight === null || row.weight === undefined
            ? ''
            : typeof row.weight === 'number'
              ? U.formatInputWeight(row.weight)
              : String(row.weight);
        const repsVal =
          row.reps === '' || row.reps === null || row.reps === undefined ? '' : String(row.reps);

        return `
          <div class="set-row ${doneClass}" data-ex-id="${ex.id}" data-set-idx="${sIdx}">
            <div class="set-num num">${sIdx + 1}</div>
            <input
              type="text"
              inputmode="decimal"
              autocomplete="off"
              autocorrect="off"
              spellcheck="false"
              class="set-input num"
              data-field="weight"
              data-ex-id="${ex.id}"
              data-set-idx="${sIdx}"
              placeholder="${U.escapeHtml(weightPlaceholder)}"
              value="${U.escapeHtml(weightVal)}"
              aria-label="Serie ${sIdx + 1} peso en ${U.escapeHtml(unit)}"
            />
            <input
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              autocomplete="off"
              class="set-input num"
              data-field="reps"
              data-ex-id="${ex.id}"
              data-set-idx="${sIdx}"
              placeholder="${U.escapeHtml(repsPlaceholder)}"
              value="${U.escapeHtml(repsVal)}"
              aria-label="Serie ${sIdx + 1} repeticiones"
            />
            <button type="button" class="set-check" data-action="toggle-set" data-ex-id="${ex.id}" data-set-idx="${sIdx}" aria-label="Completar serie ${sIdx + 1}" aria-pressed="${row.done ? 'true' : 'false'}">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M5 13l4 4L19 7"></path>
              </svg>
            </button>
          </div>
        `;
      })
      .join('');

    return `
      <article class="ex-card ${isComplete ? 'is-complete' : ''}" data-ex-card="${ex.id}">
        <div class="ex-card__top">
          <h2 class="ex-card__name">${U.escapeHtml(ex.name)}</h2>
          <div class="ex-card__right">
            ${statusPillHtml}
            ${isComplete
              ? `<button type="button" class="pill pill--ok num ex-fold-btn" data-action="collapse-ex" data-ex-id="${ex.id}" aria-label="Plegar ejercicio">${doneCount}/${rows.length}</button>`
              : `<span class="pill pill--neutral num">${doneCount}/${rows.length}</span>`
            }
          </div>
        </div>

        <div class="ex-card__spec-line num">
          <span>${U.escapeHtml(U.formatSpec(ex))}</span>
          <span class="ex-spec-dot">·</span>
          <button type="button" class="ex-rest-link num" data-rest-trigger="${ex.restSec}" data-rest-label="${U.escapeHtml(ex.name)}">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <circle cx="12" cy="13" r="8"></circle>
              <path d="M12 9v4l2 1.5"></path>
            </svg>
            Desc ${U.escapeHtml(U.formatRest(ex.restSec))}
          </button>
          ${hasTarget ? `<span class="ex-spec-dot">·</span><span class="ex-obj-val">Obj: ${U.escapeHtml(U.formatWeight(recWeight, unit))}</span>` : ''}
        </div>

        ${hasLast ? `<div class="ex-last-line num">Último: <span>${U.escapeHtml(exState.lastRecordText)}</span></div>` : ''}
        ${signalLineHtml}

        <div data-fill-slot="${ex.id}">${renderFillPillHtml(ex, rows)}</div>

        <div class="sets-head ${ex.type === 'time' ? 'sets-head--time' : ''}">
          <span style="text-align:center;">Serie</span>
          <span style="text-align:center;">${ex.type === 'time' ? 'Seg' : U.escapeHtml(unit)}</span>
          <span style="text-align:center;">${ex.type === 'time' ? 'Crono' : 'Reps'}</span>
          <span style="text-align:center;">✓</span>
        </div>

        ${setsHtml}

        ${doneCount > 0 ? renderEffortStripHtml(ex.id, currentEffort) : ''}
      </article>
    `;
  }

  function renderActivityCard(ex, draft) {
    const U = GymApp.utils;
    const act = draft.activities[ex.id] || {
      done: false,
      minutes: ex.defaultMinutes || '',
      meters: '',
      energy: 3,
      note: ''
    };
    const isPool = ex.activityType === 'pool';

    const energyButtons = [1, 2, 3, 4, 5]
      .map(
        (n) => `
        <button type="button" class="energy-btn num ${Number(act.energy) === n ? 'is-active' : ''}" data-action="set-act-energy" data-ex-id="${ex.id}" data-val="${n}">
          ${n}
        </button>
      `
      )
      .join('');

    return `
      <article class="activity-card ${act.done ? 'is-done' : ''}" data-act-card="${ex.id}">
        <div class="activity-head">
          <div>
            <h2 class="ex-card__name">${U.escapeHtml(ex.name)}</h2>
            <div class="label-sm num" style="margin-top:2px;">${U.escapeHtml(ex.targetLabel || '')}${ex.optional ? ' · Opcional' : ''}</div>
          </div>
          <button type="button" class="btn ${act.done ? 'btn--primary' : 'btn--subtle'}" style="padding:0 16px;" data-action="toggle-act-done" data-ex-id="${ex.id}">
            ${act.done ? 'Hecho' : 'Marcar'}
          </button>
        </div>

        <div class="grid-2">
          <div>
            <label class="label-sm" for="act-min-${ex.id}" style="display:block;margin-bottom:6px;">Minutos</label>
            <input
              id="act-min-${ex.id}"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              class="field-input num"
              data-act-field="minutes"
              data-ex-id="${ex.id}"
              placeholder="${ex.defaultMinutes || 30}"
              value="${U.escapeHtml(act.minutes === null || act.minutes === undefined ? '' : String(act.minutes))}"
            />
          </div>
          ${isPool ? `
            <div>
              <label class="label-sm" for="act-m-${ex.id}" style="display:block;margin-bottom:6px;">Metros</label>
              <input
                id="act-m-${ex.id}"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                class="field-input num"
                data-act-field="meters"
                data-ex-id="${ex.id}"
                placeholder="1000"
                value="${U.escapeHtml(act.meters === null || act.meters === undefined ? '' : String(act.meters))}"
              />
            </div>
          ` : `
            <div>
              <span class="label-sm" style="display:block;margin-bottom:6px;">Objetivo</span>
              <div class="field-input num" style="display:flex;align-items:center;color:var(--text-secondary);">${U.escapeHtml(ex.targetLabel || '60 min')}</div>
            </div>
          `}
        </div>

        <div>
          <span class="label-sm" style="display:block;margin-bottom:6px;">Energía (1–5)</span>
          <div class="energy-scale">${energyButtons}</div>
        </div>

        <textarea
          class="field-textarea"
          data-act-field="note"
          data-ex-id="${ex.id}"
          placeholder="Nota rápida..."
          aria-label="Nota rápida"
        >${U.escapeHtml(act.note || '')}</textarea>
      </article>
    `;
  }

  function showFinishConfirmModal(dayDef, record, avgDurationPrev) {
    const U = GymApp.utils;
    const modal = document.getElementById('modal-root');
    if (!modal) return;

    let durSubHtml = '';
    if (avgDurationPrev !== null && avgDurationPrev !== undefined) {
      const diff = record.durationMin - avgDurationPrev;
      if (diff === 0) {
        durSubHtml = `<span class="pill pill--neutral num">Media ${avgDurationPrev} min</span>`;
      } else {
        const sign = diff > 0 ? '+' : '';
        durSubHtml = `<span class="pill pill--neutral num">${sign}${diff} min vs media</span>`;
      }
    }

    let volPillHtml = '<span class="pill pill--neutral">Primera</span>';
    if (record.volumeDeltaPct !== null && record.volumeDeltaPct !== undefined) {
      if (record.volumeDeltaPct > 0) {
        volPillHtml = `<span class="pill pill--up num">▲ +${U.formatNum(record.volumeDeltaPct, 0)}%</span>`;
      } else if (record.volumeDeltaPct < 0) {
        volPillHtml = `<span class="pill pill--down num">▼ ${U.formatNum(record.volumeDeltaPct, 0)}%</span>`;
      } else {
        volPillHtml = `<span class="pill pill--neutral">= Igual</span>`;
      }
    }

    const increaseHtml = record.readyToIncrease.length
      ? `
        <div class="stack-sm">
          <div class="label-sm text-accent">Listos para subir peso</div>
          <div class="summary-list">
            ${record.readyToIncrease
              .map(
                (item) => `
              <div class="summary-item summary-item--accent">
                <strong style="font-size:13.5px;">${U.escapeHtml(item.name)}</strong>
                <span class="pill pill--lime num">${U.escapeHtml(item.shortAction)}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    modal.innerHTML = `
      <div class="modal-sheet">
        <div class="row-between">
          <h2 class="title-lg">${U.escapeHtml(record.dayTitle)}</h2>
          <button type="button" class="modal-close-x" id="btn-cancel-finish" aria-label="Seguir entrenando">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <path d="M18 6L6 18M6 6l12 12"></path>
            </svg>
          </button>
        </div>

        <div class="stat-pair">
          <div class="stat-tile">
            <div class="stat-tile__label">Duración</div>
            <div class="stat-tile__val num">${record.durationMin} min</div>
            ${durSubHtml ? `<div style="margin-top:6px;">${durSubHtml}</div>` : ''}
          </div>
          <div class="stat-tile">
            <div class="stat-tile__label">Volumen</div>
            <div class="stat-tile__val stat-tile__val--accent num">${U.escapeHtml(U.formatNum(record.totalVolume, 0))} kg</div>
            <div style="margin-top:6px;">${volPillHtml}</div>
          </div>
        </div>

        ${increaseHtml}

        <button type="button" class="btn btn--primary btn--full" id="btn-confirm-save">Guardar sesión</button>
      </div>
    `;
    modal.hidden = false;

    const cancelBtn = document.getElementById('btn-cancel-finish');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        modal.hidden = true;
        modal.innerHTML = '';
      });
    }

    const confirmBtn = document.getElementById('btn-confirm-save');
    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        const state = GymApp.state;
        state.history.push(record);

        if (record.calibrated && record.calibrated.length) {
          record.calibrated.forEach((c) => {
            const targetEx = dayDef.exercises.find((x) => x.id === c.exerciseId);
            if (targetEx) targetEx.targetWeight = c.weight;
          });
        }

        // Sincronizar peso objetivo actualizado entre días vinculados
        (record.exercises || []).forEach((recEx) => {
          const recW =
            recEx.evaluation &&
            recEx.evaluation.recommendedWeight !== null &&
            recEx.evaluation.recommendedWeight !== undefined
              ? recEx.evaluation.recommendedWeight
              : null;
          if (recW === null) return;
          const srcDef = dayDef.exercises.find((x) => x.id === recEx.exerciseId);
          if (!srcDef) return;
          if (recEx.evaluation.status === 'increase') {
            srcDef.targetWeight = recW;
          }
          if (srcDef.exerciseKey) {
            state.routine.forEach((d) => {
              (d.exercises || []).forEach((other) => {
                if (other.exerciseKey === srcDef.exerciseKey) {
                  other.targetWeight = recW;
                }
              });
            });
          }
        });

        // Sincronizar actividades completadas (migración v1: Piscina / Pádel) con Diario v2
        if (record.activities.length > 0) {
          const dk = record.dateKey;
          if (!state.dailyLogs[dk]) {
            state.dailyLogs[dk] = { steps: 0, bodyWeight: null, activities: {} };
          }
          state.dailyLogs[dk].activities = state.dailyLogs[dk].activities || {};
          record.activities.forEach((a) => {
            if (a.activityType === 'pool') state.dailyLogs[dk].activities.act_pool = true;
            if (a.activityType === 'padel') state.dailyLogs[dk].activities.act_padel = true;
          });
        }

        delete state.drafts[dayDef.id];
        dayDef.exercises.forEach((ex) => {
          delete manualExpanded[ex.id];
        });
        GymApp.timer.stop(true);
        GymApp.save();
        if (GymApp.wakeLock) GymApp.wakeLock.sync();

        modal.hidden = true;
        modal.innerHTML = '';
        GymApp.render();
        GymApp.toast('Sesión guardada');
      });
    }
  }

  GymApp.views = GymApp.views || {};
  GymApp.views.train = {
    render(container, state) {
      const U = GymApp.utils;
      const days = state.routine || [];
      if (!days.length) {
        container.innerHTML = `
          <div class="card stack-md" style="text-align:center;padding:28px 18px;">
            <h2 class="title-lg">Sin rutina configurada</h2>
            <p class="label-sm" style="margin:0;">Añade tus días y ejercicios para empezar a entrenar.</p>
            <button type="button" class="btn btn--primary btn--full" data-action="open-editor">Crear rutina</button>
          </div>
        `;
        return;
      }

      const dayDef = days.find((d) => d.id === state.ui.activeDayId) || days[0];
      state.ui.activeDayId = dayDef.id;
      const draft = ensureDraft(state, dayDef);
      const prog = getProgressStats(dayDef, draft);
      const pct = prog.total > 0 ? Math.round((prog.done / prog.total) * 100) : 0;

      const dayStripHtml = days
        .map((d) => {
          const active = d.id === dayDef.id ? 'is-active' : '';
          const trained = hasDayTrainedThisWeek(state, d.id);
          return `
            <button type="button" class="day-pill ${active}" data-action="select-day" data-day-id="${d.id}">
              ${trained ? '<span class="day-pill__dot"></span>' : ''}
              <span class="day-pill__dow">${U.escapeHtml(d.dow)}</span>
              <span class="day-pill__name">${U.escapeHtml(d.shortLabel)}</span>
            </button>
          `;
        })
        .join('');

      const exercisesHtml = dayDef.exercises.length
        ? dayDef.exercises.map((ex) => renderExerciseCard(ex, draft, state.history)).join('')
        : `
          <div class="card stack-md" style="text-align:center;padding:24px 16px;">
            <span class="label-sm">Aún no hay ejercicios en ${U.escapeHtml(dayDef.title)}</span>
            <button type="button" class="btn btn--primary btn--full" data-action="open-editor">+ Añadir ejercicios</button>
          </div>
        `;

      container.innerHTML = `
        <section class="day-strip" aria-label="Días de rutina">${dayStripHtml}</section>

        <div class="day-header-wrap">
          <div class="day-heading">
            <h1 class="title-lg">${U.escapeHtml(dayDef.title)}</h1>
            <div class="day-heading__meta">
              <span class="pill ${prog.done > 0 && prog.done === prog.total ? 'pill--ok' : 'pill--neutral'} num" id="day-session-counter">${formatHeaderCounter(draft, prog)}</span>
            </div>
          </div>
          <div class="day-progress-bar" aria-hidden="true">
            <div class="day-progress-bar__fill" style="width:${pct}%;"></div>
          </div>
        </div>

        <section class="exercise-list" aria-label="Ejercicios del día">
          ${exercisesHtml}
        </section>

        ${dayDef.exercises.length ? `
          <section style="padding-top:4px;">
            <button type="button" class="btn btn--primary btn--full" data-action="finish-session">
              Finalizar entreno
            </button>
          </section>
        ` : ''}
      `;

      if (sessionClockInterval) clearInterval(sessionClockInterval);
      if (draft.startedAt) {
        const updateClockText = () => {
          const el = document.getElementById('day-session-counter');
          if (!el) {
            clearInterval(sessionClockInterval);
            return;
          }
          const currState = GymApp.state;
          const currDay = (currState.routine || []).find((d) => d.id === currState.ui.activeDayId);
          const currDraft = currDay && currState.drafts[currDay.id];
          if (!currDraft || !currDraft.startedAt) return;
          el.textContent = formatHeaderCounter(currDraft, getProgressStats(currDay, currDraft));
        };
        sessionClockInterval = window.setInterval(updateClockText, 15000);
        document.addEventListener(
          'visibilitychange',
          () => {
            if (!document.hidden) updateClockText();
          },
          { once: true }
        );
      }
    },

    bindEvents(container) {
      const U = GymApp.utils;

      container.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        const restBtn = e.target.closest('[data-rest-trigger]');
        if (!restBtn) return;
        e.preventDefault();
        if (document.activeElement && document.activeElement.blur) {
          try {
            document.activeElement.blur();
          } catch (_) {}
        }
        const restSec = parseInt(restBtn.dataset.restTrigger, 10) || 90;
        const label = restBtn.dataset.restLabel || 'Descanso';
        GymApp.timer.start(restSec, label, true);
      });

      container.addEventListener('input', (e) => {
        const state = GymApp.state;
        const dayDef = (state.routine || []).find((d) => d.id === state.ui.activeDayId);
        if (!dayDef) return;
        const draft = ensureDraft(state, dayDef);

        const setInput = e.target.closest('.set-input');
        if (setInput) {
          const exId = setInput.dataset.exId;
          const setIdx = parseInt(setInput.dataset.setIdx, 10);
          const field = setInput.dataset.field;
          const rows = draft.exercises[exId];
          if (!rows || !rows[setIdx]) return;

          if (field === 'weight') {
            rows[setIdx].weight = setInput.value;
            const exDef = dayDef.exercises.find((x) => x.id === exId);
            const slot = container.querySelector(`[data-fill-slot="${exId}"]`);
            if (slot && exDef) {
              slot.innerHTML = renderFillPillHtml(exDef, rows);
            }
          } else if (field === 'reps') {
            rows[setIdx].reps = setInput.value;
          }
          GymApp.save();
          return;
        }

        const actInput = e.target.closest('[data-act-field]');
        if (actInput) {
          const exId = actInput.dataset.exId;
          const field = actInput.dataset.actField;
          if (!draft.activities[exId]) draft.activities[exId] = {};
          if (field === 'minutes' || field === 'meters') {
            draft.activities[exId][field] = U.parseIntSafe(actInput.value) ?? '';
          } else {
            draft.activities[exId][field] = actInput.value;
          }
          GymApp.save();
        }
      });

      container.addEventListener('click', (e) => {
        const state = GymApp.state;
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;

        if (action === 'open-editor') {
          state.ui.editingRoutine = true;
          state.ui.editorDayId = state.ui.activeDayId || (state.routine[0] && state.routine[0].id);
          GymApp.save();
          GymApp.render();
          return;
        }

        const dayDef = (state.routine || []).find((d) => d.id === state.ui.activeDayId);
        if (!dayDef) return;
        const draft = ensureDraft(state, dayDef);

        if (action === 'select-day') {
          stopPlankTimerIfAny();
          state.ui.activeDayId = btn.dataset.dayId;
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'expand-ex') {
          manualExpanded[btn.dataset.exId] = true;
          GymApp.render();
          return;
        }

        if (action === 'collapse-ex') {
          delete manualExpanded[btn.dataset.exId];
          GymApp.render();
          return;
        }

        if (action === 'set-effort') {
          const exId = btn.dataset.exId;
          const val = btn.dataset.effort;
          draft.efforts = draft.efforts || {};
          draft.efforts[exId] = draft.efforts[exId] === val ? null : val;
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'fill-from-first') {
          const exId = btn.dataset.exId;
          const rows = draft.exercises[exId];
          if (!rows || !rows.length) return;
          const val = U.parseDecimal(rows[0].weight);
          if (val === null) return;
          const formatted = U.formatInputWeight(val);
          for (let i = 1; i < rows.length; i++) {
            if (U.parseDecimal(rows[i].weight) === null) {
              rows[i].weight = formatted;
            }
          }
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'toggle-set') {
          if (GymApp.timer && GymApp.timer.unlockAudio) GymApp.timer.unlockAudio();
          const exId = btn.dataset.exId;
          const setIdx = parseInt(btn.dataset.setIdx, 10);
          const exDef = dayDef.exercises.find((x) => x.id === exId);
          const rows = draft.exercises[exId];
          if (!exDef || !rows || !rows[setIdx]) return;

          const row = rows[setIdx];
          if (!row.done) {
            const exState = GymApp.engine.getExerciseState(exDef, state.history, { includeLinked: true });
            const { ghostWeight, ghostReps } = getGhostForSet(exDef, exState, setIdx);

            let repsNum = U.parseIntSafe(row.reps);
            if (repsNum === null && ghostReps !== null) {
              repsNum = ghostReps;
            }
            if (repsNum === null) {
              GymApp.toast(exDef.type === 'time' ? 'Introduce los segundos' : 'Introduce las repeticiones');
              const inp = container.querySelector(
                `.set-input[data-ex-id="${exId}"][data-set-idx="${setIdx}"][data-field="reps"]`
              );
              if (inp) inp.focus();
              return;
            }
            row.reps = repsNum;

            if (exDef.type === 'strength') {
              let wNum = U.parseDecimal(row.weight);
              if (wNum === null) {
                const prevRowWeight = setIdx > 0 ? U.parseDecimal(rows[0].weight) : null;
                wNum = prevRowWeight !== null ? prevRowWeight : ghostWeight;
              }
              if (wNum === null || wNum === undefined) {
                GymApp.toast('Introduce el peso (kg)');
                const inp = container.querySelector(
                  `.set-input[data-ex-id="${exId}"][data-set-idx="${setIdx}"][data-field="weight"]`
                );
                if (inp) inp.focus();
                return;
              }
              row.weight = wNum;
            }

            row.done = true;
            startSessionClockIfNeeded(draft);

            if (rows.every((r) => r.done)) {
              delete manualExpanded[exId];
            }

            if (state.prefs.autoStartRest && exDef.restSec > 0) {
              GymApp.timer.start(exDef.restSec, exDef.name, true);
            }
          } else {
            row.done = false;
            delete manualExpanded[exId];
          }

          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'toggle-plank-timer') {
          const exId = btn.dataset.exId;
          const setIdx = parseInt(btn.dataset.setIdx, 10);
          const rows = draft.exercises[exId];
          if (!rows || !rows[setIdx]) return;

          if (activePlankTimer && activePlankTimer.exId === exId && activePlankTimer.setIdx === setIdx) {
            const elapsedSec = Math.max(1, Math.round((Date.now() - activePlankTimer.startTime) / 1000));
            stopPlankTimerIfAny();
            rows[setIdx].reps = elapsedSec;
            GymApp.save();
            GymApp.render();
          } else {
            stopPlankTimerIfAny();
            const startTime = Date.now();
            activePlankTimer = {
              exId,
              setIdx,
              startTime,
              intervalId: window.setInterval(() => {
                const targetBtn = container.querySelector(
                  `[data-action="toggle-plank-timer"][data-ex-id="${exId}"][data-set-idx="${setIdx}"]`
                );
                if (!targetBtn) {
                  stopPlankTimerIfAny();
                  return;
                }
                targetBtn.textContent = `${Math.floor((Date.now() - startTime) / 1000)}s`;
              }, 250)
            };
            GymApp.render();
          }
          return;
        }

        if (action === 'toggle-act-done') {
          const exId = btn.dataset.exId;
          const act = draft.activities[exId];
          if (!act) return;
          act.done = !act.done;
          if (act.done) startSessionClockIfNeeded(draft);
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'set-act-energy') {
          const exId = btn.dataset.exId;
          const val = parseInt(btn.dataset.val, 10);
          if (!draft.activities[exId]) draft.activities[exId] = {};
          draft.activities[exId].energy = val;
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'finish-session') {
          stopPlankTimerIfAny();
          const previewDraft = {
            active: draft.active,
            startedAt: draft.startedAt,
            exercises: {},
            efforts: draft.efforts || {},
            activities: draft.activities
          };
          dayDef.exercises.forEach((ex) => {
            if (ex.type === 'activity') return;
            const rows = draft.exercises[ex.id] || [];
            previewDraft.exercises[ex.id] = rows.map((r) => ({
              weight: U.parseDecimal(r.weight),
              reps: U.parseIntSafe(r.reps),
              done: Boolean(r.done)
            }));
          });

          const record = GymApp.engine.buildSessionRecord(dayDef, previewDraft, state.history);
          if (record.completedSetsTotal === 0 && record.activities.length === 0) {
            GymApp.toast('Marca al menos una serie o actividad');
            return;
          }

          const avgDurationPrev = GymApp.engine.getAverageDuration(state.history, dayDef.id);
          showFinishConfirmModal(dayDef, record, avgDurationPrev);
        }
      });
    }
  };
})();
