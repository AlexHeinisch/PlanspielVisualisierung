# Planspiel-Visualisierung — Mos Eisley Marktplatz

Anzeige- und Steuerungstool für das Pfadfinder-Planspiel. Es gibt zwei Seiten:

- **`display.html`** — Anzeigescreen für Beamer/Leinwand: Liniendiagramm der
  Ressourcenpreise, Balkendiagramm der vier kriminellen Organisationen (mit Logo
  und Farbe) sowie ein Ereignis-Overlay.
- **`control.html`** — Steuerscreen für die Spielleitung: Werte setzen, sanfte
  Preisänderungen über die Zeit, Organisationen anpassen, Ereignisse auslösen,
  Thema/Branding wählen.

Alles läuft **vollständig offline** — Schriften und Diagrammbibliothek sind lokal
enthalten, es wird keine Internetverbindung benötigt.

## Zwei Betriebsarten

### A) Server-Modus — empfohlen (geräteübergreifend)

Synchronisiert die Screens über mehrere **Geräte und Browser** hinweg, z.B.
Beamer-PC zeigt `display.html`, Laptop der Spielleitung steuert über `control.html`
— beide im selben WLAN.

Voraussetzung: [Node.js](https://nodejs.org) (Version 18 oder neuer).

```bash
node server.js
```

Dann im Browser öffnen (die genauen Adressen zeigt der Server beim Start an):

- Steuerung: `http://localhost:8080/control.html`
- Anzeige:   `http://localhost:8080/display.html`

Für ein zweites Gerät im selben WLAN die angezeigte Netzwerk-Adresse verwenden,
z.B. `http://192.168.0.42:8080/display.html`.

Der Spielstand wird in `state.json` gespeichert und übersteht einen Neustart.

Anderer Port: `PORT=9000 node server.js`

### B) Lokal-Modus — ohne Installation

Einfach `control.html` und `display.html` per Doppelklick im Browser öffnen.
Die Synchronisation läuft dann über den `BroadcastChannel` des Browsers.

> **Einschränkung:** Funktioniert nur zwischen Tabs/Fenstern **desselben Browsers
> auf demselben Gerät**. Für zwei Geräte (Beamer + Laptop) den Server-Modus nutzen.

Der Steuerscreen zeigt oben rechts an, welcher Modus gerade aktiv ist
(🟢 Server bzw. 🔵 Lokal).

## Funktionen

- **Ressourcen** beliebig anlegen, umbenennen, löschen; Wert direkt setzen oder
  sanft über X Credits in Y Minuten verändern (mit Fortschrittsanzeige).
- **Kriminelle Organisationen** (4 Stück, voreingestellt, frei umbenennbar):
  Wert, Balkenfarbe und Logo (Datei-Upload) anpassbar.
- **Ereignisse** vorbereiten (Info / Warnung / Krise / Erfolg) und als Overlay auf
  dem Anzeigescreen ein-/ausblenden — immer nur eines gleichzeitig aktiv.
- **Themes / Branding**: Mos Eisley (Star Wars), Neon City (Cyberpunk),
  Königsmarkt (Fantasy), Hafen von Tortuga (Seefahrer), Dusty Creek (Western).
- **Diagramm-Zeitfenster** einstellbar; Spielstand zurücksetzbar.

## Projektstruktur

```
control.html / display.html   Die beiden Seiten
server.js                     Sync-Server (Server-Modus, ohne externe Pakete)
css/style.css                 Styling + Theme-Variablen
css/fonts.css, css/fonts/     Lokale Schriften (offline)
js/sync.js                    Sync-Schicht (Server-SSE bzw. BroadcastChannel)
js/state.js                   Spielstand-Verwaltung
js/themes.js                  Theme-Definitionen + Ereignistypen
js/display.js / js/control.js Logik der jeweiligen Seite
js/vendor/                    Chart.js (lokal, offline)
```
