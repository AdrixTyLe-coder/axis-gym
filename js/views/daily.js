/* ==========================================================================
   js/views/daily.js — Vista 2: DIARIO personalizable (v2.0)
   - Meta diaria única de pasos editable en 1 toque.
   - Actividades extra personalizables (+ Añadir / borrar), colapsado si vacío.
   - Peso corporal opcional + media 7d y calendario semanal/mensual.
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  let editingGoal = false;
  let addingActivity = false;

  function readDayLog(state, dateKey) {
    if (state.dailyLogs[dateKey]) {
      const existing = state.dailyLogs[dateKey];
      return {
        steps: existing.steps || 0,
        bodyWeight: existing.bodyWeight !== undefined ? existing.bodyWeight : null,
        activities: existing.activities || {}
      };
    }
    return {
      steps: 0,
      bodyWeight: null,
      activities: {}
    };
  }

  function getDayLog(state, dateKey) {
    if (!state.dailyLogs[dateKey]) {
      state.dailyLogs[dateKey] = readDayLog(state, dateKey);
    }
    state.dailyLogs[dateKey].activities = state.dailyLogs[dateKey].activities || {};
    return state.dailyLogs[dateKey];
  }

  function isStepGoalMet(log, stepGoal) {
    if (!log || !log.steps) return false;
    return log.steps >= (stepGoal || 8000);
  }

  function hasAnyActivity(log) {
    if (!log) return false;
    if (log.activities && Object.values(log.activities).some(Boolean)) return true;
    return Boolean(log.pool || log.padel);
  }

  function getWeeklyWeightAvg(state, selectedDateKey) {
    const U = GymApp.utils;
    const vals = [];
    for (let i = 0; i < 7; i++) {
      const k = U.shiftDateKey(selectedDateKey, -i);
      const log = state.dailyLogs[k];
      if (log && log.bodyWeight !== null && Number.isFinite(log.bodyWeight) && log.bodyWeight > 0) {
        vals.push(log.bodyWeight);
      }
    }
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  }

  function buildTrainedDateSet(state) {
    const set = new Set();
    (state.history || []).forEach((s) => set.add(s.dateKey));
    return set;
  }

  function renderCalendarCells(state, selectedDateKey, calMode) {
    const U = GymApp.utils;
    const todayKey = U.toDateKey();
    const trainedSet = buildTrainedDateSet(state);
    const goal = state.stepGoal || 8000;
    const cells = [];

    if (calMode === 'week') {
      const monday = U.getWeekMonday(selectedDateKey);
      for (let i = 0; i < 7; i++) {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        cells.push({ dateKey: U.toDateKey(d), dayNum: d.getDate(), outside: false });
      }
    } else {
      const selDate = U.fromDateKey(selectedDateKey);
      const year = selDate.getFullYear();
      const month = selDate.getMonth();
      const firstOfMonth = new Date(year, month, 1, 12, 0, 0);
      const startDow = firstOfMonth.getDay();
      const offset = startDow === 0 ? 6 : startDow - 1;
      const daysInMonth = new Date(year, month + 1, 0).getDate();
      const totalCells = Math.ceil((offset + daysInMonth) / 7) * 7;

      for (let i = 0; i < totalCells; i++) {
        const d = new Date(year, month, 1 - offset + i, 12, 0, 0);
        cells.push({
          dateKey: U.toDateKey(d),
          dayNum: d.getDate(),
          outside: d.getMonth() !== month
        });
      }
    }

    return cells
      .map((c) => {
        const log = state.dailyLogs[c.dateKey];
        const hasTrain = trainedSet.has(c.dateKey);
        const hasSteps = isStepGoalMet(log, goal);
        const hasAct = hasAnyActivity(log);

        const cls = [
          'cal-cell',
          c.outside ? 'is-outside' : '',
          c.dateKey === todayKey ? 'is-today' : '',
          c.dateKey === selectedDateKey ? 'is-selected' : ''
        ]
          .filter(Boolean)
          .join(' ');

        return `
          <button type="button" class="${cls}" data-daily-action="pick-date" data-date="${c.dateKey}">
            <span class="cal-cell__num num">${c.dayNum}</span>
            <span class="cal-cell__dots">
              ${hasTrain ? '<span class="cal-dot cal-dot--train"></span>' : ''}
              ${hasSteps ? '<span class="cal-dot cal-dot--steps"></span>' : ''}
              ${hasAct ? '<span class="cal-dot cal-dot--sport"></span>' : ''}
            </span>
          </button>
        `;
      })
      .join('');
  }

  function updateStepsDomInPlace(container, log, stepGoal) {
    const U = GymApp.utils;
    const goal = Math.max(1000, stepGoal || 8000);
    const steps = log.steps || 0;
    const pct = Math.min(100, (steps / goal) * 100);

    let barStateClass = '';
    let statusBadge = `-${U.formatNum(Math.max(0, goal - steps), 0)}`;
    let badgeClass = 'pill--neutral';

    if (steps >= goal) {
      barStateClass = 'is-top';
      statusBadge = 'Meta OK';
      badgeClass = 'pill--lime';
    } else if (steps >= goal * 0.7) {
      barStateClass = 'is-close';
      badgeClass = 'pill--warn';
    }

    const bigEl = container.querySelector('#daily-steps-big');
    const badgeEl = container.querySelector('#daily-steps-badge');
    const fillEl = container.querySelector('#daily-steps-fill');

    if (bigEl) bigEl.textContent = U.formatNum(steps, 0);
    if (badgeEl) {
      badgeEl.textContent = statusBadge;
      badgeEl.className = `pill num ${badgeClass}`;
    }
    if (fillEl) {
      fillEl.style.width = `${pct.toFixed(1)}%`;
      fillEl.className = `steps-bar__fill ${barStateClass}`;
    }
  }

  GymApp.views = GymApp.views || {};
  GymApp.views.daily = {
    render(container, state) {
      const U = GymApp.utils;
      const todayKey = U.toDateKey();
      const selectedDateKey = state.ui.selectedDateKey || todayKey;
      const calMode = state.ui.calendarMode || 'week';
      const stepGoal = state.stepGoal || 8000;
      const log = readDayLog(state, selectedDateKey);
      const avg7d = getWeeklyWeightAvg(state, selectedDateKey);
      const selDateObj = U.fromDateKey(selectedDateKey);
      const customActs = state.customActivities || [];

      const activitiesListHtml = customActs
        .map((act) => {
          const isOn = Boolean(log.activities && log.activities[act.id]);
          return `
            <div class="clean-row">
              <span class="clean-row__title">${U.escapeHtml(act.name)}</span>
              <div style="display:flex;align-items:center;gap:10px;">
                <button type="button" class="ed-icon-btn ed-icon-btn--del" style="width:34px;height:34px;min-height:34px;" data-daily-action="remove-custom-act" data-act-id="${act.id}" aria-label="Eliminar ${U.escapeHtml(act.name)}">×</button>
                <button type="button" class="switch ${isOn ? 'is-on' : ''}" data-daily-action="toggle-custom-act" data-act-id="${act.id}" role="switch" aria-checked="${isOn ? 'true' : 'false'}" aria-label="${U.escapeHtml(act.name)}">
                  <span class="switch__thumb"></span>
                </button>
              </div>
            </div>
          `;
        })
        .join('');

      container.innerHTML = `
        <section class="date-nav">
          <button type="button" class="date-nav__btn" data-daily-action="shift-day" data-delta="-1" aria-label="Día anterior">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M15 18l-6-6 6-6"></path></svg>
          </button>
          <button type="button" class="date-nav__center" data-daily-action="go-today">
            <span class="date-nav__main num">${U.escapeHtml(U.formatDateShort(selectedDateKey))}</span>
            ${selectedDateKey === todayKey ? '<span class="date-nav__sub">Hoy</span>' : ''}
          </button>
          <button type="button" class="date-nav__btn" data-daily-action="shift-day" data-delta="1" aria-label="Día siguiente">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 18l6-6-6-6"></path></svg>
          </button>
        </section>

        <!-- Pasos con meta única editable en 1 toque -->
        <section class="card stack-md">
          <div class="row-between">
            <span class="title-md">Pasos</span>
            <div style="display:flex;align-items:center;gap:6px;">
              <button type="button" class="goal-edit-pill num" data-daily-action="toggle-edit-goal">
                Meta ${U.formatNum(stepGoal, 0)} ✎
              </button>
              <span id="daily-steps-badge" class="pill pill--neutral num">...</span>
            </div>
          </div>

          ${editingGoal ? `
            <form id="form-step-goal" class="inline-form-row">
              <input id="input-step-goal" type="text" inputmode="numeric" pattern="[0-9]*" class="field-input num" value="${stepGoal}" aria-label="Nueva meta diaria de pasos" />
              <button type="submit" class="btn btn--primary" style="padding:0 16px;">OK</button>
            </form>
          ` : ''}

          <div class="steps-hero">
            <span class="steps-big num" id="daily-steps-big">${U.formatNum(log.steps || 0, 0)}</span>
            <span class="label-sm num">/ ${U.formatNum(stepGoal, 0)}</span>
          </div>

          <div class="steps-bar">
            <div class="steps-bar__fill" id="daily-steps-fill" style="width:0%;"></div>
          </div>

          <input
            id="input-daily-steps"
            type="text"
            inputmode="numeric"
            pattern="[0-9]*"
            autocomplete="off"
            class="field-input num"
            placeholder="Introducir pasos"
            aria-label="Pasos totales"
            value="${log.steps ? String(log.steps) : ''}"
          />

          <div class="quick-chips">
            <button type="button" class="quick-chip num" data-daily-action="add-steps" data-amount="500">+500</button>
            <button type="button" class="quick-chip num" data-daily-action="add-steps" data-amount="1000">+1.000</button>
            <button type="button" class="quick-chip num" data-daily-action="add-steps" data-amount="2500">+2.500</button>
            <button type="button" class="quick-chip num" data-daily-action="add-steps" data-amount="-500">-500</button>
          </div>
        </section>

        <!-- Actividades extra personalizables (compacto si está vacío) -->
        <section class="card ${customActs.length || addingActivity ? 'stack-sm' : 'card--compact'}">
          <div class="row-between">
            <span class="title-md">Actividades</span>
            <button type="button" class="goal-edit-pill" data-daily-action="toggle-add-act">
              ${addingActivity ? 'Cerrar' : '+ Añadir'}
            </button>
          </div>

          ${addingActivity ? `
            <form id="form-add-custom-act" class="inline-form-row">
              <input id="input-new-custom-act" type="text" class="field-input" placeholder="Ej. Caminar, Pilates, Correr..." required />
              <button type="submit" class="btn btn--primary" style="padding:0 16px;">Añadir</button>
            </form>
          ` : ''}

          ${customActs.length ? `<div>${activitiesListHtml}</div>` : ''}
        </section>

        <!-- Peso corporal opcional -->
        <section class="card card--compact">
          <div class="clean-row" style="min-height:48px;padding:0;">
            <div>
              <div class="clean-row__title">Peso corporal</div>
              <div class="clean-row__meta num" id="daily-weight-avg">${avg7d !== null ? `Media 7d: ${U.formatNum(avg7d, 1)} kg` : ''}</div>
            </div>
            <div class="weight-inline">
              <input
                id="input-daily-weight"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                class="field-input num"
                placeholder="70,0"
                value="${log.bodyWeight !== null && log.bodyWeight !== undefined ? U.escapeHtml(U.formatInputWeight(log.bodyWeight)) : ''}"
                aria-label="Peso corporal"
              />
              <span class="label-sm">kg</span>
            </div>
          </div>
        </section>

        <!-- Calendario minimalista -->
        <section class="card stack-md">
          <div class="row-between">
            <span class="title-md">${U.escapeHtml(U.formatMonthYear(selDateObj.getFullYear(), selDateObj.getMonth()))}</span>
            <div class="seg-pill" style="width:150px;">
              <button type="button" class="seg-pill__btn ${calMode === 'week' ? 'is-active' : ''}" style="min-height:38px;" data-daily-action="set-cal-mode" data-cal="week">Semana</button>
              <button type="button" class="seg-pill__btn ${calMode === 'month' ? 'is-active' : ''}" style="min-height:38px;" data-daily-action="set-cal-mode" data-cal="month">Mes</button>
            </div>
          </div>

          <div>
            <div class="cal-weekdays">
              <span class="cal-weekday">L</span>
              <span class="cal-weekday">M</span>
              <span class="cal-weekday">X</span>
              <span class="cal-weekday">J</span>
              <span class="cal-weekday">V</span>
              <span class="cal-weekday">S</span>
              <span class="cal-weekday">D</span>
            </div>
            <div class="cal-grid">
              ${renderCalendarCells(state, selectedDateKey, calMode)}
            </div>
          </div>

          <div class="cal-legend">
            <span class="cal-legend__item"><span class="cal-dot cal-dot--train"></span>Entreno</span>
            <span class="cal-legend__item"><span class="cal-dot cal-dot--steps"></span>Pasos</span>
            <span class="cal-legend__item"><span class="cal-dot cal-dot--sport"></span>Actividad</span>
          </div>
        </section>
      `;

      updateStepsDomInPlace(container, log, stepGoal);
    },

    bindEvents(container) {
      const U = GymApp.utils;

      container.addEventListener('submit', (e) => {
        const state = GymApp.state;
        if (e.target.id === 'form-step-goal') {
          e.preventDefault();
          const val = U.parseIntSafe(container.querySelector('#input-step-goal').value);
          if (val && val >= 1000) {
            state.stepGoal = val;
            editingGoal = false;
            GymApp.save();
            GymApp.render();
          }
          return;
        }

        if (e.target.id === 'form-add-custom-act') {
          e.preventDefault();
          const inp = container.querySelector('#input-new-custom-act');
          const name = (inp && inp.value ? inp.value : '').trim();
          if (!name) return;
          state.customActivities = state.customActivities || [];
          state.customActivities.push({ id: U.uid('act'), name });
          addingActivity = false;
          GymApp.save();
          GymApp.render();
        }
      });

      container.addEventListener('input', (e) => {
        const state = GymApp.state;
        const dateKey = state.ui.selectedDateKey || U.toDateKey();
        const log = getDayLog(state, dateKey);

        if (e.target.id === 'input-daily-steps') {
          log.steps = U.parseIntSafe(e.target.value) || 0;
          GymApp.save();
          updateStepsDomInPlace(container, log, state.stepGoal);
          return;
        }

        if (e.target.id === 'input-daily-weight') {
          log.bodyWeight = U.parseDecimal(e.target.value);
          GymApp.save();
          const avg = getWeeklyWeightAvg(state, dateKey);
          const avgEl = container.querySelector('#daily-weight-avg');
          if (avgEl) avgEl.textContent = avg !== null ? `Media 7d: ${U.formatNum(avg, 1)} kg` : '';
        }
      });

      container.addEventListener('change', (e) => {
        if (e.target.id === 'input-daily-steps') {
          GymApp.render();
        }
      });

      container.addEventListener('click', (e) => {
        const state = GymApp.state;
        const btn = e.target.closest('[data-daily-action]');
        if (!btn) return;
        const action = btn.dataset.dailyAction;
        const dateKey = state.ui.selectedDateKey || U.toDateKey();

        if (action === 'shift-day') {
          state.ui.selectedDateKey = U.shiftDateKey(dateKey, parseInt(btn.dataset.delta, 10) || 0);
          GymApp.save();
          GymApp.render();
          return;
        }
        if (action === 'go-today') {
          state.ui.selectedDateKey = U.toDateKey();
          GymApp.save();
          GymApp.render();
          return;
        }
        if (action === 'pick-date') {
          state.ui.selectedDateKey = btn.dataset.date;
          GymApp.save();
          GymApp.render();
          return;
        }
        if (action === 'toggle-edit-goal') {
          editingGoal = !editingGoal;
          GymApp.render();
          return;
        }
        if (action === 'toggle-add-act') {
          addingActivity = !addingActivity;
          GymApp.render();
          return;
        }
        if (action === 'add-steps') {
          const log = getDayLog(state, dateKey);
          log.steps = Math.max(0, (log.steps || 0) + (parseInt(btn.dataset.amount, 10) || 0));
          GymApp.save();
          GymApp.render();
          return;
        }
        if (action === 'toggle-custom-act') {
          const log = getDayLog(state, dateKey);
          const id = btn.dataset.actId;
          log.activities[id] = !log.activities[id];
          GymApp.save();
          GymApp.render();
          return;
        }
        if (action === 'remove-custom-act') {
          if (!btn.dataset.confirmed) {
            btn.dataset.confirmed = '1';
            btn.textContent = '¿?';
            return;
          }
          const id = btn.dataset.actId;
          state.customActivities = (state.customActivities || []).filter((a) => a.id !== id);
          GymApp.save();
          GymApp.render();
          return;
        }
        if (action === 'set-cal-mode') {
          state.ui.calendarMode = btn.dataset.cal;
          GymApp.save();
          GymApp.render();
        }
      });
    }
  };
})();
