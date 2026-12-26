/* ==========================================================================
   js/views/progress.js — Vista 3: PROGRESO (Dashboard gráfico sin saturación)
   1. Selector pill: Semana | Mes | Año
   2. Tarjeta de Resumen Gráfico (Volumen total + badge tendencia + barras lima)
   3. Mini tarjeta Reto Semanal (X/4 días + Racha en semanas)
   4. Evolución por ejercicio (Desplegable + Récord + Última con ▲/▼ + gráfico)
   5. Historial limpio y compacto
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  let selectedChartIndex = null;
  const expandedSessions = {};

  function collectTrackableExercises(routine) {
    const groups = [];
    const seenKeys = new Set();

    const keyDays = {};
    routine.forEach((day) => {
      day.exercises.forEach((ex) => {
        if (ex.type === 'activity' || !ex.exerciseKey) return;
        keyDays[ex.exerciseKey] = keyDays[ex.exerciseKey] || [];
        if (!keyDays[ex.exerciseKey].includes(day.dow)) {
          keyDays[ex.exerciseKey].push(day.dow);
        }
      });
    });

    routine.forEach((day) => {
      const items = [];
      day.exercises.forEach((ex) => {
        if (ex.type === 'activity') return;
        const tKey = GymApp.engine.getTrackKey(ex);
        if (seenKeys.has(tKey)) return;
        seenKeys.add(tKey);
        const linkedDows = ex.exerciseKey ? keyDays[ex.exerciseKey] : null;
        const displayName =
          linkedDows && linkedDows.length > 1
            ? `${ex.name} (${linkedDows.join(' + ')})`
            : ex.name;
        items.push({ ex, displayName });
      });
      if (items.length) {
        groups.push({ dayLabel: `${day.dow} · ${day.shortLabel}`, items });
      }
    });
    return groups;
  }

  function formatTrendPill(deltaPct) {
    const U = GymApp.utils;
    if (deltaPct === null || deltaPct === undefined) {
      return '<span class="pill pill--neutral">= Igual</span>';
    }
    if (deltaPct > 0) {
      return `<span class="pill pill--up num">▲ +${U.formatNum(deltaPct, 0)}%</span>`;
    }
    if (deltaPct < 0) {
      return `<span class="pill pill--down num">▼ ${U.formatNum(deltaPct, 0)}%</span>`;
    }
    return '<span class="pill pill--neutral">= Igual</span>';
  }

  function renderSessionDetail(session) {
    const U = GymApp.utils;
    const exLines = (session.exercises || [])
      .map(
        (ex) => `
        <div class="history-ex-line">
          <span style="color:var(--text-primary);font-weight:600;">${U.escapeHtml(ex.name)}</span>
          <span class="label-sm num" style="flex-shrink:0;">${U.escapeHtml(GymApp.engine.formatSetsCompact(ex, ex))}</span>
        </div>
      `
      )
      .join('');

    const actLines = (session.activities || [])
      .map(
        (a) => `
        <div class="history-ex-line">
          <span style="color:var(--text-primary);font-weight:600;">${U.escapeHtml(a.name)}</span>
          <span class="label-sm num">${a.minutes ? `${a.minutes} min` : 'Hecho'}${a.energy ? ` · E${a.energy}/5` : ''}</span>
        </div>
      `
      )
      .join('');

    return `
      <div class="history-item__body">
        ${exLines}
        ${actLines}
        <div class="grid-2" style="padding-top:4px;">
          <button type="button" class="btn btn--subtle" data-prog-action="copy-session" data-session-id="${session.id}">Copiar</button>
          <button type="button" class="btn btn--danger" data-prog-action="delete-session" data-session-id="${session.id}">Eliminar</button>
        </div>
      </div>
    `;
  }

  GymApp.views = GymApp.views || {};
  GymApp.views.progress = {
    render(container, state) {
      const U = GymApp.utils;
      const period = state.ui.progressPeriod || 'week';
      const periodStats = GymApp.engine.getPeriodStats(state.history, period);
      const goalDays = Math.max(1, Math.min(7, (state.routine && state.routine.length) || 4));
      const challenge = GymApp.engine.getWeeklyChallenge(state.history, goalDays);
      const muscleSets = GymApp.engine.getWeeklyMuscleSets(state.history, state.routine);
      const maxMuscleSets = muscleSets.length ? Math.max(...muscleSets.map((m) => m.sets), 1) : 1;

      const muscleBarsHtml = muscleSets.length
        ? muscleSets
            .map((m) => {
              const wPct = Math.max(8, Math.round((m.sets / maxMuscleSets) * 100));
              return `
                <div class="muscle-row">
                  <div class="row-between">
                    <span class="muscle-row__name">${U.escapeHtml(m.group)}</span>
                    <span class="label-sm num">${m.sets} ${m.sets === 1 ? 'serie' : 'series'}</span>
                  </div>
                  <div class="muscle-track">
                    <div class="muscle-track__fill" style="width:${wPct}%;"></div>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="empty-box" style="padding:14px;">Sin series registradas esta semana</div>`;

      const ringR = 28;
      const ringC = 2 * Math.PI * ringR;
      const ringRatio = Math.min(1, challenge.thisWeekDays / challenge.goalDays);
      const ringOffset = ringC * (1 - ringRatio);

      // Exercise evolution data
      const groups = collectTrackableExercises(state.routine);
      const allItems = groups.flatMap((g) => g.items);
      let selectedItem = allItems.find((i) => i.ex.id === state.ui.selectedExerciseId) || allItems[0];
      const selectedEx = selectedItem ? selectedItem.ex : null;
      if (selectedEx) state.ui.selectedExerciseId = selectedEx.id;

      const isTime = selectedEx && selectedEx.type === 'time';
      const unit = isTime ? 's' : (selectedEx && selectedEx.unit) || 'kg';
      const exState = selectedEx
        ? GymApp.engine.getExerciseState(selectedEx, state.history, { includeLinked: true })
        : { hasHistory: false, series: [] };

      const chartPoints = exState.series.map((pt) => ({
        dateKey: pt.dateKey,
        value: pt.maxWeight,
        setsLabel: pt.setsLabel
      }));

      if (selectedChartIndex === null || selectedChartIndex >= chartPoints.length) {
        selectedChartIndex = chartPoints.length - 1;
      }

      const prValue = chartPoints.length ? Math.max(...chartPoints.map((p) => p.value)) : null;
      const lastPt = chartPoints.length ? chartPoints[chartPoints.length - 1] : null;
      const prevPt = chartPoints.length >= 2 ? chartPoints[chartPoints.length - 2] : null;

      let lastTrendArrow = '';
      if (lastPt && prevPt) {
        if (lastPt.value > prevPt.value + 0.001) {
          lastTrendArrow = `<span class="pill pill--up" style="padding:2px 7px;">▲</span>`;
        } else if (lastPt.value < prevPt.value - 0.001) {
          lastTrendArrow = `<span class="pill pill--down" style="padding:2px 7px;">▼</span>`;
        } else {
          // Compare reps if weight stayed equal
          const lastSeries = exState.series[exState.series.length - 1];
          const prevSeries = exState.series[exState.series.length - 2];
          if (lastSeries.totalReps > prevSeries.totalReps) {
            lastTrendArrow = `<span class="pill pill--up" style="padding:2px 7px;">▲</span>`;
          } else if (lastSeries.totalReps < prevSeries.totalReps) {
            lastTrendArrow = `<span class="pill pill--down" style="padding:2px 7px;">▼</span>`;
          } else {
            lastTrendArrow = `<span class="pill pill--neutral" style="padding:2px 7px;">=</span>`;
          }
        }
      }

      const optionsHtml = groups
        .map(
          (g) => `
          <optgroup label="${U.escapeHtml(g.dayLabel)}">
            ${g.items
              .map(
                (item) => `<option value="${item.ex.id}" ${selectedEx && item.ex.id === selectedEx.id ? 'selected' : ''}>${U.escapeHtml(item.displayName)}</option>`
              )
              .join('')}
          </optgroup>
        `
        )
        .join('');

      const sortedHistory = [...(state.history || [])].sort((a, b) => b.timestamp - a.timestamp);
      const historyHtml = sortedHistory.length
        ? sortedHistory
            .map((ses) => {
              const isOpen = Boolean(expandedSessions[ses.id]);
              let badgeHtml = '';
              if (ses.volumeDeltaPct !== null && ses.volumeDeltaPct !== undefined) {
                if (ses.volumeDeltaPct > 0) {
                  badgeHtml = `<span class="pill pill--up num" style="padding:2px 8px;font-size:11px;">▲ +${U.formatNum(ses.volumeDeltaPct, 0)}%</span>`;
                } else if (ses.volumeDeltaPct < 0) {
                  badgeHtml = `<span class="pill pill--down num" style="padding:2px 8px;font-size:11px;">▼ ${U.formatNum(ses.volumeDeltaPct, 0)}%</span>`;
                } else {
                  badgeHtml = `<span class="pill pill--neutral" style="padding:2px 8px;font-size:11px;">=</span>`;
                }
              }
              return `
                <article class="history-item">
                  <button type="button" class="history-item__head" data-prog-action="toggle-session" data-session-id="${ses.id}" aria-expanded="${isOpen}">
                    <div class="history-item__left">
                      <div class="history-cal-icon" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <rect x="3" y="4" width="18" height="17" rx="3"></rect>
                          <path d="M3 10h18M8 2v4M16 2v4"></path>
                        </svg>
                      </div>
                      <div style="min-width:0;">
                        <div class="history-item__title">${U.escapeHtml(ses.dayTitle)}</div>
                        <div class="history-item__date num">${U.escapeHtml(U.formatDateShort(ses.dateKey))}${ses.durationMin ? ` · ${ses.durationMin} min` : ''}</div>
                      </div>
                    </div>
                    <div class="history-item__right">
                      <div class="history-item__vol num">${ses.totalVolume > 0 ? `${U.formatNum(ses.totalVolume, 0)} kg` : 'Actividad'}</div>
                      ${badgeHtml}
                    </div>
                  </button>
                  ${isOpen ? renderSessionDetail(ses) : ''}
                </article>
              `;
            })
            .join('')
        : `<div class="empty-box">Todavía no hay sesiones registradas</div>`;

      container.innerHTML = `
        <!-- 1. Selector superior pill: Semana | Mes | Año -->
        <div class="seg-pill seg-pill--3" role="group" aria-label="Periodo">
          <button type="button" class="seg-pill__btn ${period === 'week' ? 'is-active' : ''}" data-prog-action="set-period" data-period="week">Semana</button>
          <button type="button" class="seg-pill__btn ${period === 'month' ? 'is-active' : ''}" data-prog-action="set-period" data-period="month">Mes</button>
          <button type="button" class="seg-pill__btn ${period === 'year' ? 'is-active' : ''}" data-prog-action="set-period" data-period="year">Año</button>
        </div>

        <!-- 2. Tarjeta de Resumen Gráfico -->
        <section class="card stack-sm">
          <div class="row-between">
            <span class="label-sm">Volumen total</span>
            ${formatTrendPill(periodStats.deltaPct)}
          </div>
          <div class="vol-hero">
            <span class="vol-hero__num num">${U.escapeHtml(U.formatNum(periodStats.totalVolume, 0))} kg</span>
            <div class="vol-duration-meta">
              <span class="label-sm">Duración media</span>
              <span class="vol-duration-val num">${periodStats.avgDurationMin !== null ? `${periodStats.avgDurationMin} min` : '—'}</span>
            </div>
          </div>
          ${GymApp.charts.renderBarChart(periodStats.bars)}
        </section>

        <!-- 3. Mini tarjeta de Reto Semanal -->
        <section class="card challenge-card">
          <div class="challenge-ring">
            <svg viewBox="0 0 68 68" width="68" height="68" aria-hidden="true">
              <circle cx="34" cy="34" r="${ringR}" fill="none" stroke="#25252E" stroke-width="6"></circle>
              <circle cx="34" cy="34" r="${ringR}" fill="none" stroke="#C6FF00" stroke-width="6" stroke-linecap="round"
                stroke-dasharray="${ringC.toFixed(2)}" stroke-dashoffset="${ringOffset.toFixed(2)}"></circle>
            </svg>
            <span class="challenge-ring__val num">${challenge.thisWeekDays}/${challenge.goalDays}</span>
          </div>
          <div class="challenge-stats">
            <div>
              <div class="challenge-stat__label">Meta semanal</div>
              <div class="challenge-stat__val num">${challenge.thisWeekDays} / ${challenge.goalDays} días</div>
            </div>
            <div>
              <div class="challenge-stat__label">Racha actual</div>
              <div class="challenge-stat__val num">${challenge.streakWeeks} ${challenge.streakWeeks === 1 ? 'semana' : 'semanas'}</div>
            </div>
          </div>
        </section>

        <!-- 3.5 Zonas musculares trabajadas esta semana -->
        <section class="card stack-sm">
          <div class="row-between">
            <span class="title-md">Zonas musculares</span>
            <span class="label-sm">Esta semana</span>
          </div>
          <div class="stack-sm">
            ${muscleBarsHtml}
          </div>
        </section>

        <!-- 4. Evolución por ejercicio -->
        <section class="card stack-md">
          <select id="select-progress-ex" class="field-select" aria-label="Seleccionar ejercicio">${optionsHtml}</select>

          <div class="stat-pair">
            <div class="stat-tile">
              <div class="stat-tile__label">Récord</div>
              <div class="stat-tile__val stat-tile__val--accent num">${prValue !== null ? `${U.formatNum(prValue, 1)} ${unit}` : '—'}</div>
            </div>
            <div class="stat-tile">
              <div class="stat-tile__label">Última</div>
              <div class="stat-tile__val num">
                <span>${lastPt ? `${U.formatNum(lastPt.value, 1)} ${unit}` : '—'}</span>
                ${lastTrendArrow}
              </div>
            </div>
          </div>

          ${GymApp.charts.renderLineChart(chartPoints, { unit, selectedIndex: selectedChartIndex })}
        </section>

        <!-- 5. Historial limpio -->
        <section class="stack-sm">
          <h2 class="title-md" style="padding-left:2px;">Historial</h2>
          <div class="history-list">
            ${historyHtml}
          </div>
        </section>
      `;
    },

    bindEvents(container) {
      container.addEventListener('change', (e) => {
        const state = GymApp.state;
        if (e.target.id === 'select-progress-ex') {
          state.ui.selectedExerciseId = e.target.value;
          selectedChartIndex = null;
          GymApp.save();
          GymApp.render();
        }
      });

      container.addEventListener('click', (e) => {
        const state = GymApp.state;
        const ptEl = e.target.closest('[data-chart-point]');
        if (ptEl) {
          selectedChartIndex = parseInt(ptEl.dataset.chartPoint, 10);
          GymApp.render();
          return;
        }

        const btn = e.target.closest('[data-prog-action]');
        if (!btn) return;
        const action = btn.dataset.progAction;

        if (action === 'set-period') {
          state.ui.progressPeriod = btn.dataset.period;
          GymApp.save();
          GymApp.render();
          return;
        }

        if (action === 'toggle-session') {
          const id = btn.dataset.sessionId;
          expandedSessions[id] = !expandedSessions[id];
          GymApp.render();
          return;
        }

        if (action === 'copy-session') {
          const ses = state.history.find((s) => s.id === btn.dataset.sessionId);
          if (ses) GymApp.copyText(GymApp.engine.formatSessionPlainText(ses));
          return;
        }

        if (action === 'delete-session') {
          const id = btn.dataset.sessionId;
          if (!btn.dataset.confirmed) {
            btn.dataset.confirmed = '1';
            btn.textContent = '¿Confirmar?';
            return;
          }
          state.history = state.history.filter((s) => s.id !== id);
          delete expandedSessions[id];
          selectedChartIndex = null;
          GymApp.save();
          GymApp.render();
          GymApp.toast('Sesión eliminada');
        }
      });
    }
  };
})();
