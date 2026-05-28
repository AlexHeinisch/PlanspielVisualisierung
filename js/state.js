// Planspiel Visualisierung — State Management & BroadcastChannel

const KANAL = new BroadcastChannel('planspiel_mos_eisley');
const STORAGE_KEY = 'planspiel_state_v1';
const VERLAUF_INTERVALL_MS = 30 * 1000;

const STANDARD_ORGANISATIONEN = [
  { id: 'hutt',     name: 'Hutt-Kartell',  basisWert: 500, farbe: '#c17a30', bild: null, verlauf: [], uebergang: null },
  { id: 'schwarze', name: 'Schwarze Sonne', basisWert: 400, farbe: '#9b2335', bild: null, verlauf: [], uebergang: null },
  { id: 'crimson',  name: 'Crimson Dawn',   basisWert: 450, farbe: '#DC143C', bild: null, verlauf: [], uebergang: null },
  { id: 'pyke',     name: 'Pyke-Syndikat',  basisWert: 350, farbe: '#5b6fa8', bild: null, verlauf: [], uebergang: null },
];

const STANDARD_STATE = () => ({
  ressourcen: [],
  organisationen: STANDARD_ORGANISATIONEN.map(o => ({ ...o, verlauf: [{ zeit: Date.now(), wert: o.basisWert }] })),
  diagrammFenster: 60,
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

function updateState(fn) {
  if (!_state) ladeState();
  fn(_state);
  speichereState();
  KANAL.postMessage({ typ: 'STATE_UPDATE', state: _state });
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
  if (jetzt - _letzterVerlauf < VERLAUF_INTERVALL_MS) return false;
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

function spielstandZuruecksetzen() {
  _state = STANDARD_STATE();
  speichereState();
  KANAL.postMessage({ typ: 'STATE_UPDATE', state: _state });
}

// ── Kanal-Listener ──────────────────────────────────────────────

function beiStateUpdate(callback) {
  KANAL.addEventListener('message', e => {
    if (e.data?.typ === 'STATE_UPDATE') {
      _state = e.data.state;
      callback(_state);
    }
  });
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
