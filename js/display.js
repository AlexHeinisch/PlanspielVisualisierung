// Display Screen — Anzeigescreen Logik

const LINIENFARBEN = ['#4fc3f7','#FFD700','#22c55e','#f97316','#a78bfa','#f43f5e','#06b6d4','#84cc16'];

let ressourcenChart = null;
let anteileChart = null;
const bildCache = {};

// ── Init ─────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', () => {
  ladeState();
  themaAnwenden(getState());
  erstelleAnteileChart();
  erstelleRessourcenChart();
  renderAlles(getState());

  beiStateUpdate(state => renderAlles(state));

  setInterval(() => {
    renderAlles(getState());
  }, 1000);

  setInterval(updateUhrzeit, 1000);
  updateUhrzeit();
});

function updateUhrzeit() {
  const el = document.getElementById('uhrzeit');
  if (el) el.textContent = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

// ── Thema & Titel ─────────────────────────────────────────────────

function updateDisplayTitel(state) {
  const themaId = state.thema || 'starwars';
  const thema = THEMEN[themaId] || THEMEN.starwars;
  const titelEl = document.getElementById('marktplatz-titel');
  const untertitelEl = document.getElementById('marktplatz-untertitel');
  if (titelEl) titelEl.textContent = thema.marktplatzTitel;
  if (untertitelEl) untertitelEl.textContent = thema.untertitel;
}

// ── Ereignis-Overlay ──────────────────────────────────────────────

function overlayAktualisieren(state) {
  const overlay = document.getElementById('ereignis-overlay');
  if (!overlay) return;

  const aktiv = (state.ereignisse || []).find(e => e.aktiv);

  if (aktiv) {
    const info = EREIGNIS_TYPEN[aktiv.typ] || EREIGNIS_TYPEN.info;
    document.getElementById('eo-icon').textContent   = info.icon;
    document.getElementById('eo-typname').textContent = info.label;
    document.getElementById('eo-titel').textContent  = aktiv.titel;
    document.getElementById('eo-text').textContent   = aktiv.text;
    overlay.className = `ereignis-overlay sichtbar ${aktiv.typ}`;
  } else {
    overlay.className = 'ereignis-overlay';
  }
}

// ── Charts erstellen ─────────────────────────────────────────────

function erstelleRessourcenChart() {
  const ctx = document.getElementById('ressourcenChart').getContext('2d');
  ressourcenChart = new Chart(ctx, {
    type: 'line',
    data: { datasets: [] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: {
          type: 'time',
          time: { unit: 'minute', displayFormats: { minute: 'HH:mm' } },
          ticks: { color: '#7777aa', maxTicksLimit: 7, font: { size: 10 } },
          grid: { color: '#16162a' },
          border: { color: '#222244' },
        },
        y: {
          ticks: { color: '#7777aa', callback: v => v + ' Cr', font: { size: 10 } },
          grid: { color: '#16162a' },
          border: { color: '#222244' },
          beginAtZero: false,
        },
      },
      plugins: {
        legend: { labels: { color: '#e0e0f0', font: { family: 'Exo 2', size: 11 }, boxWidth: 14, padding: 12 } },
        tooltip: {
          backgroundColor: '#0f0f1e',
          borderColor: '#222244',
          borderWidth: 1,
          titleColor: '#FFD700',
          bodyColor: '#e0e0f0',
          callbacks: { label: ctx => ` ${ctx.dataset.label}: ${Math.round(ctx.parsed.y)} Cr` },
        },
      },
    },
  });
}

// Plugin: Bilder und Werte über Balken zeichnen
const bilderPlugin = {
  id: 'bilderUeberBalken',
  afterDraw(chart) {
    const { ctx } = chart;
    const state = getState();
    if (!state) return;
    const meta = chart.getDatasetMeta(0);
    if (!meta?.data?.length) return;

    const jetzt = Date.now();
    ctx.save();

    state.organisationen.forEach((org, i) => {
      const bar = meta.data[i];
      if (!bar) return;

      const aktWert = Math.round(berechneWert(org, jetzt));
      const bildGroesse = Math.min(bar.width * 0.85, 52);

      if (org.bild) {
        if (!bildCache[org.id] || bildCache[org.id]._src !== org.bild) {
          const img = new Image();
          img.src = org.bild;
          img._src = org.bild;
          img.onload = () => { if (anteileChart) anteileChart.update('none'); };
          bildCache[org.id] = img;
        }
        const img = bildCache[org.id];
        if (img?.complete && img.naturalWidth > 0) {
          ctx.drawImage(img, bar.x - bildGroesse / 2, bar.y - bildGroesse - 10, bildGroesse, bildGroesse);
        }
      }

      ctx.fillStyle = '#FFD700';
      ctx.font = 'bold 11px Orbitron, sans-serif';
      ctx.textAlign = 'center';
      const labelY = bar.y - (org.bild && bildCache[org.id]?.complete ? bildGroesse + 14 : 6);
      ctx.fillText(aktWert + ' Cr', bar.x, labelY);
    });

    ctx.restore();
  },
};

function erstelleAnteileChart() {
  const ctx = document.getElementById('anteileChart').getContext('2d');
  anteileChart = new Chart(ctx, {
    type: 'bar',
    data: { labels: [], datasets: [{ data: [], backgroundColor: [], borderColor: [], borderWidth: 2, borderRadius: 4 }] },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 600, easing: 'easeInOutQuad' },
      layout: { padding: { top: 75 } },
      scales: {
        x: {
          ticks: { color: '#e0e0f0', font: { family: 'Orbitron', size: 9 }, maxRotation: 0 },
          grid: { display: false },
          border: { color: '#222244' },
        },
        y: {
          ticks: { color: '#7777aa', callback: v => v + ' Cr', font: { size: 10 } },
          grid: { color: '#16162a' },
          border: { color: '#222244' },
          beginAtZero: true,
        },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: '#0f0f1e',
          borderColor: '#222244',
          borderWidth: 1,
          titleColor: '#FFD700',
          bodyColor: '#e0e0f0',
          callbacks: { label: ctx => ` Anteilswert: ${Math.round(ctx.parsed.y)} Cr` },
        },
      },
    },
    plugins: [bilderPlugin],
  });
}

// ── Render ───────────────────────────────────────────────────────

function renderAlles(state) {
  themaAnwenden(state);
  updateDisplayTitel(state);
  renderRessourcenChart(state);
  renderAnteileChart(state);
  overlayAktualisieren(state);
}

function renderRessourcenChart(state) {
  if (!ressourcenChart) return;

  const keineRessEl = document.getElementById('keine-ressourcen');
  if (state.ressourcen.length === 0) {
    if (keineRessEl) keineRessEl.style.display = 'flex';
    ressourcenChart.data.datasets = [];
    ressourcenChart.update('none');
    return;
  }
  if (keineRessEl) keineRessEl.style.display = 'none';

  const jetzt = Date.now();
  const fensterMs = (state.diagrammFenster || 60) * 60 * 1000;
  const grenze = jetzt - fensterMs;

  ressourcenChart.options.scales.x.min = grenze;
  ressourcenChart.options.scales.x.max = jetzt;

  ressourcenChart.data.datasets = state.ressourcen.map((res, i) => {
    const farbe = LINIENFARBEN[i % LINIENFARBEN.length];
    const aktPunkt = { x: jetzt, y: Math.round(berechneWert(res, jetzt)) };

    const punkte = res.verlauf
      .filter(p => p.zeit >= grenze)
      .map(p => ({ x: p.zeit, y: p.wert }));

    if (!punkte.length || punkte[punkte.length - 1].x < jetzt - 5000) {
      punkte.push(aktPunkt);
    }

    return {
      label: res.name,
      data: punkte,
      borderColor: farbe,
      backgroundColor: farbe + '22',
      borderWidth: 2,
      pointRadius: 2,
      pointHoverRadius: 4,
      tension: 0.35,
      fill: false,
    };
  });

  ressourcenChart.update('none');
}

function renderAnteileChart(state) {
  if (!anteileChart) return;
  const jetzt = Date.now();
  const ds = anteileChart.data.datasets[0];
  anteileChart.data.labels = state.organisationen.map(o => o.name);
  ds.data = state.organisationen.map(o => Math.round(berechneWert(o, jetzt)));
  ds.backgroundColor = state.organisationen.map(o => o.farbe + 'bb');
  ds.borderColor = state.organisationen.map(o => o.farbe);
  anteileChart.update('none');
}
