/* ==========================================================================
   js/views/daily.js — Vista 2: DIARIO (Estructura limpia y moderna)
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
            <span class="cal-cell__num num">${c.dayNum}</span>
            <span class="cal-cell__dots">
              ${hasTrain ? '<span class="cal-dot cal-dot--train"></span>' : ''}
              ${hasSteps ? '<span class="cal-dot cal-dot--steps"></span>' : ''}
              ${hasSport ? '<span class="cal-dot cal-dot--sport"></span>' : ''}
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
    let statusBadge = `-${U.formatNum(mode.min - steps, 0)}`;
    let badgeClass = 'pill--neutral';

    if (steps >= mode.max) {
      barStateClass = 'is-top';
      statusBadge = 'Tope OK';
      badgeClass = 'pill--lime';
    } else if (steps >= mode.min) {
      barStateClass = 'is-met';
      statusBadge = 'Meta OK';
      badgeClass = 'pill--ok';
    } else if (steps >= mode.min * 0.7) {
      barStateClass = 'is-close';
      badgeClass = 'pill--warn';
    }

    const bigEl = container.querySelector('#daily-steps-big');
    const badgeEl = container.querySelector('#daily-steps-badge');
    const fillEl = container.querySelector('#daily-steps-fill');
    const markEl = container.querySelector('#daily-steps-min-mark');

    if (bigEl) bigEl.textContent = U.formatNum(steps, 0);
    if (badgeEl) {
      badgeEl.textContent = statusBadge;
      badgeEl.className = `pill num ${badgeClass}`;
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
      const avg7d = getWeeklyWeightAvg(state, selectedDateKey);
      const selDateObj = U.fromDateKey(selectedDateKey);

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

        <section class="card stack-md">
          <div class="row-between">
            <span class="title-md">Pasos</span>
            <span id="daily-steps-badge" class="pill pill--neutral num">...</span>
          </div>

          <div class="seg-pill" role="group" aria-label="Modo de pasos">
            <button type="button" class="seg-pill__btn ${log.stepMode === 'exams' ? 'is-active' : ''}" data-daily-action="set-step-mode" data-mode="exams">
              <span>Exámenes</span>
              <span class="seg-pill__sub num">7.500–8.500</span>
            </button>
            <button type="button" class="seg-pill__btn ${log.stepMode === 'vacation' ? 'is-active' : ''}" data-daily-action="set-step-mode" data-mode="vacation">
              <span>Vacaciones</span>
              <span class="seg-pill__sub num">10.000–12.000</span>
            </button>
          </div>

          <div class="steps-hero">
            <span class="steps-big num" id="daily-steps-big">${U.formatNum(log.steps || 0, 0)}</span>
            <span class="label-sm num">${U.escapeHtml(mode.rangeLabel)}</span>
          </div>

          <div class="steps-bar">
            <div class="steps-bar__fill" id="daily-steps-fill" style="width:0%;"></div>
            <div class="steps-bar__min-mark" id="daily-steps-min-mark"></div>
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

        <section class="card">
          <div class="clean-row">
            <span class="clean-row__title">Piscina</span>
            <button type="button" class="switch ${log.pool ? 'is-on' : ''}" data-daily-action="toggle-habit" data-habit="pool" role="switch" aria-checked="${log.pool ? 'true' : 'false'}" aria-label="Piscina">
              <span class="switch__thumb"></span>
            </button>
          </div>

          <div class="clean-row">
            <span class="clean-row__title">Pádel</span>
            <button type="button" class="switch ${log.padel ? 'is-on' : ''}" data-daily-action="toggle-habit" data-habit="padel" role="switch" aria-checked="${log.padel ? 'true' : 'false'}" aria-label="Pádel">
              <span class="switch__thumb"></span>
            </button>
          </div>

          <div class="clean-row">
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

        <section class="card stack-md">
          <div class="row-between">
            <span class="title-md">${U.escapeHtml(U.formatMonthYear(selDateObj.getFullYear(), selDateObj.getMonth()))}</span>
            <div class="seg-pill" style="width:154px;">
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
            <span class="cal-legend__item"><span class="cal-dot cal-dot--sport"></span>Deporte</span>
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
        const log = getDayLog(state, dateKey);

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
        if (action === 'set-step-mode') {
          log.stepMode = btn.dataset.mode;
          GymApp.save();
          GymApp.render();
          return;
        }
        if (action === 'add-steps') {
          log.steps = Math.max(0, (log.steps || 0) + (parseInt(btn.dataset.amount, 10) || 0));
          GymApp.save();
          GymApp.render();
          return;
        }
        if (action === 'toggle-habit') {
          log[btn.dataset.habit] = !log[btn.dataset.habit];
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
