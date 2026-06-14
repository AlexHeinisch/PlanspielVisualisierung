// Sync-Schicht: synchronisiert den State zwischen Steuer- und Anzeigescreen.
//
// Zwei Betriebsarten, automatisch gewählt:
//   1. SERVER  – Wenn die Seiten über http(s):// von server.js ausgeliefert
//                werden. Sync läuft über Server-Sent Events (Empfang) und
//                fetch-POST (Senden). Funktioniert geräte- und browserübergreifend
//                (z.B. Beamer-PC + Laptop des Spielleiters im selben WLAN).
//   2. LOKAL   – Wenn die Seiten direkt als Datei (file://) geöffnet werden
//                oder kein Server erreichbar ist. Sync über BroadcastChannel
//                (nur zwischen Tabs/Fenstern desselben Browsers auf demselben Gerät).

const SyncLayer = (() => {
  const clientId = 'c_' + Math.random().toString(36).slice(2, 10);
  let modus = 'init';          // 'server' | 'lokal' | 'init'
  let onStateCb = null;
  let bc = null;
  let es = null;
  let modusCb = null;

  function init(onState, onModus) {
    onStateCb = onState;
    modusCb = onModus || null;

    const istHttp = location.protocol === 'http:' || location.protocol === 'https:';
    if (istHttp) {
      verbindeServer();
    } else {
      starteLokal();
    }
  }

  function setModus(m) {
    if (modus === m) return;
    modus = m;
    if (modusCb) modusCb(m);
  }

  // ── Server-Modus (SSE) ────────────────────────────────────────
  function verbindeServer() {
    try {
      es = new EventSource('/events');

      es.addEventListener('message', e => {
        let msg;
        try { msg = JSON.parse(e.data); } catch (_) { return; }
        if (msg.typ === 'STATE' && msg.sender !== clientId) {
          setModus('server');
          if (onStateCb) onStateCb(msg.state);
        }
      });

      es.addEventListener('open', () => setModus('server'));

      es.addEventListener('error', () => {
        // Verbindung fehlgeschlagen oder Endpoint nicht vorhanden.
        // Wenn wir nie verbunden waren -> auf LOKAL zurückfallen.
        if (modus !== 'server') {
          try { es.close(); } catch (_) {}
          es = null;
          starteLokal();
        }
        // Wenn wir verbunden WAREN, versucht EventSource automatisch
        // erneut zu verbinden – nichts zu tun.
      });
    } catch (_) {
      starteLokal();
    }
  }

  // ── Lokal-Modus (BroadcastChannel) ────────────────────────────
  function starteLokal() {
    setModus('lokal');
    try {
      bc = new BroadcastChannel('planspiel_mos_eisley');
      bc.addEventListener('message', e => {
        if (e.data && e.data.typ === 'STATE_UPDATE' && onStateCb) {
          onStateCb(e.data.state);
        }
      });
    } catch (_) {
      bc = null; // BroadcastChannel nicht verfügbar
    }
  }

  // ── State veröffentlichen ─────────────────────────────────────
  function publish(state) {
    if (modus === 'server') {
      fetch('/state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sender: clientId, state }),
        keepalive: true,
      }).catch(() => {});
    } else if (bc) {
      bc.postMessage({ typ: 'STATE_UPDATE', state });
    }
  }

  return {
    init,
    publish,
    get modus() { return modus; },
    clientId,
  };
})();
