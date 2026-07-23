// Planspiel Visualisierung — State Management
// Synchronisation läuft über die Sync-Schicht (js/sync.js): Server (SSE) wenn
// verfügbar, sonst BroadcastChannel als lokaler Fallback.

const STORAGE_KEY = 'planspiel_state_v1';

const STANDARD_ORGANISATIONEN = [
  { id: 'hutt',     name: 'Hutt-Kartell',  basisWert: 500, farbe: '#c17a30', bild: null, verlauf: [], uebergang: null, zufallsModus: false, schwankungsBreite: 20, schwankungsIntervall: 2 },
  { id: 'schwarze', name: 'Schwarze Sonne', basisWert: 400, farbe: '#9b2335', bild: null, verlauf: [], uebergang: null, zufallsModus: false, schwankungsBreite: 20, schwankungsIntervall: 2 },
  { id: 'crimson',  name: 'Crimson Dawn',   basisWert: 450, farbe: '#DC143C', bild: null, verlauf: [], uebergang: null, zufallsModus: false, schwankungsBreite: 20, schwankungsIntervall: 2 },
  { id: 'pyke',     name: 'Pyke-Syndikat',  basisWert: 350, farbe: '#5b6fa8', bild: null, verlauf: [], uebergang: null, zufallsModus: false, schwankungsBreite: 20, schwankungsIntervall: 2 },
];

const STANDARD_STATE = () => ({
  ressourcen: [],
  organisationen: STANDARD_ORGANISATIONEN.map(o => ({ ...o, verlauf: [{ zeit: Date.now(), wert: o.basisWert }] })),
  diagrammFenster: 60,
  verlaufIntervallSek: 30,
  thema: 'starwars',
  ereignisse: [],
});

let _state = null;
let _letzterVerlauf = 0;

// ── Persistenz ──────────────────────────────────────────────────

function ladeState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      _state = JSON.parse(raw);
      // Migration: neue Felder sicherstellen
      if (!_state.thema) _state.thema = 'starwars';
      if (!_state.ereignisse) _state.ereignisse = [];
      if (!_state.verlaufIntervallSek) _state.verlaufIntervallSek = 30;
      [...(_state.ressourcen || []), ...(_state.organisationen || [])].forEach(r => {
        if (r.zufallsModus === undefined) r.zufallsModus = false;
        if (r.schwankungsBreite === undefined) r.schwankungsBreite = 20;
        if (r.schwankungsIntervall === undefined) r.schwankungsIntervall = 2;
      });
      return;
    }
  } catch (e) { /* ignore */ }
  _state = STANDARD_STATE();
}

function speichereState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(_state)); } catch (e) { /* ignore */ }
}

function getState() {
  if (!_state) ladeState();
  return _state;
}

// Aktuellen State über die Sync-Schicht an alle anderen Fenster senden.
function publishState() {
  SyncLayer.publish(_state);
}

function updateState(fn) {
  if (!_state) ladeState();
  fn(_state);
  speichereState();
  publishState();
}

// ── Wertberechnung (Interpolation) ──────────────────────────────

function berechneWert(item, jetzt = Date.now()) {
  if (!item.uebergang) return item.basisWert;
  const u = item.uebergang;
  if (jetzt >= u.endZeit) return u.endWert;
  if (jetzt <= u.startZeit) return u.startWert;
  const t = (jetzt - u.startZeit) / (u.endZeit - u.startZeit);
  return u.startWert + (u.endWert - u.startWert) * t;
}

// ── Abgeschlossene Übergänge bereinigen ─────────────────────────

function bereinigUebergaenge(state) {
  const jetzt = Date.now();
  let geaendert = false;
  [...state.ressourcen, ...state.organisationen].forEach(item => {
    if (item.uebergang && jetzt >= item.uebergang.endZeit) {
      item.basisWert = Math.round(item.uebergang.endWert);
      item.verlauf.push({ zeit: jetzt, wert: item.basisWert });
      item.uebergang = null;
      geaendert = true;
    }
  });
  return geaendert;
}

// ── Verlauf aufzeichnen ─────────────────────────────────────────

function aufzeichnenVerlauf(state) {
  const jetzt = Date.now();
  const intervallMs = (state.verlaufIntervallSek || 30) * 1000;
  if (jetzt - _letzterVerlauf < intervallMs) return false;
  _letzterVerlauf = jetzt;
  const grenze = jetzt - 6 * 60 * 60 * 1000;
  [...state.ressourcen, ...state.organisationen].forEach(item => {
    const wert = Math.round(berechneWert(item, jetzt));
    item.verlauf.push({ zeit: jetzt, wert });
    item.verlauf = item.verlauf.filter(p => p.zeit >= grenze);
  });
  return true;
}

// ── Ressourcen ──────────────────────────────────────────────────

function ressourceHinzufuegen(name, startWert) {
  updateState(s => {
    s.ressourcen.push({
      id: 'r_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name,
      basisWert: startWert,
      verlauf: [{ zeit: Date.now(), wert: startWert }],
      uebergang: null,
      zufallsModus: false,
      schwankungsBreite: 20,
      schwankungsIntervall: 2,
    });
  });
}

function ressourceEntfernen(id) {
  updateState(s => { s.ressourcen = s.ressourcen.filter(r => r.id !== id); });
}

function ressourceUmbenennen(id, name) {
  updateState(s => {
    const r = s.ressourcen.find(r => r.id === id);
    if (r) r.name = name;
  });
}

// ── Wert direkt setzen ──────────────────────────────────────────

function wertSetzen(typ, id, neuerWert) {
  updateState(s => {
    const liste = typ === 'ressource' ? s.ressourcen : s.organisationen;
    const item = liste.find(i => i.id === id);
    if (!item) return;
    item.basisWert = neuerWert;
    item.uebergang = null;
    item.verlauf.push({ zeit: Date.now(), wert: neuerWert });
  });
}

// ── Sanften Übergang starten ────────────────────────────────────

function uebergangStarten(typ, id, delta, dauerMinuten) {
  updateState(s => {
    const liste = typ === 'ressource' ? s.ressourcen : s.organisationen;
    const item = liste.find(i => i.id === id);
    if (!item) return;
    const jetzt = Date.now();
    const startWert = berechneWert(item, jetzt);
    const endWert = Math.max(0, Math.round(startWert + delta));
    item.uebergang = { startWert: Math.round(startWert), endWert, startZeit: jetzt, endZeit: jetzt + dauerMinuten * 60000 };
  });
}

function uebergangAbbrechen(typ, id) {
  updateState(s => {
    const liste = typ === 'ressource' ? s.ressourcen : s.organisationen;
    const item = liste.find(i => i.id === id);
    if (!item?.uebergang) return;
    item.basisWert = Math.round(berechneWert(item, Date.now()));
    item.uebergang = null;
  });
}

// ── Zufällige Schwankung ─────────────────────────────────────────
// Alternative zur "Sanften Änderung": statt eines einzelnen Übergangs
// zu einem Zielwert, reiht sich hier fortlaufend ein neuer, zufällig
// gerichteter Übergang an den vorherigen an, solange der Modus aktiv ist.

function zufallsModusSetzen(typ, id, aktiv, schwankungsBreite, schwankungsIntervall) {
  updateState(s => {
    const liste = typ === 'ressource' ? s.ressourcen : s.organisationen;
    const r = liste.find(r => r.id === id);
    if (!r) return;
    r.zufallsModus = aktiv;
    if (schwankungsBreite != null) r.schwankungsBreite = schwankungsBreite;
    if (schwankungsIntervall != null) r.schwankungsIntervall = schwankungsIntervall;
    if (!aktiv && r.uebergang) {
      r.basisWert = Math.round(berechneWert(r, Date.now()));
      r.uebergang = null;
    }
  });
}

function aktualisiereZufallsSchwankungen(state) {
  const jetzt = Date.now();
  let geaendert = false;
  [...state.ressourcen, ...state.organisationen].forEach(item => {
    if (!item.zufallsModus || item.uebergang) return;
    const breite = item.schwankungsBreite || 20;
    const intervallMin = item.schwankungsIntervall || 2;
    const delta = Math.round((Math.random() * 2 - 1) * breite);
    const startWert = item.basisWert;
    const endWert = Math.max(0, startWert + delta);
    item.uebergang = { startWert, endWert, startZeit: jetzt, endZeit: jetzt + intervallMin * 60000 };
    geaendert = true;
  });
  return geaendert;
}

// ── Organisationen ──────────────────────────────────────────────

function organisationAktualisieren(id, aenderungen) {
  updateState(s => {
    const org = s.organisationen.find(o => o.id === id);
    if (org) Object.assign(org, aenderungen);
  });
}

// ── Thema ───────────────────────────────────────────────────────

function themaSetzen(themaId) {
  updateState(s => { s.thema = themaId; });
}

// ── Ereignisse ──────────────────────────────────────────────────

function ereignisHinzufuegen(titel, text, typ) {
  updateState(s => {
    s.ereignisse.push({ id: 'ev_' + Date.now(), titel, text, typ, aktiv: false });
  });
}

function ereignisEntfernen(id) {
  updateState(s => { s.ereignisse = s.ereignisse.filter(e => e.id !== id); });
}

function ereignisAktivieren(id) {
  updateState(s => { s.ereignisse.forEach(e => { e.aktiv = e.id === id; }); });
}

function ereignisDeaktivieren() {
  updateState(s => { s.ereignisse.forEach(e => { e.aktiv = false; }); });
}

// ── Einstellungen ───────────────────────────────────────────────

function diagrammFensterSetzen(minuten) {
  updateState(s => { s.diagrammFenster = minuten; });
}

function verlaufIntervallSetzen(sekunden) {
  updateState(s => { s.verlaufIntervallSek = sekunden; });
}

function spielstandZuruecksetzen() {
  _state = STANDARD_STATE();
  speichereState();
  publishState();
}

// ── Vorlagen-Export/Import ──────────────────────────────────────
// Exportiert/importiert nur die "Setup"-Daten (Namen, Startpreise,
// Farben, Bilder, Einstellungen) — keine Verläufe oder laufenden
// Übergänge, damit ein Import immer als frischer Spielstand beginnt.

function spielstandExportieren() {
  const s = getState();
  return {
    formatVersion: 1,
    ressourcen: s.ressourcen.map(r => ({
      name: r.name, basisWert: r.basisWert,
      zufallsModus: r.zufallsModus, schwankungsBreite: r.schwankungsBreite, schwankungsIntervall: r.schwankungsIntervall,
    })),
    organisationen: s.organisationen.map(o => ({
      id: o.id, name: o.name, basisWert: o.basisWert, farbe: o.farbe, bild: o.bild,
      zufallsModus: o.zufallsModus, schwankungsBreite: o.schwankungsBreite, schwankungsIntervall: o.schwankungsIntervall,
    })),
    diagrammFenster: s.diagrammFenster,
    verlaufIntervallSek: s.verlaufIntervallSek,
    thema: s.thema,
    ereignisse: s.ereignisse.map(e => ({ titel: e.titel, text: e.text, typ: e.typ })),
  };
}

function spielstandImportieren(vorlage) {
  const jetzt = Date.now();
  const neu = STANDARD_STATE();

  if (Array.isArray(vorlage.ressourcen)) {
    neu.ressourcen = vorlage.ressourcen.map(r => ({
      id: 'r_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: r.name, basisWert: r.basisWert,
      verlauf: [{ zeit: jetzt, wert: r.basisWert }], uebergang: null,
      zufallsModus: !!r.zufallsModus, schwankungsBreite: r.schwankungsBreite ?? 20, schwankungsIntervall: r.schwankungsIntervall ?? 2,
    }));
  }

  if (Array.isArray(vorlage.organisationen)) {
    neu.organisationen = neu.organisationen.map(standardOrg => {
      const importOrg = vorlage.organisationen.find(o => o.id === standardOrg.id);
      if (!importOrg) return standardOrg;
      return {
        ...standardOrg,
        name: importOrg.name, basisWert: importOrg.basisWert, farbe: importOrg.farbe, bild: importOrg.bild ?? null,
        verlauf: [{ zeit: jetzt, wert: importOrg.basisWert }], uebergang: null,
        zufallsModus: !!importOrg.zufallsModus, schwankungsBreite: importOrg.schwankungsBreite ?? 20, schwankungsIntervall: importOrg.schwankungsIntervall ?? 2,
      };
    });
  }

  if (typeof vorlage.diagrammFenster === 'number') neu.diagrammFenster = vorlage.diagrammFenster;
  if (typeof vorlage.verlaufIntervallSek === 'number') neu.verlaufIntervallSek = vorlage.verlaufIntervallSek;
  if (typeof vorlage.thema === 'string') neu.thema = vorlage.thema;
  if (Array.isArray(vorlage.ereignisse)) {
    neu.ereignisse = vorlage.ereignisse.map(e => ({
      id: 'ev_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      titel: e.titel, text: e.text, typ: e.typ, aktiv: false,
    }));
  }

  _state = neu;
  speichereState();
  publishState();
}

// ── Sync-Anbindung ──────────────────────────────────────────────

let _appCallbacks = [];
let _syncInitialisiert = false;
let _syncModusCallback = null;

// Registriert einen Callback, der bei eingehenden State-Updates (von anderen
// Fenstern/Geräten) aufgerufen wird. Initialisiert beim ersten Aufruf die
// Sync-Schicht.
function beiStateUpdate(callback) {
  _appCallbacks.push(callback);
  if (_syncInitialisiert) return;
  _syncInitialisiert = true;

  SyncLayer.init(
    (state) => {
      // Eingehender State von einem anderen Fenster/Gerät
      _state = state;
      speichereState();
      _appCallbacks.forEach(cb => cb(state));
    },
    (modus) => {
      if (_syncModusCallback) _syncModusCallback(modus);
    }
  );
}

// Optionaler Callback, der über den aktiven Sync-Modus informiert
// ('server' oder 'lokal').
function beiSyncModus(callback) {
  _syncModusCallback = callback;
  if (SyncLayer.modus !== 'init') callback(SyncLayer.modus);
}

// ── Hilfsfunktionen ─────────────────────────────────────────────

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function zeitFormatieren(restSek) {
  restSek = Math.max(0, Math.round(restSek));
  return restSek >= 60
    ? `${Math.floor(restSek / 60)} Min ${restSek % 60} Sek`
    : `${restSek} Sek`;
}
