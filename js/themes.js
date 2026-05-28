// Themen-Definitionen und Ereignistypen

const THEMEN = {
  starwars: {
    name: 'Mos Eisley — Star Wars',
    marktplatzTitel: 'MOS EISLEY',
    untertitel: 'GALAKTISCHER MARKTPLATZ',
    vars: {
      '--bg':           '#080810',
      '--bg-card':      '#0f0f1e',
      '--bg-input':     '#16162a',
      '--akzent':       '#FFD700',
      '--akzent-dim':   '#a88c00',
      '--akzent-glow':  'rgba(255, 215, 0, 0.3)',
      '--akzent2':      '#4fc3f7',
      '--text':         '#e0e0f0',
      '--text-dim':     '#7777aa',
      '--border':       '#222244',
      '--bg-gradient':  'radial-gradient(ellipse at 20% 50%, #0a0a20, #080810 60%)',
      '--font-heading': "'Orbitron', sans-serif",
      '--font-body':    "'Exo 2', sans-serif",
    },
  },

  cyberpunk: {
    name: 'Neon City — Cyberpunk',
    marktplatzTitel: 'NEON CITY',
    untertitel: 'DATENMARKT SEKTOR 7',
    vars: {
      '--bg':           '#09090e',
      '--bg-card':      '#0e0e16',
      '--bg-input':     '#13131e',
      '--akzent':       '#ff2d78',
      '--akzent-dim':   '#aa1e52',
      '--akzent-glow':  'rgba(255, 45, 120, 0.35)',
      '--akzent2':      '#00f5ff',
      '--text':         '#e8e8ff',
      '--text-dim':     '#8888bb',
      '--border':       '#1e1e2e',
      '--bg-gradient':  'radial-gradient(ellipse at 10% 80%, #160010, #09090e 55%)',
      '--font-heading': "'Rajdhani', sans-serif",
      '--font-body':    "'Rajdhani', sans-serif",
    },
  },

  fantasy: {
    name: 'Königsmarkt — Fantasy',
    marktplatzTitel: 'DER KÖNIGSMARKT',
    untertitel: 'MARKTPLATZ DER ZÜNFTE',
    vars: {
      '--bg':           '#110c05',
      '--bg-card':      '#1b1408',
      '--bg-input':     '#231b0b',
      '--akzent':       '#d4a017',
      '--akzent-dim':   '#8f6c10',
      '--akzent-glow':  'rgba(212, 160, 23, 0.3)',
      '--akzent2':      '#4a8c3f',
      '--text':         '#f0e8d0',
      '--text-dim':     '#9a8a6a',
      '--border':       '#3a2810',
      '--bg-gradient':  'radial-gradient(ellipse at 50% 0%, #251808, #110c05 60%)',
      '--font-heading': "'Cinzel', serif",
      '--font-body':    "'Exo 2', sans-serif",
    },
  },

  seefahrer: {
    name: 'Hafen von Tortuga — Seefahrer',
    marktplatzTitel: 'HAFEN VON TORTUGA',
    untertitel: 'PIRATENMARKT',
    vars: {
      '--bg':           '#020c18',
      '--bg-card':      '#041625',
      '--bg-input':     '#061d32',
      '--akzent':       '#f0b429',
      '--akzent-dim':   '#a07820',
      '--akzent-glow':  'rgba(240, 180, 41, 0.3)',
      '--akzent2':      '#4dd0e1',
      '--text':         '#d8eaf5',
      '--text-dim':     '#5a8aaa',
      '--border':       '#0a2540',
      '--bg-gradient':  'radial-gradient(ellipse at 50% 100%, #041a30, #020c18 60%)',
      '--font-heading': "'Pirata One', cursive",
      '--font-body':    "'Exo 2', sans-serif",
    },
  },

  western: {
    name: 'Dusty Creek — Wilder Westen',
    marktplatzTitel: 'DUSTY CREEK',
    untertitel: 'FRONTIER HANDELSPOSTEN',
    vars: {
      '--bg':           '#140c04',
      '--bg-card':      '#1e1208',
      '--bg-input':     '#28180c',
      '--akzent':       '#d4893a',
      '--akzent-dim':   '#8c5c26',
      '--akzent-glow':  'rgba(212, 137, 58, 0.3)',
      '--akzent2':      '#c44b2b',
      '--text':         '#f5e8d0',
      '--text-dim':     '#9a7a5a',
      '--border':       '#3d2010',
      '--bg-gradient':  'radial-gradient(ellipse at 80% 20%, #2a1005, #140c04 60%)',
      '--font-heading': "'Rye', cursive",
      '--font-body':    "'Exo 2', sans-serif",
    },
  },
};

const EREIGNIS_TYPEN = {
  info:    { icon: 'ℹ️',  label: 'INFORMATION', farbe: '#4fc3f7' },
  warnung: { icon: '⚠️',  label: 'WARNUNG',     farbe: '#FFB300' },
  fehler:  { icon: '⛔',  label: 'KRISE',       farbe: '#ef4444' },
  erfolg:  { icon: '✅',  label: 'ERFOLG',      farbe: '#22c55e' },
};

function themaAnwenden(state) {
  const themaId = (state && state.thema) || 'starwars';
  const thema = THEMEN[themaId] || THEMEN.starwars;
  Object.entries(thema.vars).forEach(([prop, val]) => {
    document.documentElement.style.setProperty(prop, val);
  });
}
