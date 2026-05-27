// Control Screen — Steuerscreen Logik

let aktiverTab = 'ressourcen';

document.addEventListener('DOMContentLoaded', () => {
  ladeState();
  tabWechseln('ressourcen');
  renderSteuerung(getState());

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => tabWechseln(btn.dataset.tab));
  });

  // Empfange Änderungen von anderen Tabs
  beiStateUpdate(state => renderSteuerung(state));

  // Sekunden-Timer: Übergänge bereinigen + Badges/Fortschritt updaten
  setInterval(() => {
    const state = getState();
    const abgeschlossen = bereinigUebergaenge(state);
    const verlaufGespeichert = aufzeichnenVerlauf(state);

    if (abgeschlossen || verlaufGespeichert) {
      speichereState();
      KANAL.postMessage({ typ: 'STATE_UPDATE', state });
      if (abgeschlossen) { renderSteuerung(state); return; }
    }

    schnellUpdate();
  }, 1000);
});

// ── Tabs ─────────────────────────────────────────────────────────

function tabWechseln(tab) {
  aktiverTab = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('aktiv', b.dataset.tab === tab));
  document.querySelectorAll('.tab-inhalt').forEach(t => t.classList.toggle('aktiv', t.id === 'tab-' + tab));
}

// ── Haupt-Render ─────────────────────────────────────────────────

function renderSteuerung(state) {
  renderRessourcen(state);
  renderOrganisationen(state);
  renderEinstellungen(state);
}

// ── Ressourcen ───────────────────────────────────────────────────

function renderRessourcen(state) {
  const container = document.getElementById('ressourcen-liste');
  if (!container) return;

  container.innerHTML = '';
  if (state.ressourcen.length === 0) {
    container.innerHTML = `<div class="leer-hinweis">Noch keine Ressourcen vorhanden.<br>Füge eine Ressource über das Formular unten hinzu.</div>`;
    return;
  }
  state.ressourcen.forEach(res => container.appendChild(ressourceKarteErstellen(res)));
}

function ressourceKarteErstellen(res) {
  const jetzt = Date.now();
  const aktWert = Math.round(berechneWert(res, jetzt));
  const div = document.createElement('div');
  div.className = 'karte';
  div.dataset.id = res.id;
  div.dataset.typ = 'ressource';

  div.innerHTML = `
    <div class="karte-header">
      <input type="text" class="karte-titel" value="${escHtml(res.name)}"
        onchange="ressourceUmbenennen('${res.id}', this.value)" title="Name bearbeiten">
      <span class="wert-badge" data-badge="${res.id}">${aktWert} Cr</span>
      <button class="btn btn-rot" onclick="ressourceLoeschen('${res.id}')" title="Ressource löschen">✕</button>
    </div>
    <div class="zeile">
      <label>Direkt setzen:</label>
      <input type="number" id="direkt-${res.id}" value="${aktWert}" min="0" style="width:90px;">
      <span class="einheit">Cr</span>
      <button class="btn btn-gold" onclick="direktSetzenUI('ressource','${res.id}','direkt-${res.id}')">Setzen</button>
    </div>
    <div class="zeile">
      <label>Sanfte Änderung:</label>
      <input type="number" id="delta-${res.id}" value="" placeholder="±100" style="width:80px;">
      <span class="einheit">Cr über</span>
      <input type="number" id="dauer-${res.id}" value="5" min="0.1" step="0.5" style="width:65px;">
      <span class="einheit">Min</span>
      <button class="btn btn-blau" onclick="sanfteAenderungUI('ressource','${res.id}')">Starten</button>
    </div>
    ${uebergangHtmlErstellen(res, 'ressource', jetzt)}
  `;
  return div;
}

// ── Organisationen ───────────────────────────────────────────────

function renderOrganisationen(state) {
  const container = document.getElementById('org-liste');
  if (!container) return;
  container.innerHTML = '';
  state.organisationen.forEach(org => container.appendChild(orgKarteErstellen(org)));
}

function orgKarteErstellen(org) {
  const jetzt = Date.now();
  const aktWert = Math.round(berechneWert(org, jetzt));
  const div = document.createElement('div');
  div.className = 'karte';
  div.dataset.id = org.id;
  div.dataset.typ = 'organisation';

  const bildHtml = org.bild
    ? `<img src="${org.bild}" class="bild-vorschau" alt="Logo">`
    : `<div class="bild-platzhalter">Kein<br>Bild</div>`;

  div.innerHTML = `
    <div class="karte-header">
      ${bildHtml}
      <div class="org-info">
        <input type="text" class="karte-titel" value="${escHtml(org.name)}"
          onchange="orgAktualisierenUI('${org.id}', {name: this.value})" title="Name bearbeiten">
        <div class="zeile" style="margin-top:6px;margin-bottom:0;">
          <label style="min-width:auto;margin-right:4px;font-size:0.75rem;">Farbe:</label>
          <input type="color" value="${org.farbe}" title="Balkenfarbe"
            onchange="orgAktualisierenUI('${org.id}', {farbe: this.value})">
          <label for="upload-${org.id}" class="btn btn-blau" style="cursor:pointer;font-size:0.72rem;padding:3px 8px;">
            📁 Bild wählen
          </label>
          <input type="file" id="upload-${org.id}" accept="image/*" style="display:none"
            onchange="bildHochladen('${org.id}', this)">
          ${org.bild ? `<button class="btn btn-rot" style="font-size:0.72rem;padding:3px 7px;" onclick="bildEntfernen('${org.id}')">✕ Bild</button>` : ''}
        </div>
      </div>
      <span class="wert-badge" data-badge="${org.id}">${aktWert} Cr</span>
    </div>
    <div class="zeile">
      <label>Direkt setzen:</label>
      <input type="number" id="org-direkt-${org.id}" value="${aktWert}" min="0" style="width:90px;">
      <span class="einheit">Cr</span>
      <button class="btn btn-gold" onclick="direktSetzenUI('organisation','${org.id}','org-direkt-${org.id}')">Setzen</button>
    </div>
    <div class="zeile">
      <label>Sanfte Änderung:</label>
      <input type="number" id="org-delta-${org.id}" value="" placeholder="±100" style="width:80px;">
      <span class="einheit">Cr über</span>
      <input type="number" id="org-dauer-${org.id}" value="5" min="0.1" step="0.5" style="width:65px;">
      <span class="einheit">Min</span>
      <button class="btn btn-blau" onclick="sanfteAenderungUI('organisation','${org.id}')">Starten</button>
    </div>
    ${uebergangHtmlErstellen(org, 'organisation', jetzt)}
  `;
  return div;
}

// ── Übergang HTML ─────────────────────────────────────────────────

function uebergangHtmlErstellen(item, typ, jetzt) {
  if (!item.uebergang) return '';
  const u = item.uebergang;
  const dauer = u.endZeit - u.startZeit;
  const vergangen = Math.max(0, jetzt - u.startZeit);
  const pct = dauer > 0 ? Math.min(100, (vergangen / dauer) * 100) : 100;
  const restSek = (u.endZeit - jetzt) / 1000;
  const richtung = u.endWert >= u.startWert ? '▲' : '▼';
  const diff = Math.abs(u.endWert - u.startWert);

  return `
    <div class="uebergang-box" data-fortschritt="${item.id}" data-typ="${typ}">
      <div class="uebergang-zeile">
        <span>${richtung} ${diff} Cr → ${u.endWert} Cr</span>
        <div class="fortschritt-container">
          <div class="fortschritt-balken" style="width:${pct.toFixed(1)}%"></div>
        </div>
        <span data-restzeit>${zeitFormatieren(restSek)}</span>
        <button class="btn btn-rot" style="padding:2px 7px;font-size:0.72rem;"
          onclick="uebergangStoppenUI('${item.id}','${typ}')">Stopp</button>
      </div>
    </div>
  `;
}

// ── Einstellungen ─────────────────────────────────────────────────

function renderEinstellungen(state) {
  const el = document.getElementById('diagramm-fenster');
  if (el && document.activeElement !== el) el.value = state.diagrammFenster;
}

// ── Live-Update (Sekunden-Tick, kein Full-Render) ────────────────

function schnellUpdate() {
  const jetzt = Date.now();
  const state = getState();

  // Wert-Badges aktualisieren
  document.querySelectorAll('[data-badge]').forEach(el => {
    const id = el.dataset.badge;
    const item = [...state.ressourcen, ...state.organisationen].find(i => i.id === id);
    if (item) el.textContent = Math.round(berechneWert(item, jetzt)) + ' Cr';
  });

  // Fortschrittsbalken aktualisieren
  document.querySelectorAll('[data-fortschritt]').forEach(el => {
    const id = el.dataset.fortschritt;
    const typ = el.dataset.typ;
    const liste = typ === 'organisation' ? state.organisationen : state.ressourcen;
    const item = liste.find(i => i.id === id);
    if (!item?.uebergang) return;

    const u = item.uebergang;
    const dauer = u.endZeit - u.startZeit;
    const vergangen = Math.max(0, jetzt - u.startZeit);
    const pct = dauer > 0 ? Math.min(100, (vergangen / dauer) * 100) : 100;

    const balken = el.querySelector('.fortschritt-balken');
    if (balken) balken.style.width = pct.toFixed(1) + '%';

    const restEl = el.querySelector('[data-restzeit]');
    if (restEl) restEl.textContent = zeitFormatieren((u.endZeit - jetzt) / 1000);
  });
}

// ── Event-Handler ─────────────────────────────────────────────────

function ressourceHinzufuegenUI() {
  const nameEl = document.getElementById('neue-ressource-name');
  const wertEl = document.getElementById('neue-ressource-wert');
  const name = nameEl.value.trim();
  const wert = Math.max(0, parseInt(wertEl.value) || 100);
  if (!name) { nameEl.focus(); nameEl.style.borderBottomColor = 'var(--red)'; return; }
  nameEl.style.borderBottomColor = '';
  ressourceHinzufuegen(name, wert);
  nameEl.value = '';
  wertEl.value = '100';
  renderRessourcen(getState());
}

function ressourceLoeschen(id) {
  if (!confirm('Ressource wirklich löschen?')) return;
  ressourceEntfernen(id);
  renderRessourcen(getState());
}

function direktSetzenUI(typ, id, inputId) {
  const val = parseInt(document.getElementById(inputId)?.value);
  if (isNaN(val) || val < 0) return;
  wertSetzen(typ, id, val);
  renderSteuerung(getState());
}

function sanfteAenderungUI(typ, id) {
  const prefix = typ === 'ressource' ? '' : 'org-';
  const deltaEl = document.getElementById(prefix + 'delta-' + id);
  const dauerEl = document.getElementById(prefix + 'dauer-' + id);
  const delta = parseInt(deltaEl?.value);
  const dauer = parseFloat(dauerEl?.value);
  if (isNaN(delta) || delta === 0) { if (deltaEl) { deltaEl.style.borderColor = 'var(--red)'; setTimeout(() => deltaEl.style.borderColor = '', 1500); } return; }
  if (isNaN(dauer) || dauer <= 0) { if (dauerEl) { dauerEl.style.borderColor = 'var(--red)'; setTimeout(() => dauerEl.style.borderColor = '', 1500); } return; }
  uebergangStarten(typ, id, delta, dauer);
  if (deltaEl) deltaEl.value = '';
  renderSteuerung(getState());
}

function uebergangStoppenUI(id, typ) {
  uebergangAbbrechen(typ, id);
  renderSteuerung(getState());
}

function orgAktualisierenUI(id, aenderungen) {
  organisationAktualisieren(id, aenderungen);
}

function bildHochladen(orgId, input) {
  const datei = input.files[0];
  if (!datei) return;
  if (datei.size > 2 * 1024 * 1024) {
    alert('Bild zu groß (max. 2 MB). Bitte ein kleineres Bild wählen.');
    input.value = '';
    return;
  }
  const reader = new FileReader();
  reader.onload = e => {
    organisationAktualisieren(orgId, { bild: e.target.result });
    renderOrganisationen(getState());
  };
  reader.readAsDataURL(datei);
}

function bildEntfernen(orgId) {
  organisationAktualisieren(orgId, { bild: null });
  renderOrganisationen(getState());
}

function diagrammFensterAendern() {
  const val = parseInt(document.getElementById('diagramm-fenster')?.value);
  if (!isNaN(val) && val >= 1) diagrammFensterSetzen(val);
}

function spielstandReset() {
  if (!confirm('Spielstand wirklich vollständig zurücksetzen?\nAlle Ressourcen, Verläufe und Übergänge werden gelöscht.')) return;
  spielstandZuruecksetzen();
  renderSteuerung(getState());
}

// Enter-Taste im Neue-Ressource-Formular
document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('neue-ressource-name')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') ressourceHinzufuegenUI();
  });
  document.getElementById('neue-ressource-wert')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') ressourceHinzufuegenUI();
  });
});
