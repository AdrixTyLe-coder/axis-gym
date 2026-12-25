/* ==========================================================================
   js/charts.js — Gráficos SVG nativos modernos (barras verticales + línea)
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  GymApp.charts = {
    /**
     * Gráfico de barras verticales en verde lima (#C6FF00) para Semana / Mes / Año.
     * bars: [{ label, value, active, isActivityOnly, isToday }]
     */
    renderBarChart(bars) {
      const U = GymApp.utils;
      if (!bars || !bars.length) return '';

      const W = 360;
      const H = 148;
      const padX = 8;
      const padTop = 14;
      const padBottom = 26;
      const plotH = H - padTop - padBottom;
      const count = bars.length;
      const slotW = (W - padX * 2) / count;
      const barW = Math.min(28, Math.max(12, slotW * 0.52));

      const maxVal = Math.max(...bars.map((b) => b.value || 0), 1);

      const barsSvg = bars
        .map((b, i) => {
          const cx = padX + slotW * i + slotW / 2;
          const x = cx - barW / 2;
          const baseY = padTop + plotH;

          let h;
          let fill;
          if (b.value > 0) {
            h = Math.max(14, (b.value / maxVal) * plotH);
            fill = '#C6FF00';
          } else if (b.isActivityOnly) {
            h = 18;
            fill = 'rgba(198, 255, 0, 0.55)';
          } else {
            h = 8;
            fill = '#25252E';
          }

          const y = baseY - h;
          const labelFill = b.isToday ? '#C6FF00' : b.active ? '#F5F5F7' : '#6E6E78';
          const labelWeight = b.isToday || b.active ? '700' : '600';

          return `
            <g>
              <rect x="${x.toFixed(1)}" y="${padTop}" width="${barW.toFixed(1)}" height="${plotH}" rx="6" fill="rgba(255,255,255,0.025)" />
              <rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="6" fill="${fill}" />
              <text x="${cx.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="${labelFill}" font-size="11" font-weight="${labelWeight}">${U.escapeHtml(b.label)}</text>
            </g>
          `;
        })
        .join('');

      return `
        <div class="chart-box">
          <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico de actividad">
            ${barsSvg}
          </svg>
        </div>
      `;
    },

    /**
     * Gráfico lineal limpio en SVG nativo para evolución por ejercicio.
     */
    renderLineChart(points, opts = {}) {
      const U = GymApp.utils;
      const unit = opts.unit || 'kg';
      const selectedIndex =
        typeof opts.selectedIndex === 'number' && opts.selectedIndex >= 0 && opts.selectedIndex < points.length
          ? opts.selectedIndex
          : points.length - 1;

      if (!points || points.length === 0) {
        return `<div class="empty-box">Registra una sesión para ver la evolución</div>`;
      }

      const W = 360;
      const H = 166;
      const padL = 38;
      const padR = 14;
      const padT = 16;
      const padB = 26;
      const plotW = W - padL - padR;
      const plotH = H - padT - padB;

      const vals = points.map((p) => p.value);
      let minV = Math.min(...vals);
      let maxV = Math.max(...vals);

      if (Math.abs(maxV - minV) < 0.001) {
        const margin = maxV === 0 ? 10 : Math.max(2.5, maxV * 0.12);
        minV = Math.max(0, minV - margin);
        maxV = maxV + margin;
      } else {
        const span = maxV - minV;
        minV = Math.max(0, minV - span * 0.18);
        maxV = maxV + span * 0.18;
      }

      const mapX = (i) => {
        if (points.length === 1) return padL + plotW / 2;
        return padL + (i / (points.length - 1)) * plotW;
      };
      const mapY = (v) => padT + plotH - ((v - minV) / (maxV - minV)) * plotH;

      const ticks = 3;
      let gridSvg = '';
      for (let t = 0; t <= ticks; t++) {
        const ratio = t / ticks;
        const y = padT + plotH * (1 - ratio);
        const val = minV + (maxV - minV) * ratio;
        gridSvg += `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(255,255,255,0.06)" stroke-width="1" />
          <text x="${padL - 7}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#6E6E78" font-size="10">${U.escapeHtml(U.formatNum(val, val >= 100 ? 0 : 1))}</text>
        `;
      }

      const coords = points.map((p, i) => ({
        x: mapX(i),
        y: mapY(p.value),
        point: p,
        idx: i
      }));

      let lineSvg = '';
      let areaSvg = '';
      if (coords.length === 1) {
        const c = coords[0];
        lineSvg = `<line x1="${padL}" y1="${c.y.toFixed(1)}" x2="${W - padR}" y2="${c.y.toFixed(1)}" stroke="#C6FF00" stroke-width="2" stroke-dasharray="5 5" opacity="0.5" />`;
      } else {
        const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
        const baseY = (padT + plotH).toFixed(1);
        const areaPts = `${coords[0].x.toFixed(1)},${baseY} ${poly} ${coords[coords.length - 1].x.toFixed(1)},${baseY}`;
        areaSvg = `<polygon points="${areaPts}" fill="url(#axisLimeArea)" />`;
        lineSvg = `<polyline fill="none" stroke="#C6FF00" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="${poly}" />`;
      }

      const maxXLabels = Math.min(5, coords.length);
      const shownIdx = new Set();
      if (coords.length <= maxXLabels) {
        coords.forEach((_, i) => shownIdx.add(i));
      } else {
        for (let k = 0; k < maxXLabels; k++) {
          shownIdx.add(Math.round((k * (coords.length - 1)) / (maxXLabels - 1)));
        }
      }

      const xLabelsSvg = coords
        .filter((c) => shownIdx.has(c.idx))
        .map(
          (c) => `<text x="${c.x.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#6E6E78" font-size="10">${U.escapeHtml(U.formatDateCompact(c.point.dateKey))}</text>`
        )
        .join('');

      const nodesSvg = coords
        .map((c) => {
          const isSel = c.idx === selectedIndex;
          return `
            <g data-chart-point="${c.idx}" style="cursor:pointer;">
              <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="15" fill="transparent" />
              <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${isSel ? 5 : 3.5}" fill="${isSel ? '#C6FF00' : '#16161A'}" stroke="#C6FF00" stroke-width="2.2" />
            </g>
          `;
        })
        .join('');

      const sel = points[selectedIndex];

      return `
        <div class="chart-box">
          <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución del ejercicio">
            <defs>
              <linearGradient id="axisLimeArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#C6FF00" stop-opacity="0.22" />
                <stop offset="100%" stop-color="#C6FF00" stop-opacity="0.0" />
              </linearGradient>
            </defs>
            ${gridSvg}
            ${areaSvg}
            ${lineSvg}
            ${nodesSvg}
            ${xLabelsSvg}
          </svg>
        </div>
        ${sel ? `
          <div class="chart-inspector num">
            <span>${U.escapeHtml(U.formatDateShort(sel.dateKey))}</span>
            <strong class="text-accent">${U.escapeHtml(U.formatNum(sel.value, 1))} ${U.escapeHtml(unit)}</strong>
            <span>${U.escapeHtml(sel.setsLabel || '')}</span>
          </div>
        ` : ''}
      `;
    }
  };
})();
