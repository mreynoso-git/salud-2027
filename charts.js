/* Salud 2027 — Gráficas SVG ligeras sin dependencias externas */
window.SALUD_CHARTS = (function () {
  function renderLineChart(container, points, options = {}) {
    if (!container) return;
    if (!points || points.length === 0) {
      container.innerHTML = `<div class="chart-empty">${options.emptyText || 'Aún no hay datos suficientes para graficar.'}</div>`;
      return;
    }

    const width = 560;
    const height = 200;
    const padL = 44;
    const padR = 20;
    const padT = 20;
    const padB = 34;
    const color = options.color || '#10b981';
    const unit = options.unit || 'lb';

    const values = points.map((p) => Number(p.value));
    let minV = Math.min(...values);
    let maxV = Math.max(...values);
    if (minV === maxV) {
      minV = Math.max(0, minV - 5);
      maxV = maxV + 5;
    } else {
      const margin = (maxV - minV) * 0.18;
      minV = Math.max(0, minV - margin);
      maxV = maxV + margin;
    }

    const innerW = width - padL - padR;
    const innerH = height - padT - padB;

    const coords = points.map((p, idx) => {
      const x = points.length === 1
        ? padL + innerW / 2
        : padL + (idx / (points.length - 1)) * innerW;
      const y = padT + innerH - ((Number(p.value) - minV) / (maxV - minV)) * innerH;
      return { x, y, label: p.label, value: Number(p.value) };
    });

    const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaD = coords.length > 1
      ? `${pathD} L ${coords[coords.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : '';

    // 3 líneas horizontales de guía
    const gridLines = [0, 0.5, 1].map((t) => {
      const y = padT + innerH * (1 - t);
      const val = (minV + (maxV - minV) * t).toFixed(1).replace(/\.0$/, '');
      return `
        <line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#243246" stroke-dasharray="4 4" />
        <text x="${padL - 8}" y="${(y + 4).toFixed(1)}" fill="#64748b" font-size="11" text-anchor="end">${val}</text>
      `;
    }).join('');

    // Etiquetas X (máx 5 para no saturar)
    const step = Math.max(1, Math.ceil(coords.length / 5));
    const xLabels = coords
      .filter((_, i) => i % step === 0 || i === coords.length - 1)
      .map((c) => `<text x="${c.x.toFixed(1)}" y="${height - 10}" fill="#94a3b8" font-size="11" text-anchor="middle">${c.label}</text>`)
      .join('');

    const dots = coords.map((c) => `
      <g>
        <circle cx="${c.x.toFixed(1)}" cy="${c.y.toFixed(1)}" r="5" fill="${color}" stroke="#0b0f14" stroke-width="2">
          <title>${c.label}: ${c.value} ${unit}</title>
        </circle>
        <text x="${c.x.toFixed(1)}" y="${(c.y - 10).toFixed(1)}" fill="#e2e8f0" font-size="10.5" font-weight="700" text-anchor="middle">${c.value}</text>
      </g>
    `).join('');

    const gradId = 'grad_' + Math.random().toString(36).slice(2, 8);

    container.innerHTML = `
      <svg viewBox="0 0 ${width} ${height}" style="width:100%;height:auto;display:block;">
        <defs>
          <linearGradient id="${gradId}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.32" />
            <stop offset="100%" stop-color="${color}" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        ${gridLines}
        ${areaD ? `<path d="${areaD}" fill="url(#${gradId})" />` : ''}
        ${coords.length > 1 ? `<path d="${pathD}" fill="none" stroke="${color}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />` : ''}
        ${dots}
        ${xLabels}
      </svg>
    `;
  }

  return { renderLineChart };
})();
