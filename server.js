// Planspiel-Visualisierung — Sync-Server
//
// Zweck: Liefert die HTML/JS/CSS-Dateien aus UND synchronisiert den Spielstand
// in Echtzeit zwischen allen verbundenen Fenstern – auch über mehrere Geräte
// (z.B. Beamer-PC + Laptop des Spielleiters im selben WLAN).
//
// Technik: Reines Node.js, KEINE externen Pakete nötig.
//   - Empfang (Server -> Browser): Server-Sent Events unter /events
//   - Senden  (Browser -> Server): HTTP POST unter /state
//   - Persistenz: state.json im Projektordner (übersteht Neustart)
//
// Start:   node server.js   (optional: PORT=8080 node server.js)
// Öffnen:  Steuerung   ->  http://<IP-des-PCs>:8080/control.html
//          Anzeige     ->  http://<IP-des-PCs>:8080/display.html

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 8080;
const ROOT = __dirname;
const STATE_DATEI = path.join(ROOT, 'state.json');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

// ── Standard-Spielstand (identisch zu js/state.js) ────────────────
function standardState() {
  const jetzt = Date.now();
  const orgs = [
    { id: 'hutt',     name: 'Hutt-Kartell',   basisWert: 500, farbe: '#c17a30' },
    { id: 'schwarze', name: 'Schwarze Sonne',  basisWert: 400, farbe: '#9b2335' },
    { id: 'crimson',  name: 'Crimson Dawn',    basisWert: 450, farbe: '#DC143C' },
    { id: 'pyke',     name: 'Pyke-Syndikat',   basisWert: 350, farbe: '#5b6fa8' },
  ].map(o => ({ ...o, bild: null, uebergang: null, verlauf: [{ zeit: jetzt, wert: o.basisWert }] }));

  return { ressourcen: [], organisationen: orgs, diagrammFenster: 60, verlaufIntervallSek: 30, thema: 'starwars', ereignisse: [] };
}

// ── State laden / speichern ───────────────────────────────────────
let state;
try {
  state = JSON.parse(fs.readFileSync(STATE_DATEI, 'utf8'));
  console.log('[Server] Spielstand aus state.json geladen.');
} catch (_) {
  state = standardState();
  console.log('[Server] Neuer Standard-Spielstand erstellt.');
}

let speicherTimer = null;
function speichereVerzoegert() {
  // Gebündeltes Schreiben, um häufige Updates nicht jedes Mal auf Platte zu schreiben.
  if (speicherTimer) return;
  speicherTimer = setTimeout(() => {
    speicherTimer = null;
    fs.writeFile(STATE_DATEI, JSON.stringify(state), err => {
      if (err) console.error('[Server] Speichern fehlgeschlagen:', err.message);
    });
  }, 500);
}

// ── SSE-Clients ───────────────────────────────────────────────────
const clients = new Set();

function sendeAn(res, obj) {
  res.write(`data: ${JSON.stringify(obj)}\n\n`);
}

function broadcast(sender) {
  const nachricht = `data: ${JSON.stringify({ typ: 'STATE', state, sender })}\n\n`;
  for (const res of clients) {
    try { res.write(nachricht); } catch (_) { /* Client weg */ }
  }
}

// ── Request-Body lesen ────────────────────────────────────────────
function leseBody(req, maxBytes = 12 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let daten = '';
    let zuGross = false;
    req.on('data', chunk => {
      daten += chunk;
      if (daten.length > maxBytes) { zuGross = true; req.destroy(); }
    });
    req.on('end', () => zuGross ? reject(new Error('Body zu groß')) : resolve(daten));
    req.on('error', reject);
  });
}

// ── Statische Dateien ─────────────────────────────────────────────
function serviereDatei(req, res) {
  let pfad = decodeURIComponent(req.url.split('?')[0]);
  if (pfad === '/') pfad = '/control.html';

  const vollPfad = path.join(ROOT, pfad);
  // Pfad-Traversal verhindern
  if (!vollPfad.startsWith(ROOT + path.sep) && vollPfad !== ROOT) {
    res.writeHead(403); return res.end('Verboten');
  }
  fs.stat(vollPfad, (err, stat) => {
    if (err || !stat.isFile()) { res.writeHead(404); return res.end('Nicht gefunden'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(vollPfad)] || 'application/octet-stream' });
    fs.createReadStream(vollPfad).pipe(res);
  });
}

// ── Server ────────────────────────────────────────────────────────
const server = http.createServer(async (req, res) => {
  // SSE-Stream: Anzeige/Steuerung abonnieren hier Updates
  if (req.url === '/events' && req.method === 'GET') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 2000\n\n');
    sendeAn(res, { typ: 'STATE', state, sender: 'server' }); // sofort aktuellen Stand senden
    clients.add(res);

    const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch (_) {} }, 25000);
    req.on('close', () => { clearInterval(ping); clients.delete(res); });
    return;
  }

  // State-Update von einem Client empfangen
  if (req.url === '/state' && req.method === 'POST') {
    try {
      const body = await leseBody(req);
      const daten = JSON.parse(body);
      if (daten && daten.state && typeof daten.state === 'object') {
        state = daten.state;
        speichereVerzoegert();
        broadcast(daten.sender || 'unbekannt');
        res.writeHead(204); return res.end();
      }
      res.writeHead(400); return res.end('Ungültiger State');
    } catch (e) {
      res.writeHead(400); return res.end('Fehler: ' + e.message);
    }
  }

  // Alles andere: statische Dateien
  serviereDatei(req, res);
});

server.listen(PORT, () => {
  console.log('\n  ╔══════════════════════════════════════════════════════╗');
  console.log('  ║   PLANSPIEL-VISUALISIERUNG — Sync-Server läuft        ║');
  console.log('  ╚══════════════════════════════════════════════════════╝\n');
  console.log('  Auf diesem Gerät:');
  console.log(`     Steuerung:  http://localhost:${PORT}/control.html`);
  console.log(`     Anzeige:    http://localhost:${PORT}/display.html\n`);

  const netze = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(netze)) {
    for (const n of netze[name]) {
      if (n.family === 'IPv4' && !n.internal) ips.push(n.address);
    }
  }
  if (ips.length) {
    console.log('  Im selben WLAN (z.B. Laptop + Beamer-PC):');
    ips.forEach(ip => {
      console.log(`     Steuerung:  http://${ip}:${PORT}/control.html`);
      console.log(`     Anzeige:    http://${ip}:${PORT}/display.html`);
    });
    console.log('');
  }
  console.log('  Beenden mit Strg+C\n');
});
