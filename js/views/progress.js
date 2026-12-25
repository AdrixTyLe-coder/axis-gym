/* ==========================================================================
   js/views/progress.js — Vista 3: PROGRESO
   Panel "Dónde mejorar", selector unificado (Mié↔Sáb), gráfico SVG nativo
   con 1RM est. (Epley) / Peso máx / Volumen, e historial con copiar resumen.
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  let selectedChartIndex = null;
  const expandedSessions = {};

  function collectTrackableExercises(routine) {
    const groups = [];
    const seenKeys = new Set();

    // Pre-scan linked keys to build clean day tags (e.g. "MIÉ + SÁB")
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
        groups.push({
          dayLabel: `${day.dow} · ${day.shortLabel}`,
          items
        });
      }
    });
    return groups;
  }

  function renderActionDashboard(state) {
    const U = GymApp.utils;
    const dash = GymApp.engine.getActionDashboard(state.routine, state.history);
    const hasSignals =
      dash.readyToIncrease.length > 0 ||
      dash.needsAttention.length > 0 ||
      dash.pendingCalibration.length > 0;

    if (!hasSignals) {
      return `
        <section class="card stack-sm">
          <div class="row-between">
            <span class="kicker">DÓNDE MEJORAR</span>
            <span class="badge badge--progress">EN RANGO</span>
          </div>
          <div style="font-size:13px;color:var(--text-secondary);">
            Todos tus ejercicios registrados progresan dentro de rango sin alertas de fatiga ni estancamiento.
          </div>
        </section>
      `;
    }

    const increaseHtml = dash.readyToIncrease.length
      ? `
        <div class="stack-sm">
          <div class="kicker text-accent">LISTOS PARA SUBIR PESO (${dash.readyToIncrease.length})</div>
          ${dash.readyToIncrease
            .map(
              (item) => `
            <button type="button" class="action-row action-row--accent" data-prog-action="jump-ex" data-ex-id="${item.exId}">
              <span class="action-row__name">
                <span class="mono text-muted">${U.escapeHtml(item.dayDow)}</span>
                ${U.escapeHtml(item.name)}
              </span>
              <span class="badge badge--increase">${U.escapeHtml(item.shortAction)}</span>
            </button>
          `
            )
            .join('')}
        </div>
      `
      : '';

    const attentionHtml = dash.needsAttention.length
      ? `
        <div class="stack-sm">
          <div class="kicker text-warn">FOCO / REVISAR (${dash.needsAttention.length})</div>
          ${dash.needsAttention
            .map(
              (item) => `
            <button type="button" class="action-row action-row--${item.status}" data-prog-action="jump-ex" data-ex-id="${item.exId}">
              <span class="action-row__name">
                <span class="mono text-muted">${U.escapeHtml(item.dayDow)}</span>
                ${U.escapeHtml(item.name)}
              </span>
              <span class="badge badge--${item.status}">${U.escapeHtml(item.badge)}</span>
            </button>
          `
            )
            .join('')}
        </div>
      `
      : '';

    const pendingHtml = dash.pendingCalibration.length
      ? `
        <div class="stack-sm">
          <div class="row-between">
            <span class="kicker">PENDIENTES DE CALIBRAR (${dash.pendingCalibration.length})</span>
            <span class="mono text-muted" style="font-size:10.5px;">SE CALIBRAN EN TU 1ª SESIÓN</span>
          </div>
          <div class="pending-tags">
            ${dash.pendingCalibration
              .map(
                (p) => `
              <span class="spec-chip"><span class="text-muted">${U.escapeHtml(p.dayDow)}</span> ${U.escapeHtml(p.name.split('(')[0].trim())}</span>
            `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    return `
      <section class="card stack-md">
        <div class="row-between">
          <span class="kicker">PANEL DE ACCIÓN · DÓNDE MEJORAR</span>
          <span class="mono text-muted" style="font-size:10.5px;">100% DETERMINISTA</span>
        </div>
        ${increaseHtml}
        ${attentionHtml}
        ${pendingHtml}
      </section>
    `;
  }

  function renderSessionDetail(session) {
    const U = GymApp.utils;
    const exRows = (session.exercises || [])
      .map((ex) => {
        const badgeHtml = ex.evaluation
          ? `<span class="badge badge--${ex.evaluation.status}">${U.escapeHtml(ex.evaluation.badge)}</span>`
          : '';
        const setsText = GymApp.engine.formatSetsCompact(ex, ex);
        return `
          <div class="history-ex-row">
            <div class="history-ex-row__top">
              <strong style="font-size:13px;">${U.escapeHtml(ex.name)}</strong>
              ${badgeHtml}
            </div>
            <div class="history-ex-row__sets">${U.escapeHtml(setsText)}${ex.volume > 0 ? ` · ${U.formatNum(ex.volume, 1)} kg` : ''}</div>
          </div>
        `;
      })
      .join('');

    const actRows = (session.activities || [])
      .map(
        (act) => `
        <div class="history-ex-row">
          <div class="history-ex-row__top">
            <strong style="font-size:13px;">${U.escapeHtml(act.name)}</strong>
            <span class="badge badge--increase">ACTIVIDAD</span>
          </div>
          <div class="history-ex-row__sets">
            ${act.minutes ? `${act.minutes} min` : 'Completado'}${act.meters ? ` · ${act.meters} m` : ''}${act.energy ? ` · Energía ${act.energy}/5` : ''}${act.note ? ` · "${U.escapeHtml(act.note)}"` : ''}
          </div>
        </div>
      `
      )
      .join('');

    return `
      <div class="history-item__body">
        ${exRows}
        ${actRows}
        <div class="editor-grid-2">
          <button type="button" class="btn btn--outline btn--sm mono" data-prog-action="copy-session" data-session-id="${session.id}">
            COPIAR TEXTO
          </button>
          <button type="button" class="btn btn--danger btn--sm mono" data-prog-action="delete-session" data-session-id="${session.id}">
            ELIMINAR
          </button>
        </div>
      </div>
    `;
  }

  GymApp.views = GymApp.views || {};
  GymApp.views.progress = {
    render(container, state) {
      const U = GymApp.utils;
      const groups = collectTrackableExercises(state.routine);
      const allItems = groups.flatMap((g) => g.items);

      let selectedItem = allItems.find((item) => item.ex.id === state.ui.selectedExerciseId);
      if (!selectedItem) {
        // Fallback: match by linked exerciseKey if user jumped from sat_lat_raise
        const rawTarget = state.routine
          .flatMap((d) => d.exercises)
          .find((e) => e.id === state.ui.selectedExerciseId);
        if (rawTarget && rawTarget.exerciseKey) {
          selectedItem = allItems.find((i) => i.ex.exerciseKey === rawTarget.exerciseKey);
        }
      }
      selectedItem = selectedItem || allItems[0];
      const selectedEx = selectedItem ? selectedItem.ex : null;
      if (selectedEx) state.ui.selectedExerciseId = selectedEx.id;

      const isTime = selectedEx && selectedEx.type === 'time';
      let metric = state.ui.progressMetric || 'e1rm';
      if (isTime && metric === 'e1rm') metric = 'maxWeight';

      const exState = selectedEx
        ? GymApp.engine.getExerciseState(selectedEx, state.history, { includeLinked: true })
        : { hasHistory: false, series: [], evaluation: { status: 'neutral', badge: '—' } };

      const unit = isTime
        ? 's'
        : metric === 'volume'
          ? 'kg'
          : (selectedEx && selectedEx.unit) || 'kg';

      const chartPoints = exState.series.map((pt) => ({
        dateKey: pt.dateKey,
        value: metric === 'volume' ? pt.volume : metric === 'e1rm' ? pt.e1rm : pt.maxWeight,
        setsLabel: pt.setsLabel
      }));

      if (selectedChartIndex === null || selectedChartIndex >= chartPoints.length) {
        selectedChartIndex = chartPoints.length - 1;
      }

      const lastPt = chartPoints.length ? chartPoints[chartPoints.length - 1] : null;
      const prValue = chartPoints.length ? Math.max(...chartPoints.map((p) => p.value)) : null;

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

      const metricBarHtml = isTime
        ? `
          <div class="segmented" role="group" aria-label="Métrica del gráfico">
            <button type="button" class="segmented__btn ${metric === 'maxWeight' ? 'is-active' : ''}" data-prog-action="set-metric" data-metric="maxWeight">Tiempo máx (s)</button>
            <button type="button" class="segmented__btn ${metric === 'volume' ? 'is-active' : ''}" data-prog-action="set-metric" data-metric="volume">Tiempo total (s)</button>
          </div>
        `
        : `
          <div class="segmented segmented--3" role="group" aria-label="Métrica del gráfico">
            <button type="button" class="segmented__btn ${metric === 'e1rm' ? 'is-active' : ''}" data-prog-action="set-metric" data-metric="e1rm">1RM est.</button>
            <button type="button" class="segmented__btn ${metric === 'maxWeight' ? 'is-active' : ''}" data-prog-action="set-metric" data-metric="maxWeight">Peso máx</button>
            <button type="button" class="segmented__btn ${metric === 'volume' ? 'is-active' : ''}" data-prog-action="set-metric" data-metric="volume">Volumen</button>
          </div>
        `;

      const sortedHistory = [...(state.history || [])].sort((a, b) => b.timestamp - a.timestamp);

      const historyHtml = sortedHistory.length
        ? sortedHistory
            .map((ses) => {
              const isOpen = Boolean(expandedSessions[ses.id]);
              let deltaEl = '';
              if (ses.volumeDeltaPct !== null && ses.volumeDeltaPct !== undefined) {
                const sign = ses.volumeDeltaPct > 0 ? '+' : '';
                const cls = ses.volumeDeltaPct >= 0 ? 'history-item__delta--up' : 'history-item__delta--down';
                deltaEl = `<div class="history-item__delta ${cls}">${sign}${U.formatNum(ses.volumeDeltaPct, 1)}%</div>`;
              }
              return `
                <article class="history-item">
                  <button type="button" class="history-item__head" data-prog-action="toggle-session" data-session-id="${ses.id}" aria-expanded="${isOpen}">
                    <div>
                      <div style="font-size:14px;font-weight:700;">${U.escapeHtml(ses.dayDow)} · ${U.escapeHtml(ses.dayTitle)}</div>
                      <div class="history-item__meta">${U.escapeHtml(U.formatDateShort(ses.dateKey))} · ${ses.completedSetsTotal} series · ${ses.durationMin} min</div>
                    </div>
                    <div class="history-item__right">
                      <div class="history-item__vol">${ses.totalVolume > 0 ? `${U.formatNum(ses.totalVolume, 0)} kg` : 'ACTIVIDAD'}</div>
                      ${deltaEl}
                    </div>
                  </button>
                  ${isOpen ? renderSessionDetail(ses) : ''}
                </article>
              `;
            })
            .join('')
        : `
          <div class="empty-box">
            <div class="kicker" style="margin-bottom:4px;">HISTORIAL VACÍO</div>
            Finaliza una sesión en la pestaña ENTRENAR para registrar tu volumen y activar el historial cronológico.
          </div>
        `;

      container.innerHTML = `
        ${renderActionDashboard(state)}

        <section class="card stack-md" id="progress-chart-section">
          <div class="row-between">
            <span class="kicker">EVOLUCIÓN POR EJERCICIO</span>
            <span class="badge badge--${exState.evaluation ? exState.evaluation.status : 'neutral'}">
              ${U.escapeHtml(exState.evaluation ? exState.evaluation.badge : '—')}
            </span>
          </div>

          <div>
            <label class="field-label" for="select-progress-ex">Seleccionar ejercicio</label>
            <select id="select-progress-ex" class="field-select">${optionsHtml}</select>
          </div>

          ${metricBarHtml}

          <div class="kpi-grid">
            <div class="kpi-box">
              <span class="kpi-box__label">RÉCORD / PR</span>
              <span class="kpi-box__value kpi-box__value--accent">${prValue !== null ? `${U.formatNum(prValue, 1)} ${unit}` : '—'}</span>
            </div>
            <div class="kpi-box">
              <span class="kpi-box__label">ÚLTIMA</span>
              <span class="kpi-box__value">${lastPt ? `${U.formatNum(lastPt.value, 1)} ${unit}` : '—'}</span>
            </div>
            <div class="kpi-box">
              <span class="kpi-box__label">SESIONES</span>
              <span class="kpi-box__value">${exState.sessionsCount}</span>
            </div>
          </div>

          ${GymApp.charts.renderLineChart(chartPoints, { unit, selectedIndex: selectedChartIndex })}

          ${selectedEx && !exState.hasHistory && selectedEx.initialLastRecord ? `
            <div class="ex-card__note">REFERENCIA INICIAL: <span class="mono">${U.escapeHtml(selectedEx.initialLastRecord)}</span></div>
          ` : ''}
        </section>

        <section class="stack-sm">
          <div class="row-between" style="padding:0 2px;">
            <span class="kicker">HISTORIAL CRONOLÓGICO (${sortedHistory.length})</span>
            <span class="kicker">TOCA PARA INSPECCIONAR</span>
          </div>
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

        if (action === 'jump-ex') {
          state.ui.selectedExerciseId = btn.dataset.exId;
          selectedChartIndex = null;
          GymApp.save();
          GymApp.render();
          const sec = document.getElementById('progress-chart-section');
          if (sec && typeof sec.scrollIntoView === 'function') {
            sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
          return;
        }

        if (action === 'set-metric') {
          state.ui.progressMetric = btn.dataset.metric;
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
          if (ses) {
            GymApp.copyText(GymApp.engine.formatSessionPlainText(ses));
          }
          return;
        }

        if (action === 'delete-session') {
          const id = btn.dataset.sessionId;
          if (!btn.dataset.confirmed) {
            btn.dataset.confirmed = '1';
            btn.textContent = '¿CONFIRMAR?';
            return;
          }
          state.history = state.history.filter((s) => s.id !== id);
          delete expandedSessions[id];
          selectedChartIndex = null;
          GymApp.save();
          GymApp.render();
          GymApp.toast('Sesión eliminada y recomendaciones recalculadas');
        }
      });
    }
  };
})();
