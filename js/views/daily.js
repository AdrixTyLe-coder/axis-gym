/* ==========================================================================
   js/views/daily.js — Vista 2: DIARIO (HÁBITOS)
   Pasos con modo Exámenes (7.500–8.500) vs Vacaciones (10.000–12.000),
   checkboxes rápidos (Piscina, Pádel), peso corporal opcional + media 7d,
   y calendario minimalista semanal/mensual.
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  function readDayLog(state, dateKey) {
    if (state.dailyLogs[dateKey]) return state.dailyLogs[dateKey];
    return {
      steps: 0,
      stepMode: state.prefs.defaultStepMode || 'exams',
      pool: false,
      padel: false,
      bodyWeight: null
    };
  }

  function getDayLog(state, dateKey) {
    if (!state.dailyLogs[dateKey]) {
      state.dailyLogs[dateKey] = readDayLog(state, dateKey);
    }
    return state.dailyLogs[dateKey];
  }

  function isStepGoalMet(log) {
    if (!log || !log.steps) return false;
    const mode = GymApp.STEP_MODES[log.stepMode] || GymApp.STEP_MODES.exams;
    return log.steps >= mode.min;
  }

  function getWeeklyWeightStats(state, selectedDateKey) {
    const U = GymApp.utils;
    const currVals = [];
    const prevVals = [];
    for (let i = 0; i < 7; i++) {
      const k = U.shiftDateKey(selectedDateKey, -i);
      const log = state.dailyLogs[k];
      if (log && log.bodyWeight !== null && Number.isFinite(log.bodyWeight) && log.bodyWeight > 0) {
        currVals.push(log.bodyWeight);
      }
      const pk = U.shiftDateKey(selectedDateKey, -(i + 7));
      const plog = state.dailyLogs[pk];
      if (plog && plog.bodyWeight !== null && Number.isFinite(plog.bodyWeight) && plog.bodyWeight > 0) {
        prevVals.push(plog.bodyWeight);
      }
    }
    const avg = currVals.length ? currVals.reduce((a, b) => a + b, 0) / currVals.length : null;
    const prevAvg = prevVals.length ? prevVals.reduce((a, b) => a + b, 0) / prevVals.length : null;
    const delta = avg !== null && prevAvg !== null ? avg - prevAvg : null;
    return { avg, delta, count: currVals.length };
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
      const startDow = firstOfMonth.getDay(); // 0=Sun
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
        const hasSteps = isStepGoalMet(log);
        const hasSport = Boolean(log && (log.pool || log.padel));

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
            <span class="cal-cell__num">${c.dayNum}</span>
            <span class="cal-cell__dots">
              ${hasTrain ? '<span class="cal-dot cal-dot--train" title="Entreno"></span>' : ''}
              ${hasSteps ? '<span class="cal-dot cal-dot--steps" title="Pasos cumplidos"></span>' : ''}
              ${hasSport ? '<span class="cal-dot cal-dot--sport" title="Piscina o Pádel"></span>' : ''}
            </span>
          </button>
        `;
      })
      .join('');
  }

  function updateStepsDomInPlace(container, log) {
    const U = GymApp.utils;
    const mode = GymApp.STEP_MODES[log.stepMode] || GymApp.STEP_MODES.exams;
    const steps = log.steps || 0;
    const pct = Math.min(100, (steps / mode.max) * 100);
    const minMarkPct = (mode.min / mode.max) * 100;

    let barStateClass = '';
    let statusBadge = 'PENDIENTE';
    let badgeClass = 'badge--neutral';

    if (steps >= mode.max) {
      barStateClass = 'is-top';
      statusBadge = 'TOPE SUPERADO';
      badgeClass = 'badge--increase';
    } else if (steps >= mode.min) {
      barStateClass = 'is-met';
      statusBadge = 'META CUMPLIDA';
      badgeClass = 'badge--progress';
    } else if (steps >= mode.min * 0.7) {
      barStateClass = 'is-close';
      statusBadge = `FALTAN ${U.formatNum(mode.min - steps, 0)}`;
      badgeClass = 'badge--fatigue';
    } else {
      statusBadge = `FALTAN ${U.formatNum(mode.min - steps, 0)}`;
    }

    const bigEl = container.querySelector('#daily-steps-big');
    const badgeEl = container.querySelector('#daily-steps-badge');
    const fillEl = container.querySelector('#daily-steps-fill');
    const markEl = container.querySelector('#daily-steps-min-mark');

    if (bigEl) bigEl.textContent = U.formatNum(steps, 0);
    if (badgeEl) {
      badgeEl.textContent = statusBadge;
      badgeEl.className = `badge ${badgeClass}`;
    }
    if (fillEl) {
      fillEl.style.width = `${pct.toFixed(1)}%`;
      fillEl.className = `steps-bar__fill ${barStateClass}`;
    }
    if (markEl) {
      markEl.style.left = `${minMarkPct.toFixed(1)}%`;
    }
  }

  GymApp.views = GymApp.views || {};
  GymApp.views.daily = {
    render(container, state) {
      const U = GymApp.utils;
      const todayKey = U.toDateKey();
      const selectedDateKey = state.ui.selectedDateKey || todayKey;
      const calMode = state.ui.calendarMode || 'week';
      const log = readDayLog(state, selectedDateKey);
      const mode = GymApp.STEP_MODES[log.stepMode] || GymApp.STEP_MODES.exams;
      const weightStats = getWeeklyWeightStats(state, selectedDateKey);
      const selDateObj = U.fromDateKey(selectedDateKey);

      const sessionsOnDate = (state.history || []).filter((s) => s.dateKey === selectedDateKey);
      const weightTrendText =
        weightStats.avg !== null
          ? `Media 7d: ${U.formatNum(weightStats.avg, 1)} kg${
              weightStats.delta !== null
                ? ` · Δ ${weightStats.delta > 0 ? '+' : ''}${U.formatNum(weightStats.delta, 1)} kg`
                : ''
            }`
          : 'Opcional · sin tendencia 7d todavía';

      container.innerHTML = `
        <!-- Date Selector -->
        <section class="date-nav">
          <button type="button" class="btn btn--ghost btn--compact mono" data-daily-action="shift-day" data-delta="-1" aria-label="Día anterior">&lt;</button>
          <button type="button" class="date-nav__center" data-daily-action="go-today">
            <span class="date-nav__main">${U.escapeHtml(U.formatDateShort(selectedDateKey))}</span>
            <span class="date-nav__sub">${selectedDateKey === todayKey ? 'HOY' : 'TOCA PARA VOLVER A HOY'}</span>
          </button>
          <button type="button" class="btn btn--ghost btn--compact mono" data-daily-action="shift-day" data-delta="1" aria-label="Día siguiente">&gt;</button>
        </section>

        <!-- Steps Tracker -->
        <section class="card stack-md">
          <div class="row-between">
            <span class="kicker">RASTREADOR DE PASOS</span>
            <span id="daily-steps-badge" class="badge badge--neutral">...</span>
          </div>

          <div class="segmented" role="group" aria-label="Modo de objetivo de pasos">
            <button type="button" class="segmented__btn ${log.stepMode === 'exams' ? 'is-active' : ''}" data-daily-action="set-step-mode" data-mode="exams">
              <span>Época de exámenes</span>
              <span class="segmented__sub">7.500 – 8.500</span>
            </button>
            <button type="button" class="segmented__btn ${log.stepMode === 'vacation' ? 'is-active' : ''}" data-daily-action="set-step-mode" data-mode="vacation">
              <span>Vacaciones</span>
              <span class="segmented__sub">10.000 – 12.000</span>
            </button>
          </div>

          <div class="steps-readout">
            <span class="steps-big" id="daily-steps-big">${U.formatNum(log.steps || 0, 0)}</span>
            <span class="steps-goal">META ${U.escapeHtml(mode.rangeLabel)}</span>
          </div>

          <div class="steps-bar">
            <div class="steps-bar__fill" id="daily-steps-fill" style="width:0%;"></div>
            <div class="steps-bar__min-mark" id="daily-steps-min-mark" title="Mínimo objetivo"></div>
          </div>

          <div>
            <label class="field-label" for="input-daily-steps">Introducir pasos totales</label>
            <input
              id="input-daily-steps"
              type="text"
              inputmode="numeric"
              pattern="[0-9]*"
              autocomplete="off"
              class="field-input mono"
              placeholder="Ej. 8200"
              value="${log.steps ? String(log.steps) : ''}"
            />
          </div>

          <div class="quick-chips">
            <button type="button" class="quick-chip" data-daily-action="add-steps" data-amount="500">+500</button>
            <button type="button" class="quick-chip" data-daily-action="add-steps" data-amount="1000">+1.000</button>
            <button type="button" class="quick-chip" data-daily-action="add-steps" data-amount="2500">+2.500</button>
            <button type="button" class="quick-chip" data-daily-action="add-steps" data-amount="-500">-500</button>
          </div>
        </section>

        <!-- Daily Quick Habits & Optional Bodyweight -->
        <section class="card">
          <div class="kicker" style="margin-bottom:6px;">REGISTRO DEL DÍA</div>

          <div class="habit-row">
            <div class="habit-row__info">
              <span class="habit-row__title">Piscina</span>
              <span class="habit-row__sub">Nado continuo / recuperación activa</span>
            </div>
            <button type="button" class="toggle-box ${log.pool ? 'is-on' : ''}" data-daily-action="toggle-habit" data-habit="pool" aria-pressed="${log.pool ? 'true' : 'false'}">
              ${log.pool ? 'SÍ' : 'NO'}
            </button>
          </div>

          <div class="habit-row">
            <div class="habit-row__info">
              <span class="habit-row__title">Pádel</span>
              <span class="habit-row__sub">Partido o sesión en pista</span>
            </div>
            <button type="button" class="toggle-box ${log.padel ? 'is-on' : ''}" data-daily-action="toggle-habit" data-habit="padel" aria-pressed="${log.padel ? 'true' : 'false'}">
              ${log.padel ? 'SÍ' : 'NO'}
            </button>
          </div>

          <div class="habit-row">
            <div class="habit-row__info">
              <span class="habit-row__title">Peso corporal</span>
              <span class="habit-row__sub" id="daily-weight-trend">${U.escapeHtml(weightTrendText)}</span>
            </div>
            <div class="weight-inline">
              <input
                id="input-daily-weight"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                class="field-input"
                placeholder="70,0"
                value="${log.bodyWeight !== null && log.bodyWeight !== undefined ? U.escapeHtml(U.formatInputWeight(log.bodyWeight)) : ''}"
                aria-label="Peso corporal en kilogramos"
              />
              <span class="mono text-muted" style="font-size:12px;">kg</span>
            </div>
          </div>

          ${sessionsOnDate.length ? `
            <div class="habit-row">
              <div class="habit-row__info">
                <span class="habit-row__title">Sesiones registradas</span>
                <span class="habit-row__sub text-accent">${sessionsOnDate.map((s) => `${s.dayDow} · ${s.dayTitle}`).join(' / ')}</span>
              </div>
              <span class="badge badge--increase">OK</span>
            </div>
          ` : ''}
        </section>

        <!-- Minimalist Weekly / Monthly Calendar -->
        <section class="card">
          <div class="cal-header">
            <div>
              <div class="kicker">CALENDARIO DE CUMPLIMIENTO</div>
              <div class="mono" style="font-size:13px;font-weight:700;margin-top:2px;">
                ${U.escapeHtml(U.formatMonthYear(selDateObj.getFullYear(), selDateObj.getMonth()))}
              </div>
            </div>
            <div class="segmented" style="width:152px;">
              <button type="button" class="segmented__btn ${calMode === 'week' ? 'is-active' : ''}" data-daily-action="set-cal-mode" data-cal="week">Semana</button>
              <button type="button" class="segmented__btn ${calMode === 'month' ? 'is-active' : ''}" data-daily-action="set-cal-mode" data-cal="month">Mes</button>
            </div>
          </div>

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

          <div class="cal-legend">
            <span class="cal-legend__item"><span class="cal-dot cal-dot--train"></span> Entreno</span>
            <span class="cal-legend__item"><span class="cal-dot cal-dot--steps"></span> Pasos OK</span>
            <span class="cal-legend__item"><span class="cal-dot cal-dot--sport"></span> Piscina/Pádel</span>
          </div>
        </section>
      `;

      updateStepsDomInPlace(container, log);
    },

    bindEvents(container) {
      const U = GymApp.utils;

      container.addEventListener('input', (e) => {
        const state = GymApp.state;
        const dateKey = state.ui.selectedDateKey || U.toDateKey();
        const log = getDayLog(state, dateKey);

        if (e.target.id === 'input-daily-steps') {
          log.steps = U.parseIntSafe(e.target.value) || 0;
          GymApp.save();
          updateStepsDomInPlace(container, log);
          return;
        }

        if (e.target.id === 'input-daily-weight') {
          log.bodyWeight = U.parseDecimal(e.target.value);
          GymApp.save();
          const stats = getWeeklyWeightStats(state, dateKey);
          const trendEl = container.querySelector('#daily-weight-trend');
          if (trendEl) {
            trendEl.textContent =
              stats.avg !== null
                ? `Media 7d: ${U.formatNum(stats.avg, 1)} kg${
                    stats.delta !== null
                      ? ` · Δ ${stats.delta > 0 ? '+' : ''}${U.formatNum(stats.delta, 1)} kg`
                      : ''
                  }`
                : 'Opcional · sin tendencia 7d todavía';
          }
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
        const log = getDayLog(state, dateKey);

        if (action === 'shift-day') {
          const delta = parseInt(btn.dataset.delta, 10) || 0;
          state.ui.selectedDateKey = U.shiftDateKey(dateKey, delta);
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

        if (action === 'set-step-mode') {
          log.stepMode = btn.dataset.mode;
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'add-steps') {
          const amount = parseInt(btn.dataset.amount, 10) || 0;
          log.steps = Math.max(0, (log.steps || 0) + amount);
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'toggle-habit') {
          const habit = btn.dataset.habit;
          log[habit] = !log[habit];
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
