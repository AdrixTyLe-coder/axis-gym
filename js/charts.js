/* ==========================================================================
   js/charts.js — Gráfico lineal limpio en SVG nativo (sin librerías)
   ========================================================================== */
(function () {
  const GymApp = (window.GymApp = window.GymApp || {});

  GymApp.charts = {
    /**
     * Renderiza un gráfico SVG técnico OLED.
     * points: [{ dateKey, value, label, setsLabel }]
     */
    renderLineChart(points, opts = {}) {
      const U = GymApp.utils;
      const unit = opts.unit || 'kg';
      const selectedIndex =
        typeof opts.selectedIndex === 'number' && opts.selectedIndex >= 0 && opts.selectedIndex < points.length
          ? opts.selectedIndex
          : points.length - 1;

      if (!points || points.length === 0) {
        return `
          <div class="empty-box">
            <div class="kicker" style="margin-bottom:4px;">SIN HISTORIAL TODAVÍA</div>
            Registra al menos una sesión con este ejercicio para graficar su evolución.
          </div>
        `;
      }

      const W = 380;
      const H = 186;
      const padL = 44;
      const padR = 16;
      const padT = 18;
      const padB = 28;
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
        minV = Math.max(0, minV - span * 0.15);
        maxV = maxV + span * 0.15;
      }

      const mapX = (i) => {
        if (points.length === 1) return padL + plotW / 2;
        return padL + (i / (points.length - 1)) * plotW;
      };
      const mapY = (v) => padT + plotH - ((v - minV) / (maxV - minV)) * plotH;

      // 4 horizontal gridlines
      const ticks = 4;
      let gridSvg = '';
      for (let t = 0; t <= ticks; t++) {
        const ratio = t / ticks;
        const y = padT + plotH * (1 - ratio);
        const val = minV + (maxV - minV) * ratio;
        gridSvg += `
          <line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="#242429" stroke-width="1" />
          <text x="${padL - 6}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" fill="#8E8E93" font-family="SF Mono, ui-monospace, monospace" font-size="9.5">${U.escapeHtml(U.formatNum(val, val >= 100 ? 0 : 1))}</text>
        `;
      }

      const coords = points.map((p, i) => ({
        x: mapX(i),
        y: mapY(p.value),
        point: p,
        idx: i
      }));

      let lineSvg = '';
      if (coords.length === 1) {
        const c = coords[0];
        lineSvg = `<line x1="${padL}" y1="${c.y.toFixed(1)}" x2="${W - padR}" y2="${c.y.toFixed(1)}" stroke="#D4FF00" stroke-width="1.5" stroke-dasharray="4 4" opacity="0.65" />`;
      } else {
        const poly = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
        lineSvg = `<polyline fill="none" stroke="#D4FF00" stroke-width="2" stroke-linejoin="miter" stroke-linecap="square" points="${poly}" />`;
      }

      // X-axis date labels (max 5 evenly spaced)
      const maxXLabels = Math.min(5, coords.length);
      const shownIdx = new Set();
      if (coords.length <= maxXLabels) {
        coords.forEach((_, i) => shownIdx.add(i));
      } else {
        for (let k = 0; k < maxXLabels; k++) {
          shownIdx.add(Math.round((k * (coords.length - 1)) / (maxXLabels - 1)));
        }
      }

      let xLabelsSvg = '';
      coords.forEach((c) => {
        if (!shownIdx.has(c.idx)) return;
        xLabelsSvg += `
          <text x="${c.x.toFixed(1)}" y="${H - 7}" text-anchor="middle" fill="#8E8E93" font-family="SF Mono, ui-monospace, monospace" font-size="9.5">${U.escapeHtml(U.formatDateCompact(c.point.dateKey))}</text>
        `;
      });

      // Nodes & vertical hairline for selected point
      const activeCoord = coords[selectedIndex];
      const guideSvg = activeCoord
        ? `<line x1="${activeCoord.x.toFixed(1)}" y1="${padT}" x2="${activeCoord.x.toFixed(1)}" y2="${padT + plotH}" stroke="#D4FF00" stroke-width="1" stroke-dasharray="2 3" opacity="0.45" />`
        : '';

      const nodesSvg = coords
        .map((c) => {
          const isSel = c.idx === selectedIndex;
          const r = isSel ? 4.5 : 3;
          const fill = isSel ? '#D4FF00' : '#0E0E10';
          const stroke = '#D4FF00';
          return `
            <g data-chart-point="${c.idx}" style="cursor:pointer;">
              <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="14" fill="transparent" />
              <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="2" />
            </g>
          `;
        })
        .join('');

      const sel = points[selectedIndex];

      return `
        <div class="chart-wrap">
          <svg class="chart-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Evolución del ejercicio">
            ${gridSvg}
            ${guideSvg}
            ${lineSvg}
            ${nodesSvg}
            ${xLabelsSvg}
          </svg>
        </div>
        ${sel ? `
          <div class="chart-inspector">
            <span>${U.escapeHtml(U.formatDateShort(sel.dateKey))}</span>
            <span class="text-accent">${U.escapeHtml(U.formatNum(sel.value))} ${U.escapeHtml(unit)}</span>
            <span class="text-muted">${U.escapeHtml(sel.setsLabel || '')}</span>
          </div>
        ` : ''}
      `;
    }
  };
})();
