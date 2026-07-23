// Control Screen — Steuerscreen Logik

let aktiverTab = 'ressourcen';
let neuesEreignisTyp = 'info';

document.addEventListener('DOMContentLoaded', () => {
  ladeState();
  themaAnwenden(getState());
  tabWechseln('ressourcen');
  renderSteuerung(getState());

  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => tabWechseln(btn.dataset.tab));
  });

  beiStateUpdate(state => {
    themaAnwenden(state);
    renderSteuerung(state);
  });

  beiSyncModus(modus => {
    const el = document.getElementById('sync-status');
    if (!el) return;
    if (modus === 'server') {
      el.textContent = '🟢 Server-Sync (geräteübergreifend)';
      el.className = 'sync-status server';
    } else {
      el.textContent = '🔵 Lokaler Sync (nur dieser Browser)';
      el.className = 'sync-status lokal';
    }
  });

  setInterval(() => {
    const state = getState();
    const abgeschlossen = bereinigUebergaenge(state);
    const zufallGestartet = aktualisiereZufallsSchwankungen(state);
    const verlaufGespeichert = aufzeichnenVerlauf(state);

    if (abgeschlossen || zufallGestartet || verlaufGespeichert) {
      speichereState();
      publishState();
      if (abgeschlossen || zufallGestartet) { renderSteuerung(state); return; }
    }
    schnellUpdate();
  }, 1000);

  // Enter-Taste in Formularfeldern
  document.getElementById('neue-ressource-name')?.addEventListener('keydown', e => { if (e.key === 'Enter') ressourceHinzufuegenUI(); });
  document.getElementById('neue-ressource-wert')?.addEventListener('keydown', e => { if (e.key === 'Enter') ressourceHinzufuegenUI(); });
  document.getElementById('ereignis-neu-titel')?.addEventListener('keydown', e => { if (e.key === 'Enter') ereignisHinzufuegenUI(); });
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
  renderEreignisse(state);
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
      <button class="btn btn-rot" onclick="ressourceLoeschen('${res.id}')" title="Löschen">✕</button>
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
    <div class="zeile">
      <label>Zufällige Schwankung:</label>
      <input type="number" id="schwankung-breite-${res.id}" value="${res.schwankungsBreite ?? 20}" min="1" style="width:65px;">
      <span class="einheit">± Cr alle</span>
      <input type="number" id="schwankung-intervall-${res.id}" value="${res.schwankungsIntervall ?? 2}" min="0.1" step="0.5" style="width:55px;">
      <span class="einheit">Min</span>
      <button class="btn ${res.zufallsModus ? 'btn-rot' : 'btn-gruen'}" onclick="zufallsModusUmschaltenUI('ressource','${res.id}')">${res.zufallsModus ? '■ Stoppen' : '▶ Starten'}</button>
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
            📁 Bild
          </label>
          <input type="file" id="upload-${org.id}" accept="image/*" style="display:none"
            onchange="bildHochladen('${org.id}', this)">
          ${org.bild ? `<button class="btn btn-rot" style="font-size:0.72rem;padding:3px 7px;" onclick="bildEntfernen('${org.id}')">✕</button>` : ''}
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
    <div class="zeile">
      <label>Zufällige Schwankung:</label>
      <input type="number" id="org-schwankung-breite-${org.id}" value="${org.schwankungsBreite ?? 20}" min="1" style="width:65px;">
      <span class="einheit">± Cr alle</span>
      <input type="number" id="org-schwankung-intervall-${org.id}" value="${org.schwankungsIntervall ?? 2}" min="0.1" step="0.5" style="width:55px;">
      <span class="einheit">Min</span>
      <button class="btn ${org.zufallsModus ? 'btn-rot' : 'btn-gruen'}" onclick="zufallsModusUmschaltenUI('organisation','${org.id}')">${org.zufallsModus ? '■ Stoppen' : '▶ Starten'}</button>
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
  const richtung = u.endWert >= u.startWert ? '▲' : '▼';

  return `
    <div class="uebergang-box" data-fortschritt="${item.id}" data-typ="${typ}">
      <div class="uebergang-zeile">
        <span>${richtung} ${Math.abs(u.endWert - u.startWert)} Cr → ${u.endWert} Cr</span>
        <div class="fortschritt-container">
          <div class="fortschritt-balken" style="width:${pct.toFixed(1)}%"></div>
        </div>
        <span data-restzeit>${zeitFormatieren((u.endZeit - jetzt) / 1000)}</span>
        <button class="btn btn-rot" style="padding:2px 7px;font-size:0.72rem;"
          onclick="uebergangStoppenUI('${item.id}','${typ}')">Stopp</button>
      </div>
    </div>
  `;
}

// ── Ereignisse ────────────────────────────────────────────────────

function renderEreignisse(state) {
  const liste = document.getElementById('ereignis-liste');
  if (!liste) return;

  const ereignisse = state.ereignisse || [];
  if (ereignisse.length === 0) {
    liste.innerHTML = `<div class="leer-hinweis">Noch keine Ereignisse angelegt.<br>Erstelle ein Ereignis im Formular unten.</div>`;
    return;
  }

  liste.innerHTML = '';
  ereignisse.forEach(e => {
    const info = EREIGNIS_TYPEN[e.typ] || EREIGNIS_TYPEN.info;
    const div = document.createElement('div');
    div.className = 'karte ereignis-karte' + (e.aktiv ? ' ereignis-aktiv-karte' : '');
    div.style.borderLeftColor = info.farbe;

    div.innerHTML = `
      <div class="karte-header" style="margin-bottom:8px;">
        <span style="font-size:1.3rem;flex-shrink:0;">${info.icon}</span>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:600;font-size:0.92rem;">${escHtml(e.titel)}</div>
          ${e.text ? `<div style="color:var(--text-dim);font-size:0.78rem;margin-top:2px;">${escHtml(e.text)}</div>` : ''}
        </div>
        <span class="ereignis-typ-badge" style="border-color:${info.farbe};color:${info.farbe};">${info.label}</span>
        ${e.aktiv ? `<span class="ereignis-aktiv-marke">● AKTIV</span>` : ''}
      </div>
      <div class="zeile" style="margin-bottom:0;">
        ${e.aktiv
          ? `<button class="btn btn-rot" onclick="ereignisAusblendenUI()">⬛ Ausblenden</button>`
          : `<button class="btn btn-gold" onclick="ereignisAktivierenUI('${e.id}')">▶ Anzeigen</button>`
        }
        <button class="btn btn-rot" onclick="ereignisLoeschenUI('${e.id}')">✕ Löschen</button>
      </div>
    `;
    liste.appendChild(div);
  });
}

// ── Einstellungen ─────────────────────────────────────────────────

function renderEinstellungen(state) {
  const el = document.getElementById('diagramm-fenster');
  if (el && document.activeElement !== el) el.value = state.diagrammFenster;
  const verlaufEl = document.getElementById('verlauf-intervall');
  if (verlaufEl && document.activeElement !== verlaufEl) verlaufEl.value = state.verlaufIntervallSek;
  renderThemaAuswahl(state);
}

function renderThemaAuswahl(state) {
  const container = document.getElementById('thema-raster');
  if (!container) return;
  container.innerHTML = '';

  Object.entries(THEMEN).forEach(([id, thema]) => {
    const istAktiv = (state.thema || 'starwars') === id;
    const div = document.createElement('div');
    div.className = 'thema-karte' + (istAktiv ? ' aktiv' : '');
    div.style.background = thema.vars['--bg-card'];

    const bg  = thema.vars['--bg'];
    const ak  = thema.vars['--akzent'];
    const ak2 = thema.vars['--akzent2'];

    div.innerHTML = `
      <div class="thema-farbbalk">
        <div style="flex:3;background:${bg}"></div>
        <div style="flex:1;background:${ak}"></div>
        <div style="flex:1;background:${ak2}"></div>
      </div>
      <div class="thema-karten-name">${thema.name}</div>
      ${istAktiv ? '<div class="thema-aktiv-label">✓ Aktiv</div>' : ''}
    `;
    div.onclick = () => themaWaehlenUI(id);
    container.appendChild(div);
  });
}

// ── Live-Update ──────────────────────────────────────────────────

function schnellUpdate() {
  const jetzt = Date.now();
  const state = getState();

  document.querySelectorAll('[data-badge]').forEach(el => {
    const id = el.dataset.badge;
    const item = [...state.ressourcen, ...state.organisationen].find(i => i.id === id);
    if (item) el.textContent = Math.round(berechneWert(item, jetzt)) + ' Cr';
  });

  document.querySelectorAll('[data-fortschritt]').forEach(el => {
    const id  = el.dataset.fortschritt;
    const typ = el.dataset.typ;
    const liste = typ === 'organisation' ? state.organisationen : state.ressourcen;
    const item = liste.find(i => i.id === id);
    if (!item?.uebergang) return;

    const u = item.uebergang;
    const dauer = u.endZeit - u.startZeit;
    const pct = dauer > 0 ? Math.min(100, ((jetzt - u.startZeit) / dauer) * 100) : 100;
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
  if (!name) { nameEl.focus(); nameEl.style.borderBottomColor = 'var(--rot)'; return; }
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
  if (isNaN(delta) || delta === 0) { if (deltaEl) { deltaEl.style.borderColor = 'var(--rot)'; setTimeout(() => deltaEl.style.borderColor = '', 1500); } return; }
  if (isNaN(dauer) || dauer <= 0) { if (dauerEl) { dauerEl.style.borderColor = 'var(--rot)'; setTimeout(() => dauerEl.style.borderColor = '', 1500); } return; }
  uebergangStarten(typ, id, delta, dauer);
  if (deltaEl) deltaEl.value = '';
  renderSteuerung(getState());
}

function zufallsModusUmschaltenUI(typ, id) {
  const prefix = typ === 'ressource' ? '' : 'org-';
  const liste = typ === 'ressource' ? getState().ressourcen : getState().organisationen;
  const item = liste.find(r => r.id === id);
  if (!item) return;
  const breiteEl = document.getElementById(prefix + 'schwankung-breite-' + id);
  const intervallEl = document.getElementById(prefix + 'schwankung-intervall-' + id);
  const breite = Math.max(1, parseInt(breiteEl?.value) || 20);
  const intervall = Math.max(0.1, parseFloat(intervallEl?.value) || 2);
  zufallsModusSetzen(typ, id, !item.zufallsModus, breite, intervall);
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
  if (datei.size > 2 * 1024 * 1024) { alert('Bild zu groß (max. 2 MB).'); input.value = ''; return; }
  const reader = new FileReader();
  reader.onload = e => { organisationAktualisieren(orgId, { bild: e.target.result }); renderOrganisationen(getState()); };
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

function verlaufIntervallAendernUI() {
  const val = parseInt(document.getElementById('verlauf-intervall')?.value);
  if (!isNaN(val) && val >= 5) verlaufIntervallSetzen(val);
}

function spielstandReset() {
  if (!confirm('Spielstand wirklich vollständig zurücksetzen?\nAlle Ressourcen, Verläufe und Übergänge werden gelöscht.')) return;
  spielstandZuruecksetzen();
  themaAnwenden(getState());
  renderSteuerung(getState());
}

function spielstandExportierenUI() {
  const daten = spielstandExportieren();
  const blob = new Blob([JSON.stringify(daten, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `planspiel-vorlage-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function spielstandImportierenUI(input) {
  const datei = input.files[0];
  if (!datei) return;
  const reader = new FileReader();
  reader.onload = e => {
    let vorlage;
    try { vorlage = JSON.parse(e.target.result); } catch (err) { alert('Ungültige Datei: kein gültiges JSON.'); input.value = ''; return; }
    if (!vorlage || typeof vorlage !== 'object') { alert('Ungültige Vorlagen-Datei.'); input.value = ''; return; }
    if (!confirm('Vorlage importieren? Der aktuelle Spielstand (Ressourcen, Verläufe, Übergänge) wird ersetzt.')) { input.value = ''; return; }
    spielstandImportieren(vorlage);
    themaAnwenden(getState());
    renderSteuerung(getState());
    input.value = '';
  };
  reader.readAsText(datei);
}

// ── Thema ─────────────────────────────────────────────────────────

function themaWaehlenUI(themaId) {
  themaSetzen(themaId);
  themaAnwenden(getState());
  renderEinstellungen(getState());
}

// ── Ereignisse ────────────────────────────────────────────────────

function ereignisTypWaehlen(typ) {
  neuesEreignisTyp = typ;
  document.querySelectorAll('.ereignis-typ-btn').forEach(btn => {
    btn.classList.toggle('aktiv', btn.dataset.typ === typ);
  });
}

function ereignisHinzufuegenUI() {
  const titelEl = document.getElementById('ereignis-neu-titel');
  const textEl  = document.getElementById('ereignis-neu-text');
  const titel = titelEl.value.trim();
  const text  = textEl.value.trim();
  if (!titel) { titelEl.focus(); titelEl.style.borderColor = 'var(--rot)'; setTimeout(() => titelEl.style.borderColor = '', 1500); return; }
  ereignisHinzufuegen(titel, text, neuesEreignisTyp);
  titelEl.value = '';
  textEl.value  = '';
  renderEreignisse(getState());
}

function ereignisLoeschenUI(id) {
  ereignisEntfernen(id);
  renderEreignisse(getState());
}

function ereignisAktivierenUI(id) {
  ereignisAktivieren(id);
  renderEreignisse(getState());
}

function ereignisAusblendenUI() {
  ereignisDeaktivieren();
  renderEreignisse(getState());
}
