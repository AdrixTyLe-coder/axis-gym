/* ==========================================================================
   js/views/train.js — Vista 1: ENTRENAR
   Selector 4 días, RIR, tarjetas compactas, valores fantasma 1 toque,
   steppers −/+ de reps, peso fijo, auto-colapsado, nota fija de máquina,
   calibrado automático, temporizador integrado y copiar resumen.
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  const collapsedMap = {};
  let activePlankTimer = null; // { exId, setIdx, startTime, intervalId }
  let sessionClockInterval = null;

  function ensureDraft(state, dayDef) {
    if (!state.drafts[dayDef.id]) {
      state.drafts[dayDef.id] = {
        active: false,
        startedAt: null,
        exercises: {},
        activities: {}
      };
    }
    const draft = state.drafts[dayDef.id];
    draft.exercises = draft.exercises || {};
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
        const existing = draft.exercises[ex.id];
        const planned = ex.sets || 3;
        const untouched =
          Array.isArray(existing) &&
          !existing.some(
            (r) => r.done || (r.weight !== '' && r.weight !== null) || (r.reps !== '' && r.reps !== null)
          );
        if (!Array.isArray(existing) || existing.length === 0 || (untouched && existing.length !== planned)) {
          const rows = [];
          for (let i = 0; i < planned; i++) {
            rows.push({ weight: '', reps: '', done: false });
          }
          draft.exercises[ex.id] = rows;
        }
      }
    });

    return draft;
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

  function formatElapsed(startedAt) {
    if (!startedAt) return '00:00';
    const sec = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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
          : null;
    const ghostReps = lastSet && lastSet.reps !== null && lastSet.reps !== undefined ? lastSet.reps : null;
    return { ghostWeight, ghostReps };
  }

  function renderFillBannerHtml(ex, rows) {
    if (ex.type !== 'strength') return '';
    const U = GymApp.utils;
    const firstWeight = U.parseDecimal(rows[0] && rows[0].weight);
    const emptyFollowing = rows.slice(1).filter((r) => U.parseDecimal(r.weight) === null).length;

    if (firstWeight !== null && emptyFollowing > 0) {
      return `
        <button type="button" class="fill-banner" data-action="fill-from-first" data-ex-id="${ex.id}">
          <span>PESO FIJO: APLICAR ${U.escapeHtml(U.formatWeight(firstWeight, ex.unit || 'kg'))} A SERIES VACÍAS</span>
          <span>[${emptyFollowing}]</span>
        </button>
      `;
    }
    return '';
  }

  function renderExerciseCard(ex, idx, draft, history) {
    const U = GymApp.utils;
    if (ex.type === 'activity') {
      return renderActivityCard(ex, draft);
    }

    const exState = GymApp.engine.getExerciseState(ex, history, { includeLinked: true });
    const evalObj = exState.evaluation || { status: 'neutral', badge: 'BASE' };
    const rows = draft.exercises[ex.id] || [];
    const doneCount = rows.filter((r) => r.done).length;
    const isComplete = rows.length > 0 && doneCount === rows.length;
    const isCollapsed = Boolean(collapsedMap[ex.id]);

    const recWeight = exState.recommendedWeight;
    const unit = ex.unit || 'kg';
    const recLabel =
      ex.type === 'time'
        ? `${ex.repMin}–${ex.repMax} s`
        : recWeight !== null && recWeight !== undefined
          ? U.formatWeight(recWeight, unit)
          : 'Pendiente';

    const allWeightsEmpty =
      ex.type === 'strength' && rows.every((r) => U.parseDecimal(r.weight) === null);

    const fillBannerHtml = renderFillBannerHtml(ex, rows);

    const adviceHtml =
      evalObj && evalObj.message
        ? `<div class="ex-card__advice ex-card__advice--${evalObj.status}">${U.escapeHtml(evalObj.message)}</div>`
        : '';

    const setsHtml = rows
      .map((row, sIdx) => {
        const doneClass = row.done ? 'is-done' : '';
        const { ghostWeight, ghostReps } = getGhostForSet(ex, exState, sIdx);

        if (ex.type === 'time') {
          const isTimingThis =
            activePlankTimer && activePlankTimer.exId === ex.id && activePlankTimer.setIdx === sIdx;
          const timerBtnLabel = isTimingThis
            ? `${Math.floor((Date.now() - activePlankTimer.startTime) / 1000)}s · PARAR`
            : 'CRONO';
          const ph = ghostReps !== null ? `${ghostReps}s` : `${ex.repMin}–${ex.repMax}s`;
          return `
            <div class="set-row set-row--time ${doneClass}" data-ex-id="${ex.id}" data-set-idx="${sIdx}">
              <div class="set-row__num">${sIdx + 1}</div>
              <input
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                autocomplete="off"
                class="set-input"
                data-field="reps"
                data-ex-id="${ex.id}"
                data-set-idx="${sIdx}"
                placeholder="${U.escapeHtml(ph)}"
                value="${U.escapeHtml(row.reps === '' || row.reps === null ? '' : String(row.reps))}"
                aria-label="Serie ${sIdx + 1} segundos"
              />
              <button type="button" class="set-timer-btn ${isTimingThis ? 'is-active' : ''}" data-action="toggle-plank-timer" data-ex-id="${ex.id}" data-set-idx="${sIdx}">
                ${timerBtnLabel}
              </button>
              <button type="button" class="set-check" data-action="toggle-set" data-ex-id="${ex.id}" data-set-idx="${sIdx}" aria-label="Completar serie ${sIdx + 1}" aria-pressed="${row.done ? 'true' : 'false'}">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square">
                  <path d="M5 13l4 4L19 7"></path>
                </svg>
              </button>
            </div>
          `;
        }

        const weightPlaceholder = ghostWeight !== null ? U.formatInputWeight(ghostWeight) : 'kg';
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
          <div class="set-row set-row--stepper ${doneClass}" data-ex-id="${ex.id}" data-set-idx="${sIdx}">
            <div class="set-row__num">${sIdx + 1}</div>
            <input
              type="text"
              inputmode="decimal"
              autocomplete="off"
              autocorrect="off"
              spellcheck="false"
              class="set-input"
              data-field="weight"
              data-ex-id="${ex.id}"
              data-set-idx="${sIdx}"
              placeholder="${U.escapeHtml(weightPlaceholder)}"
              value="${U.escapeHtml(weightVal)}"
              aria-label="Serie ${sIdx + 1} peso en ${U.escapeHtml(unit)}"
            />
            <div class="rep-stepper">
              <button type="button" class="rep-stepper__btn" data-action="step-reps" data-ex-id="${ex.id}" data-set-idx="${sIdx}" data-delta="-1" aria-label="Restar 1 repetición serie ${sIdx + 1}">−</button>
              <input
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                autocomplete="off"
                class="set-input rep-stepper__input"
                data-field="reps"
                data-ex-id="${ex.id}"
                data-set-idx="${sIdx}"
                placeholder="${U.escapeHtml(repsPlaceholder)}"
                value="${U.escapeHtml(repsVal)}"
                aria-label="Serie ${sIdx + 1} repeticiones"
              />
              <button type="button" class="rep-stepper__btn" data-action="step-reps" data-ex-id="${ex.id}" data-set-idx="${sIdx}" data-delta="1" aria-label="Sumar 1 repetición serie ${sIdx + 1}">+</button>
            </div>
            <button type="button" class="set-check" data-action="toggle-set" data-ex-id="${ex.id}" data-set-idx="${sIdx}" aria-label="Completar serie ${sIdx + 1}" aria-pressed="${row.done ? 'true' : 'false'}">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="square">
                <path d="M5 13l4 4L19 7"></path>
              </svg>
            </button>
          </div>
        `;
      })
      .join('');

    const oneTapHint =
      exState.hasHistory && doneCount < rows.length
        ? `<div class="ghost-hint mono">1 TOQUE: pulsa ✓ para repetir la última serie o usa − / +</div>`
        : '';

    return `
      <article class="ex-card ${isComplete ? 'is-complete' : ''} ${isCollapsed ? 'is-collapsed' : ''}" data-ex-card="${ex.id}">
        <button type="button" class="ex-card__head" data-action="toggle-collapse" data-ex-id="${ex.id}" aria-expanded="${!isCollapsed}">
          <div class="ex-card__title-row">
            <div>
              <span class="ex-card__index">${String(idx + 1).padStart(2, '0')}</span>
              <span class="ex-card__name">${U.escapeHtml(ex.name)}</span>
            </div>
            <svg class="ex-card__chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="square">
              <path d="M6 9l6 6 6-6"></path>
            </svg>
          </div>
          <div class="ex-card__specs">
            <span class="spec-chip">${U.escapeHtml(U.formatSpec(ex))}</span>
            <span class="spec-chip spec-chip--rest">DESC ${U.escapeHtml(U.formatRest(ex.restSec))}</span>
            <span class="spec-chip spec-chip--target">OBJ ${U.escapeHtml(recLabel)}</span>
            ${isComplete
              ? `<span class="badge badge--progress">HECHO ${doneCount}/${rows.length}</span>`
              : `<span class="badge badge--${evalObj.status}">${U.escapeHtml(evalObj.badge)}</span><span class="spec-chip" style="margin-left:auto;">${doneCount}/${rows.length}</span>`
            }
          </div>
        </button>

        <div class="ex-card__meta">
          <div class="ex-card__meta-row">
            <span>ÚLTIMO REGISTRO:</span>
            <span class="mono" style="color:var(--text-primary);">${U.escapeHtml(exState.lastRecordText)}</span>
          </div>
          ${ex.setupNote ? `<div class="ex-card__setup-pill" data-setup-pill="${ex.id}">AJUSTE: ${U.escapeHtml(ex.setupNote)}</div>` : `<div class="ex-card__setup-pill" data-setup-pill="${ex.id}" hidden></div>`}
          ${ex.note ? `<div class="ex-card__note">NOTA: ${U.escapeHtml(ex.note)}</div>` : ''}
          ${adviceHtml}
        </div>

        <div class="ex-card__body">
          <div data-fill-slot="${ex.id}">${fillBannerHtml}</div>

          ${allWeightsEmpty && recWeight !== null && recWeight !== undefined ? `
            <button type="button" class="btn btn--outline btn--sm btn--full mono" data-load-target-btn="${ex.id}" data-action="load-target-weight" data-ex-id="${ex.id}" data-weight="${recWeight}">
              CARGAR PESO OBJETIVO (${U.escapeHtml(U.formatWeight(recWeight, unit))}) EN TODAS LAS SERIES
            </button>
          ` : ''}

          ${oneTapHint}

          <div class="sets-grid-head ${ex.type === 'time' ? 'sets-grid-head--time' : 'sets-grid-head--stepper'}">
            <span style="text-align:center;">SER</span>
            <span style="text-align:center;">${ex.type === 'time' ? 'SEGUNDOS' : U.escapeHtml(unit.toUpperCase())}</span>
            <span style="text-align:center;">${ex.type === 'time' ? 'CRONO' : 'REPS (− / +)'}</span>
            <span style="text-align:center;">OK</span>
          </div>

          ${setsHtml}

          <div class="setup-inline">
            <label class="field-label" for="setup-note-${ex.id}">Ajuste fijo de máquina / variante</label>
            <input
              id="setup-note-${ex.id}"
              type="text"
              class="field-input setup-inline__input"
              data-setup-note-ex="${ex.id}"
              placeholder="Ej. Asiento pos. 4 · Hack / Polea altura 6"
              value="${U.escapeHtml(ex.setupNote || '')}"
            />
          </div>

          <div class="ex-card__footer">
            <button type="button" class="btn btn--ghost btn--sm mono" data-action="start-ex-rest" data-rest="${ex.restSec}" data-label="${U.escapeHtml(ex.name)}">
              DESCANSO ${U.escapeHtml(U.formatRest(ex.restSec))}
            </button>
            <div style="display:flex;gap:6px;">
              ${rows.length > 1 ? `
                <button type="button" class="btn btn--ghost btn--sm mono" data-action="remove-set" data-ex-id="${ex.id}">- SERIE</button>
              ` : ''}
              <button type="button" class="btn btn--ghost btn--sm mono" data-action="add-set" data-ex-id="${ex.id}">+ SERIE</button>
            </div>
          </div>
        </div>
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
    const isPadel = ex.activityType === 'padel';

    const energyButtons = [1, 2, 3, 4, 5]
      .map(
        (n) => `
        <button type="button" class="energy-btn ${Number(act.energy) === n ? 'is-active' : ''}" data-action="set-act-energy" data-ex-id="${ex.id}" data-val="${n}">
          ${n}
        </button>
      `
      )
      .join('');

    return `
      <article class="activity-card ${act.done ? 'is-done' : ''}" data-act-card="${ex.id}">
        <div class="activity-head">
          <div>
            <div class="kicker">${isPool ? 'BLOQUE ACUÁTICO' : 'ACTIVIDAD DEPORTIVA'}${ex.optional ? ' · OPCIONAL' : ''}</div>
            <div class="ex-card__name" style="margin-top:2px;">${U.escapeHtml(ex.name)}</div>
            <div class="session-header__subtitle">${U.escapeHtml(ex.description || '')} · <span class="mono">${U.escapeHtml(ex.targetLabel || '')}</span></div>
          </div>
          <button type="button" class="btn ${act.done ? 'btn--primary' : 'btn--outline'} btn--sm mono" data-action="toggle-act-done" data-ex-id="${ex.id}">
            ${act.done ? 'COMPLETADO' : 'MARCAR OK'}
          </button>
        </div>

        <div class="activity-grid">
          <div>
            <label class="field-label" for="act-min-${ex.id}">Tiempo (min)</label>
            <input
              id="act-min-${ex.id}"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              class="field-input mono"
              data-act-field="minutes"
              data-ex-id="${ex.id}"
              placeholder="${ex.defaultMinutes || 30}"
              value="${U.escapeHtml(act.minutes === null || act.minutes === undefined ? '' : String(act.minutes))}"
            />
          </div>
          ${isPool ? `
            <div>
              <label class="field-label" for="act-m-${ex.id}">Metros (m)</label>
              <input
                id="act-m-${ex.id}"
                type="text"
                inputmode="numeric"
                pattern="[0-9]*"
                class="field-input mono"
                data-act-field="meters"
                data-ex-id="${ex.id}"
                placeholder="Ej. 1000"
                value="${U.escapeHtml(act.meters === null || act.meters === undefined ? '' : String(act.meters))}"
              />
            </div>
          ` : `
            <div>
              <label class="field-label">Referencia</label>
              <div class="field-input mono" style="display:flex;align-items:center;color:var(--text-secondary);">${U.escapeHtml(ex.targetLabel || '60 min')}</div>
            </div>
          `}
        </div>

        <div>
          <span class="field-label">Energía / Sensaciones (1 = muy baja · 5 = excelente)</span>
          <div class="energy-scale">${energyButtons}</div>
        </div>

        <div>
          <label class="field-label" for="act-note-${ex.id}">Nota rápida ${isPadel ? '(sensaciones, piernas, carga)' : '(estilo, ritmo, sensaciones)'}</label>
          <textarea
            id="act-note-${ex.id}"
            class="field-textarea"
            data-act-field="note"
            data-ex-id="${ex.id}"
            placeholder="Anota sensaciones técnicas o nivel de fatiga..."
          >${U.escapeHtml(act.note || '')}</textarea>
        </div>
      </article>
    `;
  }

  function showSummaryModal(record) {
    const U = GymApp.utils;
    const modal = document.getElementById('modal-root');
    if (!modal) return;

    let deltaHtml = '<span class="mono text-muted">BASE INICIAL</span>';
    if (record.volumeDeltaPct !== null && record.volumeDeltaPct !== undefined) {
      const sign = record.volumeDeltaPct > 0 ? '+' : '';
      const cls = record.volumeDeltaPct >= 0 ? 'text-ok' : 'text-warn';
      deltaHtml = `<span class="mono ${cls}">${sign}${U.formatNum(record.volumeDeltaPct, 1)}% vs última</span>`;
    }

    const increaseHtml = record.readyToIncrease.length
      ? `
        <div class="stack-sm">
          <div class="kicker text-accent">LISTOS PARA SUBIR PESO (${record.readyToIncrease.length})</div>
          <div class="summary-list">
            ${record.readyToIncrease
              .map(
                (item) => `
              <div class="summary-item summary-item--accent">
                <div style="font-size:13px;font-weight:700;">${U.escapeHtml(item.name)}</div>
                <span class="badge badge--increase">${U.escapeHtml(item.shortAction)}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
      : `
        <div class="summary-item">
          <span class="kicker">SUBIDAS DE PESO</span>
          <span class="mono text-muted" style="font-size:12px;">Mantener cargas actuales</span>
        </div>
      `;

    const calibratedHtml =
      record.calibrated && record.calibrated.length
        ? `
        <div class="stack-sm">
          <div class="kicker text-ok">CALIBRADOS AUTOMÁTICAMENTE (${record.calibrated.length})</div>
          <div class="summary-list">
            ${record.calibrated
              .map(
                (c) => `
              <div class="summary-item">
                <span style="font-size:13px;font-weight:600;">${U.escapeHtml(c.name)}</span>
                <span class="badge badge--progress">BASE ${U.escapeHtml(U.formatWeight(c.weight, c.unit))}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
        : '';

    const alertsHtml = record.alerts.length
      ? `
        <div class="stack-sm">
          <div class="kicker text-warn">DIAGNÓSTICOS DE ATENCIÓN (${record.alerts.length})</div>
          <div class="summary-list">
            ${record.alerts
              .map(
                (a) => `
              <div class="summary-item" style="flex-direction:column;align-items:flex-start;gap:4px;">
                <div class="row-between" style="width:100%;">
                  <strong style="font-size:13px;">${U.escapeHtml(a.name)}</strong>
                  <span class="badge badge--${a.status}">${U.escapeHtml(a.badge)}</span>
                </div>
                <span style="font-size:12px;color:var(--text-secondary);">${U.escapeHtml(a.message)}</span>
              </div>
            `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    const activitiesHtml = record.activities.length
      ? `
        <div class="stack-sm">
          <div class="kicker">ACTIVIDADES REGISTRADAS</div>
          <div class="summary-list">
            ${record.activities
              .map(
                (act) => `
              <div class="summary-item">
                <span style="font-size:13px;font-weight:600;">${U.escapeHtml(act.name)}</span>
                <span class="mono text-accent" style="font-size:12px;">
                  ${act.minutes ? `${act.minutes} min` : 'OK'}${act.meters ? ` · ${act.meters} m` : ''}${act.energy ? ` · E${act.energy}/5` : ''}
                </span>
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
        <div class="modal-sheet__header">
          <div>
            <div class="kicker text-accent">SESIÓN GUARDADA EN HISTORIAL</div>
            <h2 class="section-title" style="margin-top:2px;">${U.escapeHtml(record.dayDow)} · ${U.escapeHtml(record.dayTitle)}</h2>
            <div class="kicker" style="margin-top:2px;">${U.escapeHtml(U.formatDateShort(record.dateKey))} · ${record.durationMin} MIN</div>
          </div>
        </div>

        <div class="summary-kpi-row">
          <div class="kpi-box">
            <span class="kpi-box__label">VOLUMEN TOTAL</span>
            <span class="kpi-box__value kpi-box__value--accent">${U.escapeHtml(U.formatNum(record.totalVolume, 1))} kg</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-box__label">VS ÚLTIMA SESIÓN</span>
            <span class="kpi-box__value" style="font-size:13px;">${deltaHtml}</span>
          </div>
        </div>

        <div class="summary-kpi-row">
          <div class="kpi-box">
            <span class="kpi-box__label">SERIES COMPLETADAS</span>
            <span class="kpi-box__value">${record.completedSetsTotal}</span>
          </div>
          <div class="kpi-box">
            <span class="kpi-box__label">EJERCICIOS</span>
            <span class="kpi-box__value">${record.exercises.length}</span>
          </div>
        </div>

        ${increaseHtml}
        ${calibratedHtml}
        ${alertsHtml}
        ${activitiesHtml}

        <div class="stack-sm">
          <button type="button" class="btn btn--outline btn--full mono" id="btn-copy-summary">COPIAR RESUMEN (NOTAS)</button>
          <button type="button" class="btn btn--primary btn--full" id="btn-close-summary">CERRAR Y ACTUALIZAR OBJETIVOS</button>
        </div>
      </div>
    `;
    modal.hidden = false;

    const copyBtn = document.getElementById('btn-copy-summary');
    if (copyBtn) {
      copyBtn.addEventListener('click', () => {
        GymApp.copyText(GymApp.engine.formatSessionPlainText(record));
      });
    }

    const closeBtn = document.getElementById('btn-close-summary');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => {
        modal.hidden = true;
        modal.innerHTML = '';
      });
    }
  }

  GymApp.views = GymApp.views || {};
  GymApp.views.train = {
    render(container, state) {
      const U = GymApp.utils;
      const dayDef = state.routine.find((d) => d.id === state.ui.activeDayId) || state.routine[0];
      state.ui.activeDayId = dayDef.id;
      const draft = ensureDraft(state, dayDef);
      const prog = getProgressStats(dayDef, draft);
      const pct = prog.total > 0 ? Math.round((prog.done / prog.total) * 100) : 0;

      const dayStripHtml = state.routine
        .map((d) => {
          const active = d.id === dayDef.id ? 'is-active' : '';
          const trained = hasDayTrainedThisWeek(state, d.id);
          return `
            <button type="button" class="day-pill ${active}" data-action="select-day" data-day-id="${d.id}">
              ${trained ? '<span class="day-pill__dot" title="Registrado esta semana"></span>' : ''}
              <span class="day-pill__dow">${U.escapeHtml(d.dow)}</span>
              <span class="day-pill__name">${U.escapeHtml(d.shortLabel)}</span>
            </button>
          `;
        })
        .join('');

      const exercisesHtml = dayDef.exercises
        .map((ex, idx) => renderExerciseCard(ex, idx, draft, state.history))
        .join('');

      container.innerHTML = `
        <section class="day-strip" aria-label="Días de rutina">${dayStripHtml}</section>

        <section class="card session-header ${draft.active ? 'card--accent-border' : ''}">
          <div class="session-header__top">
            <div>
              <div class="kicker">${U.escapeHtml(dayDef.dow)} · SERIES RECTAS ESTRICTAS</div>
              <h1 class="section-title">${U.escapeHtml(dayDef.title)}</h1>
              <p class="session-header__subtitle">${U.escapeHtml(dayDef.subtitle)}</p>
            </div>
            ${draft.active ? `<span class="session-clock" id="session-live-clock">${formatElapsed(draft.startedAt)}</span>` : ''}
          </div>

          <div class="rir-banner">
            <strong>REGLA</strong>${U.escapeHtml(dayDef.rirRule)}
          </div>

          <div class="session-progress-bar">
            <span>PROGRESO</span>
            <div class="progress-track">
              <div class="progress-track__fill ${pct === 100 ? 'progress-track__fill--ok' : ''}" style="width:${pct}%;"></div>
            </div>
            <span>${prog.done}/${prog.total}</span>
          </div>

          <div class="session-header__cta">
            ${draft.active ? `
              <button type="button" class="btn btn--primary" data-action="finish-session">FINALIZAR SESIÓN</button>
              <button type="button" class="btn btn--ghost btn--compact" data-action="discard-draft">LIMPIAR</button>
            ` : `
              <button type="button" class="btn btn--primary btn--full" style="grid-column:1/-1;" data-action="start-session">INICIAR SESIÓN</button>
            `}
          </div>
        </section>

        <section class="exercise-list" aria-label="Ejercicios del día">
          ${exercisesHtml}
        </section>

        <section style="padding-top:4px;">
          <button type="button" class="btn btn--primary btn--full" data-action="finish-session">
            FINALIZAR Y GUARDAR SESIÓN
          </button>
        </section>
      `;

      if (sessionClockInterval) clearInterval(sessionClockInterval);
      if (draft.active) {
        sessionClockInterval = window.setInterval(() => {
          const el = document.getElementById('session-live-clock');
          if (!el) {
            clearInterval(sessionClockInterval);
            return;
          }
          el.textContent = formatElapsed(draft.startedAt);
        }, 1000);
      }
    },

    bindEvents(container) {
      const U = GymApp.utils;

      // Live input saving without losing iOS Safari keyboard focus
      container.addEventListener('input', (e) => {
        const state = GymApp.state;
        const dayDef = state.routine.find((d) => d.id === state.ui.activeDayId);
        if (!dayDef) return;
        const draft = ensureDraft(state, dayDef);

        // Persistent machine / setup note
        const setupInput = e.target.closest('[data-setup-note-ex]');
        if (setupInput) {
          const exId = setupInput.dataset.setupNoteEx;
          const exDef = dayDef.exercises.find((x) => x.id === exId);
          if (!exDef) return;
          const val = setupInput.value;
          exDef.setupNote = val;
          // Sincroniza nota de ajuste si el ejercicio está vinculado entre días (ej. Elevaciones laterales Mié↔Sáb)
          if (exDef.exerciseKey) {
            state.routine.forEach((d) => {
              (d.exercises || []).forEach((other) => {
                if (other.exerciseKey === exDef.exerciseKey) {
                  other.setupNote = val;
                }
              });
            });
          }
          const pill = container.querySelector(`[data-setup-pill="${exId}"]`);
          if (pill) {
            if (val.trim()) {
              pill.hidden = false;
              pill.textContent = `AJUSTE: ${val.trim()}`;
            } else {
              pill.hidden = true;
            }
          }
          GymApp.save();
          return;
        }

        // Set weight/reps input
        const setInput = e.target.closest('.set-input');
        if (setInput) {
          const exId = setInput.dataset.exId;
          const setIdx = parseInt(setInput.dataset.setIdx, 10);
          const field = setInput.dataset.field;
          const rows = draft.exercises[exId];
          if (!rows || !rows[setIdx]) return;

          if (!draft.active) {
            draft.active = true;
            draft.startedAt = Date.now();
            if (GymApp.wakeLock) GymApp.wakeLock.sync();
          }

          if (field === 'weight') {
            rows[setIdx].weight = setInput.value;
            const exDef = dayDef.exercises.find((x) => x.id === exId);
            const slot = container.querySelector(`[data-fill-slot="${exId}"]`);
            if (slot && exDef) {
              slot.innerHTML = renderFillBannerHtml(exDef, rows);
            }
            const loadBtn = container.querySelector(`[data-load-target-btn="${exId}"]`);
            if (loadBtn) {
              loadBtn.hidden = rows.some((r) => U.parseDecimal(r.weight) !== null);
            }
          } else if (field === 'reps') {
            rows[setIdx].reps = setInput.value;
          }
          GymApp.save();
          return;
        }

        // Activity fields (minutes, meters, note)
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
          if (!draft.active) {
            draft.active = true;
            draft.startedAt = Date.now();
            if (GymApp.wakeLock) GymApp.wakeLock.sync();
          }
          GymApp.save();
        }
      });

      // Optional automatic empty-set fill on Set 1 blur when pref enabled
      container.addEventListener('change', (e) => {
        const state = GymApp.state;
        const setInput = e.target.closest('.set-input[data-field="weight"]');
        if (!setInput) return;
        const setIdx = parseInt(setInput.dataset.setIdx, 10);
        if (setIdx !== 0 || !state.prefs.autoFillEmptySets) return;

        const dayDef = state.routine.find((d) => d.id === state.ui.activeDayId);
        if (!dayDef) return;
        const draft = ensureDraft(state, dayDef);
        const exId = setInput.dataset.exId;
        const rows = draft.exercises[exId];
        const val = U.parseDecimal(setInput.value);
        if (val === null || !rows) return;

        let changed = false;
        for (let i = 1; i < rows.length; i++) {
          if (U.parseDecimal(rows[i].weight) === null) {
            rows[i].weight = U.formatInputWeight(val);
            changed = true;
          }
        }
        if (changed) {
          GymApp.save();
          GymApp.render();
          GymApp.toast(`Peso fijo ${U.formatInputWeight(val)} aplicado a series vacías`);
        }
      });

      // Click delegation
      container.addEventListener('click', (e) => {
        const state = GymApp.state;
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;
        const dayDef = state.routine.find((d) => d.id === state.ui.activeDayId);
        if (!dayDef) return;
        const draft = ensureDraft(state, dayDef);

        if (action === 'select-day') {
          stopPlankTimerIfAny();
          state.ui.activeDayId = btn.dataset.dayId;
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'start-session') {
          draft.active = true;
          draft.startedAt = Date.now();
          GymApp.save();
          if (GymApp.wakeLock) GymApp.wakeLock.sync();
          GymApp.render();
          GymApp.toast(`Sesión iniciada: ${dayDef.dow} · ${dayDef.shortLabel}`);
          return;
        }

        if (action === 'discard-draft') {
          stopPlankTimerIfAny();
          delete state.drafts[dayDef.id];
          dayDef.exercises.forEach((ex) => {
            delete collapsedMap[ex.id];
          });
          GymApp.save();
          if (GymApp.wakeLock) GymApp.wakeLock.sync();
          GymApp.render();
          GymApp.toast('Borrador reiniciado');
          return;
        }

        if (action === 'toggle-collapse') {
          const exId = btn.dataset.exId;
          collapsedMap[exId] = !collapsedMap[exId];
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
          GymApp.toast(`Peso fijo (${formatted}) copiado a series vacías`);
          return;
        }

        if (action === 'load-target-weight') {
          const exId = btn.dataset.exId;
          const weightVal = parseFloat(btn.dataset.weight);
          const rows = draft.exercises[exId];
          if (!rows || !Number.isFinite(weightVal)) return;
          const formatted = U.formatInputWeight(weightVal);
          rows.forEach((r) => {
            r.weight = formatted;
          });
          if (!draft.active) {
            draft.active = true;
            draft.startedAt = Date.now();
            if (GymApp.wakeLock) GymApp.wakeLock.sync();
          }
          GymApp.save();
          GymApp.render();
          return;
        }

        // Micro-stepper − / + reps sin abrir teclado iOS
        if (action === 'step-reps') {
          const exId = btn.dataset.exId;
          const setIdx = parseInt(btn.dataset.setIdx, 10);
          const delta = parseInt(btn.dataset.delta, 10) || 0;
          const exDef = dayDef.exercises.find((x) => x.id === exId);
          const rows = draft.exercises[exId];
          if (!exDef || !rows || !rows[setIdx]) return;

          const row = rows[setIdx];
          const current = U.parseIntSafe(row.reps);
          let nextVal;
          if (current !== null) {
            nextVal = Math.max(1, current + delta);
          } else {
            const exState = GymApp.engine.getExerciseState(exDef, state.history, { includeLinked: true });
            const { ghostReps } = getGhostForSet(exDef, exState, setIdx);
            const base = ghostReps !== null ? ghostReps : exDef.repMin || 8;
            nextVal = ghostReps !== null ? Math.max(1, base + delta) : base;
          }

          row.reps = nextVal;
          if (!draft.active) {
            draft.active = true;
            draft.startedAt = Date.now();
            if (GymApp.wakeLock) GymApp.wakeLock.sync();
          }
          GymApp.save();
          const inp = container.querySelector(
            `.set-input[data-ex-id="${exId}"][data-set-idx="${setIdx}"][data-field="reps"]`
          );
          if (inp) inp.value = String(nextVal);
          return;
        }

        if (action === 'toggle-set') {
          const exId = btn.dataset.exId;
          const setIdx = parseInt(btn.dataset.setIdx, 10);
          const exDef = dayDef.exercises.find((x) => x.id === exId);
          const rows = draft.exercises[exId];
          if (!exDef || !rows || !rows[setIdx]) return;

          const row = rows[setIdx];
          if (!row.done) {
            const exState = GymApp.engine.getExerciseState(exDef, state.history, { includeLinked: true });
            const { ghostWeight, ghostReps } = getGhostForSet(exDef, exState, setIdx);

            // 1 toque: si el campo de reps está vacío y existe valor fantasma de la sesión previa, lo adopta
            let repsNum = U.parseIntSafe(row.reps);
            if (repsNum === null && ghostReps !== null) {
              repsNum = ghostReps;
            }
            if (repsNum === null) {
              GymApp.toast(
                exDef.type === 'time'
                  ? 'Introduce los segundos realizados'
                  : 'Introduce las repeticiones o usa − / +'
              );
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
                GymApp.toast('Introduce el peso utilizado (kg)');
                const inp = container.querySelector(
                  `.set-input[data-ex-id="${exId}"][data-set-idx="${setIdx}"][data-field="weight"]`
                );
                if (inp) inp.focus();
                return;
              }
              row.weight = wNum;
            }

            row.done = true;
            if (!draft.active) {
              draft.active = true;
              draft.startedAt = Date.now();
            }

            // Auto-start rest timer if enabled
            if (state.prefs.autoStartRest && exDef.restSec > 0) {
              GymApp.timer.start(exDef.restSec, exDef.name);
            }

            // Auto-colapsar ejercicio al completar todas sus series
            const allDoneNow = rows.every((r) => r.done);
            let nextExToFocus = null;
            if (allDoneNow && state.prefs.autoCollapseDone) {
              collapsedMap[exId] = true;
              const currIdx = dayDef.exercises.findIndex((x) => x.id === exId);
              for (let k = currIdx + 1; k < dayDef.exercises.length; k++) {
                const cand = dayDef.exercises[k];
                if (cand.type === 'activity') {
                  if (!(draft.activities[cand.id] && draft.activities[cand.id].done)) {
                    nextExToFocus = cand.id;
                    break;
                  }
                } else {
                  const candRows = draft.exercises[cand.id] || [];
                  if (!candRows.every((r) => r.done)) {
                    nextExToFocus = cand.id;
                    break;
                  }
                }
              }
            }

            GymApp.save();
            if (GymApp.wakeLock) GymApp.wakeLock.sync();
            GymApp.render();

            if (nextExToFocus) {
              const targetEl = document.querySelector(
                `[data-ex-card="${nextExToFocus}"], [data-act-card="${nextExToFocus}"]`
              );
              if (targetEl && typeof targetEl.scrollIntoView === 'function') {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }
            }
            return;
          } else {
            row.done = false;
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
            if (!draft.active) {
              draft.active = true;
              draft.startedAt = Date.now();
              if (GymApp.wakeLock) GymApp.wakeLock.sync();
            }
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
                const sec = Math.floor((Date.now() - startTime) / 1000);
                targetBtn.textContent = `${sec}s · PARAR`;
              }, 250)
            };
            GymApp.render();
          }
          return;
        }

        if (action === 'start-ex-rest') {
          const rest = parseInt(btn.dataset.rest, 10) || 90;
          const label = btn.dataset.label || 'Descanso';
          GymApp.timer.start(rest, label);
          return;
        }

        if (action === 'add-set') {
          const exId = btn.dataset.exId;
          const rows = draft.exercises[exId];
          if (!rows) return;
          const lastW = rows.length ? rows[rows.length - 1].weight : '';
          rows.push({ weight: lastW, reps: '', done: false });
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'remove-set') {
          const exId = btn.dataset.exId;
          const rows = draft.exercises[exId];
          if (!rows || rows.length <= 1) return;
          rows.pop();
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'toggle-act-done') {
          const exId = btn.dataset.exId;
          const act = draft.activities[exId];
          if (!act) return;
          act.done = !act.done;
          if (!draft.active && act.done) {
            draft.active = true;
            draft.startedAt = Date.now();
            if (GymApp.wakeLock) GymApp.wakeLock.sync();
          }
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
          dayDef.exercises.forEach((ex) => {
            if (ex.type === 'activity') return;
            const rows = draft.exercises[ex.id] || [];
            rows.forEach((r) => {
              r.weight = U.parseDecimal(r.weight);
              r.reps = U.parseIntSafe(r.reps);
            });
          });

          const record = GymApp.engine.buildSessionRecord(dayDef, draft, state.history);
          if (record.completedSetsTotal === 0 && record.activities.length === 0) {
            GymApp.toast('Marca al menos una serie o actividad completada');
            return;
          }

          state.history.push(record);

          // Calibrado automático: guarda peso base en rutina para ejercicios que estaban "Pendiente"
          if (record.calibrated && record.calibrated.length) {
            record.calibrated.forEach((c) => {
              const targetEx = dayDef.exercises.find((x) => x.id === c.exerciseId);
              if (targetEx) {
                targetEx.targetWeight = c.weight;
              }
            });
          }

          // Sync Piscina / Pádel automatically to today's Diario habits
          if (record.activities.length > 0) {
            const dk = record.dateKey;
            if (!state.dailyLogs[dk]) {
              state.dailyLogs[dk] = {
                steps: 0,
                stepMode: state.prefs.defaultStepMode || 'exams',
                pool: false,
                padel: false,
                bodyWeight: null
              };
            }
            record.activities.forEach((a) => {
              if (a.activityType === 'pool') state.dailyLogs[dk].pool = true;
              if (a.activityType === 'padel') state.dailyLogs[dk].padel = true;
            });
          }

          delete state.drafts[dayDef.id];
          dayDef.exercises.forEach((ex) => {
            delete collapsedMap[ex.id];
          });
          GymApp.timer.stop(true);
          GymApp.save();
          if (GymApp.wakeLock) GymApp.wakeLock.sync();
          GymApp.render();
          showSummaryModal(record);
        }
      });
    }
  };
})();
