import { useState, useEffect, useMemo } from 'react'
import { Button } from './components/ui/button.jsx'
import { Card, CardContent, CardHeader, CardTitle } from './components/ui/card.jsx'
import { Badge } from './components/ui/badge.jsx'
import { Settings as SettingsIcon, History as HistoryIcon, CheckCircle, Undo2, Trash2, Edit3, Save, X, Upload, Download, AlertTriangle, Eye } from 'lucide-react'
import './App.css'

// === Schema & Keys ===
const SCHEMA_VERSION = 3; // Atualizado para nova versão
const LS_KEYS = {
  history: 'insulin-history',
  prefs: 'insulin-prefs',
  schema: 'insulin-schema-version',
  pinSession: 'insulin-pin-session',
};

// === Mapeamento expandido de pontos (28 pontos em 4 regiões) ===
const injectionPoints = {
  abdomen: {
    name: 'Abdômen',
    region: 'abdomen',
    view: 'front',
    absorptionSpeed: 'rápida',
    points: [
      // Quadrante superior direito
      { id: 'abd_sd1', name: 'Superior Direito 1', side: 'right', position: { x: 40, y: 38 } },
      { id: 'abd_sd2', name: 'Superior Direito 2', side: 'right', position: { x: 42, y: 44 } },
      { id: 'abd_sd3', name: 'Superior Direito 3', side: 'right', position: { x: 40, y: 50 } },
      // Quadrante superior esquerdo
      { id: 'abd_se1', name: 'Superior Esquerdo 1', side: 'left', position: { x: 60, y: 38 } },
      { id: 'abd_se2', name: 'Superior Esquerdo 2', side: 'left', position: { x: 58, y: 44 } },
      { id: 'abd_se3', name: 'Superior Esquerdo 3', side: 'left', position: { x: 60, y: 50 } },
      // Quadrante inferior direito
      { id: 'abd_id1', name: 'Inferior Direito 1', side: 'right', position: { x: 40, y: 60 } },
      { id: 'abd_id2', name: 'Inferior Direito 2', side: 'right', position: { x: 42, y: 64 } },
      { id: 'abd_id3', name: 'Inferior Direito 3', side: 'right', position: { x: 40, y: 68 } },
      // Quadrante inferior esquerdo
      { id: 'abd_ie1', name: 'Inferior Esquerdo 1', side: 'left', position: { x: 60, y: 60 } },
      { id: 'abd_ie2', name: 'Inferior Esquerdo 2', side: 'left', position: { x: 58, y: 64 } },
      { id: 'abd_ie3', name: 'Inferior Esquerdo 3', side: 'left', position: { x: 60, y: 68 } },
    ],
  },
  thigh: {
    name: 'Coxa',
    region: 'thigh',
    view: 'front',
    absorptionSpeed: 'média',
    points: [
      { id: 'th_rd1', name: 'Direito Anterior 1', side: 'right', position: { x: 42, y: 85 } },
      { id: 'th_rd2', name: 'Direito Anterior 2', side: 'right', position: { x: 42, y: 95 } },
      { id: 'th_rd3', name: 'Direito Anterior 3', side: 'right', position: { x: 42, y: 105 } },
      { id: 'th_rdl', name: 'Direito Lateral', side: 'right', position: { x: 39, y: 95 } },
      { id: 'th_le1', name: 'Esquerdo Anterior 1', side: 'left', position: { x: 58, y: 85 } },
      { id: 'th_le2', name: 'Esquerdo Anterior 2', side: 'left', position: { x: 58, y: 95 } },
      { id: 'th_le3', name: 'Esquerdo Anterior 3', side: 'left', position: { x: 58, y: 105 } },
      { id: 'th_lel', name: 'Esquerdo Lateral', side: 'left', position: { x: 61, y: 95 } },
    ],
  },
  arm: {
    name: 'Braço',
    region: 'arm',
    view: 'back',
    absorptionSpeed: 'média-rápida',
    points: [
      { id: 'arm_rd1', name: 'Direito Superior', side: 'right', position: { x: 29, y: 35 } },
      { id: 'arm_rd2', name: 'Direito Médio', side: 'right', position: { x: 29, y: 42 } },
      { id: 'arm_le1', name: 'Esquerdo Superior', side: 'left', position: { x: 71, y: 35 } },
      { id: 'arm_le2', name: 'Esquerdo Médio', side: 'left', position: { x: 71, y: 42 } },
    ],
  },
  buttock: {
    name: 'Glúteo',
    region: 'buttock',
    view: 'back',
    absorptionSpeed: 'lenta',
    points: [
      { id: 'but_rd1', name: 'Direito Superior', side: 'right', position: { x: 43, y: 68 } },
      { id: 'but_rd2', name: 'Direito Inferior', side: 'right', position: { x: 43, y: 74 } },
      { id: 'but_le1', name: 'Esquerdo Superior', side: 'left', position: { x: 57, y: 68 } },
      { id: 'but_le2', name: 'Esquerdo Inferior', side: 'left', position: { x: 57, y: 74 } },
    ],
  },
};

// === Defaults / Prefs ===
const defaultPrefs = {
  cooldownDays: 7,
  alternateSide: true,
  alternateRegion: true,
  dailySlots: 2,
  enabledRegions: { abdomen: true, thigh: true, arm: true, buttock: true },
  language: 'pt',
  pinEnabled: false,
  pinCode: '',
  minDistance: 3, // Nova preferência: distância mínima entre pontos
  showZones: true, // Nova preferência: mostrar zonas de segurança
};

// === Utils ===
const dayMs = 24*60*60*1000;

function loadJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
  catch { return fallback; }
}
function saveJSON(key, value) { localStorage.setItem(key, JSON.stringify(value)); }

function migrateIfNeeded() {
  const current = Number(localStorage.getItem(LS_KEYS.schema) || 1);
  if (current < SCHEMA_VERSION) localStorage.setItem(LS_KEYS.schema, String(SCHEMA_VERSION));
}
function dist(p1, p2) { const dx = p1.x - p2.x; const dy = p1.y - p2.y; return Math.sqrt(dx*dx + dy*dy); }

const pointById = (() => {
  const map = new Map();
  Object.values(injectionPoints).forEach(area => {
    area.points.forEach(pt => map.set(pt.id, { ...pt, region: area.region, areaName: area.name, view: area.view }));
  });
  return map;
})();

function getPointStatus(pointId, history, prefs) {
  const cdMs = (prefs?.cooldownDays ?? defaultPrefs.cooldownDays) * dayMs;
  const entries = history.filter(h => h.pointId === pointId).sort((a,b)=>b.ts-a.ts);
  if (entries.length === 0) return 'available';
  const last = entries[0];
  const elapsed = Date.now() - last.ts;
  if (elapsed >= cdMs) return 'available';
  return 'recent';
}

function suggestNextPoint(history, prefs) {
  const enabledRegions = prefs.enabledRegions || defaultPrefs.enabledRegions;
  const minDistance = prefs.minDistance || 3;
  const usablePoints = Object.values(injectionPoints)
    .filter(a => enabledRegions[a.region])
    .flatMap(a => a.points);
  if (usablePoints.length === 0) return null;
  const last = history[0] ? pointById.get(history[0].pointId) : null;

  const candidates = usablePoints
    .map(pt => ({ pt, status: getPointStatus(pt.id, history, prefs) }))
    .filter(x => x.status === 'available');

  const pool = (candidates.length > 0 ? candidates : usablePoints.map(pt => ({ pt, status: 'recent' })));

  const scores = pool.map(({ pt, status }) => {
    let score = 0;
    if (status === 'available') score += 100;
    if (prefs.alternateSide && last) score += (pt.side !== last.side ? 30 : -15);
    if (prefs.alternateRegion && last) score += (pt.region !== last.region ? 25 : -10);
    if (last) { 
      const d = dist(pt.position, last.position); 
      score += Math.min(30, d * 3);
      if (d < minDistance) score -= 50; // Penalizar pontos muito próximos
    }
    const lookback = Date.now() - 30*dayMs;
    const count30 = history.filter(h => h.ts >= lookback && h.pointId === pt.id).length;
    score += (10 - Math.min(10, count30*2));
    
    // Bonus por alternar vista
    if (last && pointById.get(pt.id).view !== last.view) score += 15;
    
    return { pt, score };
  });

  scores.sort((a,b)=>b.score - a.score);
  return scores[0]?.pt ?? null;
}

function fmtDate(ts, locale='pt-BR') {
  try {
    return new Date(ts).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' });
  } catch {
    return new Date(ts).toISOString();
  }
}

// === Silhueta Realista e Anatômica ===
const ImprovedSilhouette = ({ view, showZones }) => {
  return (
    <>
      {/* Definições de gradientes e filtros */}
      <defs>
        <linearGradient id="skinTone" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#ffd7b5" />
          <stop offset="55%" stopColor="#f4b78f" />
          <stop offset="100%" stopColor="#e2a27b" />
        </linearGradient>
        <linearGradient id="bodyFill" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fdf1e7" />
          <stop offset="60%" stopColor="#f2cdb2" />
          <stop offset="100%" stopColor="#e3b093" />
        </linearGradient>
        <linearGradient id="bodyHighlight" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fff5ec" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#f4d1bb" stopOpacity="0.2" />
        </linearGradient>
        <filter id="dropShadow">
          <feGaussianBlur in="SourceAlpha" stdDeviation="0.5" />
          <feOffset dx="0.3" dy="0.3" result="offsetblur" />
          <feComponentTransfer>
            <feFuncA type="linear" slope="0.3" />
          </feComponentTransfer>
          <feMerge>
            <feMergeNode />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {view === 'front' ? (
        // VISTA FRONTAL
        <g filter="url(#dropShadow)">
          {/* Cabeça */}
          <ellipse cx="50" cy="10" rx="5.8" ry="7.4" stroke="#2c3e50" strokeWidth="0.5" fill="url(#skinTone)" />
          
          {/* Pescoço */}
          <path d="M 46.5 16 L 46 21 L 54 21 L 53.5 16" stroke="#2c3e50" strokeWidth="0.5" fill="url(#skinTone)" />

          {/* Tronco esquerdo */}
          <path d="
            M 50 20
            L 40 22 Q 34 24 32 28
            L 30 38 Q 29 45 30 52
            L 32 64 Q 33 70 35 76
            Q 36 80 38 82
            L 42 82
            L 42 70 L 42 58 L 42 46 L 43 34
            L 50 20
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#bodyFill)" />
          
          {/* Tronco direito */}
          <path d="
            M 50 20
            L 60 22 Q 66 24 68 28
            L 70 38 Q 71 45 70 52
            L 68 64 Q 67 70 65 76
            Q 64 80 62 82
            L 58 82
            L 58 70 L 58 58 L 58 46 L 57 34
            L 50 20
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#bodyFill)" />

          {/* Braço esquerdo */}
          <path d="
            M 32 28
            L 27 32 Q 24 36 23 42
            L 23 50 Q 23 56 25 60
            L 28 60
            L 30 54 Q 31 49 31 43
            L 31 36 Q 31 31 32 28
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#skinTone)" />

          {/* Braço direito */}
          <path d="
            M 68 28
            L 73 32 Q 76 36 77 42
            L 77 50 Q 77 56 75 60
            L 72 60
            L 70 54 Q 69 49 69 43
            L 69 36 Q 69 31 68 28
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#skinTone)" />

          {/* Perna esquerda */}
          <path d="
            M 42 82
            L 41 90 Q 40 98 40 108
            L 40 120 Q 40 128 41 134
            Q 42 138 44 140
            L 46 140
            L 46 130 L 46 118 L 46 104 L 46 92
            Q 46 86 46 82
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#bodyFill)" />

          {/* Perna direita */}
          <path d="
            M 58 82
            L 59 90 Q 60 98 60 108
            L 60 120 Q 60 128 59 134
            Q 58 138 56 140
            L 54 140
            L 54 130 L 54 118 L 54 104 L 54 92
            Q 54 86 54 82
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#bodyFill)" />
          
          <path d="
            M 50 22
            L 46 34 Q 45 40 46 52
            L 47 70 Q 48 78 50 82
            Q 52 78 53 70
            L 54 52 Q 55 40 54 34
            L 50 22
            Z
          " fill="url(#bodyHighlight)" opacity="0.45" />

          {/* Referências anatômicas */}
          <g opacity="0.5">
            {/* Umbigo */}
            <circle cx="50" cy="55" r="1.5" fill="#8b7355" opacity="0.4" />
            
            {/* Linha de cintura */}
            <line x1="37" y1="65" x2="63" y2="65" stroke="#adb5bd" strokeWidth="0.3" strokeDasharray="1,1" opacity="0.3" />
          </g>

          {/* Zonas de segurança */}
          {showZones && (
            <g opacity="0.25">
              <ellipse cx="42" cy="42" rx="6" ry="8" fill="#d4edda" />
              <ellipse cx="58" cy="42" rx="6" ry="8" fill="#d4edda" />
              <ellipse cx="42" cy="62" rx="5" ry="6" fill="#d4edda" />
              <ellipse cx="58" cy="62" rx="5" ry="6" fill="#d4edda" />
              <circle cx="50" cy="55" r="4" fill="#f8d7da" />
              <ellipse cx="42" cy="95" rx="4" ry="15" fill="#d4edda" />
              <ellipse cx="58" cy="95" rx="4" ry="15" fill="#d4edda" />
              <ellipse cx="29" cy="38" rx="3" ry="8" fill="#d4edda" />
              <ellipse cx="71" cy="38" rx="3" ry="8" fill="#d4edda" />
            </g>
          )}
        </g>
      ) : (
        // VISTA POSTERIOR
        <g filter="url(#dropShadow)">
          {/* Cabeça posterior */}
          <ellipse cx="50" cy="10" rx="5.8" ry="7.4" stroke="#2c3e50" strokeWidth="0.5" fill="url(#skinTone)" />
          
          {/* Pescoço */}
          <path d="M 46.5 16 L 46 21 L 54 21 L 53.5 16" stroke="#2c3e50" strokeWidth="0.5" fill="url(#skinTone)" />

          {/* Costas esquerda */}
          <path d="
            M 50 20
            L 40 22 Q 34 24 32 28
            L 30 38 Q 29 45 30 52
            L 32 64 Q 33 70 35 76
            Q 36 80 38 82
            L 42 82
            L 42 70 L 42 58 L 42 46 L 43 34
            L 50 20
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#bodyFill)" />
          
          {/* Costas direita */}
          <path d="
            M 50 20
            L 60 22 Q 66 24 68 28
            L 70 38 Q 71 45 70 52
            L 68 64 Q 67 70 65 76
            Q 64 80 62 82
            L 58 82
            L 58 70 L 58 58 L 58 46 L 57 34
            L 50 20
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#bodyFill)" />

          {/* Braço esquerdo posterior */}
          <path d="
            M 32 28
            L 27 32 Q 24 36 23 42
            L 23 50 Q 23 56 25 60
            L 28 60
            L 30 54 Q 31 49 31 43
            L 31 36 Q 31 31 32 28
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#skinTone)" />

          {/* Braço direito posterior */}
          <path d="
            M 68 28
            L 73 32 Q 76 36 77 42
            L 77 50 Q 77 56 75 60
            L 72 60
            L 70 54 Q 69 49 69 43
            L 69 36 Q 69 31 68 28
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#skinTone)" />

          {/* Glúteos */}
          <ellipse cx="43" cy="72" rx="6.5" ry="7.5" stroke="#2c3e50" strokeWidth="0.4" fill="url(#bodyFill)" opacity="0.9" />
          <ellipse cx="57" cy="72" rx="6.5" ry="7.5" stroke="#2c3e50" strokeWidth="0.4" fill="url(#bodyFill)" opacity="0.9" />

          {/* Perna esquerda posterior */}
          <path d="
            M 42 82
            L 41 90 Q 40 98 40 108
            L 40 120 Q 40 128 41 134
            Q 42 138 44 140
            L 46 140
            L 46 130 L 46 118 L 46 104 L 46 92
            Q 46 86 46 82
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#bodyFill)" />

          {/* Perna direita posterior */}
          <path d="
            M 58 82
            L 59 90 Q 60 98 60 108
            L 60 120 Q 60 128 59 134
            Q 58 138 56 140
            L 54 140
            L 54 130 L 54 118 L 54 104 L 54 92
            Q 54 86 54 82
            Z
          " stroke="#2c3e50" strokeWidth="0.5" fill="url(#bodyFill)" />
          
          <path d="
            M 50 22
            L 46 34 Q 45 40 46 52
            L 47 70 Q 48 78 50 82
            Q 52 78 53 70
            L 54 52 Q 55 40 54 34
            L 50 22
            Z
          " fill="url(#bodyHighlight)" opacity="0.35" />

          {/* Referências anatômicas posteriores */}
          <g opacity="0.4">
            {/* Linha da coluna */}
            <line x1="50" y1="20" x2="50" y2="75" stroke="#adb5bd" strokeWidth="0.3" strokeDasharray="1,1" />
            
            {/* Omoplatas */}
            <ellipse cx="43" cy="30" rx="3" ry="4" fill="none" stroke="#adb5bd" strokeWidth="0.3" />
            <ellipse cx="57" cy="30" rx="3" ry="4" fill="none" stroke="#adb5bd" strokeWidth="0.3" />
          </g>

          {/* Zonas de segurança posteriores */}
          {showZones && (
            <g opacity="0.25">
              <ellipse cx="29" cy="38" rx="3" ry="8" fill="#d4edda" />
              <ellipse cx="71" cy="38" rx="3" ry="8" fill="#d4edda" />
              <ellipse cx="43" cy="72" rx="5" ry="6" fill="#d4edda" />
              <ellipse cx="57" cy="72" rx="5" ry="6" fill="#d4edda" />
              <rect x="48" y="65" width="4" height="15" fill="#f8d7da" />
            </g>
          )}
        </g>
      )}
    </>
  );
};

export default function App() {
  useEffect(() => {
    if (!localStorage.getItem(LS_KEYS.schema)) localStorage.setItem(LS_KEYS.schema, String(SCHEMA_VERSION));
    migrateIfNeeded();
  }, []);

  const [prefs, setPrefs] = useState(() => ({
    ...defaultPrefs,
    ...loadJSON(LS_KEYS.prefs, {}),
  }));
  useEffect(() => saveJSON(LS_KEYS.prefs, prefs), [prefs]);

  const [history, setHistory] = useState(() => {
    const raw = loadJSON(LS_KEYS.history, []);
    return Array.isArray(raw)
      ? raw.map(x => ({ ...x, ts: typeof x.ts === 'number' ? x.ts : Date.parse(x.ts) || Date.now() }))
      : [];
  });
  useEffect(() => saveJSON(LS_KEYS.history, history), [history]);

  const [view, setView] = useState('main');
  const [bodyView, setBodyView] = useState('front'); // Nova state para vista do corpo
  const [manualSelection, setManualSelection] = useState(null);
  const [lastAction, setLastAction] = useState(null);
  const [editId, setEditId] = useState(null);
  const [editNote, setEditNote] = useState('');

  const suggestedPoint = useMemo(() => {
    if (manualSelection) return manualSelection;
    return suggestNextPoint(history, prefs);
  }, [history, prefs, manualSelection]);

  // Identificar pontos com uso excessivo
  const overusedPoints = useMemo(() => {
    const thirtyDaysAgo = Date.now() - 30 * dayMs;
    const recentHistory = history.filter(h => h.ts >= thirtyDaysAgo);
    const usageCount = {};
    recentHistory.forEach(entry => {
      usageCount[entry.pointId] = (usageCount[entry.pointId] || 0) + 1;
    });
    const overused = [];
    Object.entries(usageCount).forEach(([pointId, count]) => {
      if (count >= 5) {
        overused.push({ pointId, count });
      }
    });
    return overused;
  }, [history]);

  function recordInjection(point) {
    if (!point) return;
    const entry = {
      id: `h_${Date.now()}`,
      pointId: point.id,
      region: point.region,
      side: point.side,
      ts: Date.now(),
      note: '',
    };
    const newHistory = [entry, ...history];
    setHistory(newHistory);
    setLastAction({ type: 'add', entry });
    setManualSelection(null);
  }

  function undoLast() {
    if (!lastAction || lastAction.type !== 'add') return;
    const id = lastAction.entry.id;
    const newHistory = history.filter(h => h.id !== id);
    setHistory(newHistory);
    setLastAction(null);
  }

  function deleteEntry(id) { setHistory(history.filter(h => h.id !== id)); }
  function updateEntry(id, patch) { setHistory(history.map(h => h.id === id ? { ...h, ...patch } : h)); }

  function exportHistory() {
    const blob = new Blob([JSON.stringify(history, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `insulin-history-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importHistoryFromFile(file) {
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = JSON.parse(e.target.result);
        if (Array.isArray(data)) {
          const norm = data.map(x => ({
            id: x.id || `h_${Math.random().toString(36).slice(2)}`,
            pointId: x.pointId,
            region: x.region || (pointById.get(x.pointId)?.region ?? 'unknown'),
            side: x.side || (pointById.get(x.pointId)?.side ?? 'na'),
            ts: typeof x.ts === 'number' ? x.ts : Date.parse(x.ts) || Date.now(),
            note: x.note || '',
          }));
          setHistory(norm.sort((a,b)=>b.ts-a.ts));
        }
      } catch {
        alert('Arquivo inválido.');
      }
    };
    reader.readAsText(file);
  }

  const metrics = useMemo(() => {
    const nowTs = Date.now();
    const mk = (days) => {
      const cutoff = nowTs - days*dayMs;
      const slice = history.filter(h => h.ts >= cutoff);
      const byRegion = {};
      const bySide = { left: 0, right: 0 };
      slice.forEach(h => {
        byRegion[h.region] = (byRegion[h.region]||0)+1;
        bySide[h.side] = (bySide[h.side]||0)+1;
      });
      return { total: slice.length, byRegion, bySide };
    };
    return { d7: mk(7), d30: mk(30) };
  }, [history]);

  function getStatusColor(status) {
    if (status === 'available') return 'fill-green-500/70';
    if (status === 'recent') return 'fill-yellow-400/80';
    return 'fill-red-500/70';
  }

  function getRegionColor(region, status) {
    if (status === 'blocked' || status === 'recent') return getStatusColor(status);
    // Cores por região quando disponível
    const colors = {
      abdomen: 'fill-emerald-500/70',
      thigh: 'fill-blue-500/70',
      arm: 'fill-orange-500/70',
      buttock: 'fill-purple-500/70',
    };
    return colors[region] || 'fill-green-500/70';
  }
  
  function onCircleClick(pt) { setManualSelection(prev => prev?.id === pt.id ? null : pt); }

  // Filtrar pontos pela vista atual
  const visiblePoints = useMemo(() => {
    return Object.values(injectionPoints)
      .filter(a => prefs.enabledRegions[a.region] && a.view === bodyView)
      .flatMap(a => a.points);
  }, [prefs.enabledRegions, bodyView]);

  return (
    <div className="container mx-auto max-w-4xl p-4 space-y-4">
      {view === 'main' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">InsulinRotate Pro</h1>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setView('history')}>
                <HistoryIcon className="w-4 h-4 mr-2" /> Histórico
              </Button>
              <Button variant="outline" onClick={() => setView('settings')}>
                <SettingsIcon className="w-4 h-4 mr-2" /> Configurações
              </Button>
            </div>
          </div>

          {/* Alerta de pontos com uso excessivo */}
          {overusedPoints.length > 0 && (
            <Card className="border-yellow-400 bg-yellow-50">
              <CardContent className="pt-4">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-yellow-600 mt-0.5" />
                  <div>
                    <p className="font-semibold text-yellow-900">Atenção: Risco de Lipodistrofia</p>
                    <p className="text-sm text-yellow-800 mt-1">
                      {overusedPoints.length} ponto(s) foram usados mais de 5 vezes nos últimos 30 dias. 
                      Considere evitar essas áreas temporariamente.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Próximo ponto sugerido</CardTitle>
            </CardHeader>
            <CardContent>
              {/* Controle de vista */}
              <div className="flex gap-2 justify-center mb-4">
                <Button
                  variant={bodyView === 'front' ? 'default' : 'outline'}
                  onClick={() => setBodyView('front')}
                  size="sm"
                >
                  <Eye className="w-4 h-4 mr-2" /> Vista Frontal
                </Button>
                <Button
                  variant={bodyView === 'back' ? 'default' : 'outline'}
                  onClick={() => setBodyView('back')}
                  size="sm"
                >
                  <Eye className="w-4 h-4 mr-2" /> Vista Posterior
                </Button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="flex items-center justify-center">
                  <svg
                    viewBox="0 0 100 140"
                    className="w-full h-full"
                    style={{ maxWidth: '400px', margin: '0 auto' }}
                    role="img"
                    aria-label="Mapa do corpo para seleção de pontos de aplicação"
                    shapeRendering="geometricPrecision"
                  >
                    <ImprovedSilhouette view={bodyView} showZones={prefs.showZones} />
                    {visiblePoints.map(pt => {
                      const status = getPointStatus(pt.id, history, prefs);
                      const isSelected = (manualSelection?.id || suggestedPoint?.id) === pt.id;
                      const label = `${pointById.get(pt.id).areaName} - ${pt.name} - ${status}`;
                      return (
                        <circle
                          key={pt.id}
                          cx={pt.position.x}
                          cy={pt.position.y}
                          r={isSelected ? "2" : "1.5"}
                          className={`${getRegionColor(pointById.get(pt.id).region, status)} ${isSelected ? 'animate-pulse' : ''}`}
                          stroke={isSelected ? "#ffffff" : "#111827"}
                          strokeWidth={isSelected ? "0.8" : "0.4"}
                          vectorEffect="non-scaling-stroke"
                          role="button"
                          aria-label={label}
                          onClick={() => onCircleClick(pointById.get(pt.id))}
                        />
                      )
                    })}
                  </svg>
                </div>

                <div className="space-y-3">
                  {suggestedPoint ? (
                    <>
                      <div className="text-sm text-gray-600">
                        {manualSelection ? 'Ponto selecionado manualmente:' : 'Sugerido pelo algoritmo:'}
                      </div>
                      <div className="text-lg font-semibold">
                        {pointById.get(suggestedPoint.id).areaName} · {suggestedPoint.name} ({suggestedPoint.side === 'left' ? 'Esquerdo' : 'Direito'})
                      </div>
                      <div className="flex gap-2 flex-wrap">
                        <Badge variant="secondary">Vista: {pointById.get(suggestedPoint.id).view === 'front' ? 'Frontal' : 'Posterior'}</Badge>
                        <Badge variant="secondary">Alternância lado: {prefs.alternateSide ? 'On' : 'Off'}</Badge>
                        <Badge variant="secondary">Alternância região: {prefs.alternateRegion ? 'On' : 'Off'}</Badge>
                        <Badge variant="secondary">Cooldown: {prefs.cooldownDays}d</Badge>
                      </div>
                      <div className="flex gap-2 pt-2">
                        <Button onClick={() => recordInjection(suggestedPoint)}>
                          <CheckCircle className="w-4 h-4 mr-2" /> Confirmar aplicação
                        </Button>
                        {lastAction?.type === 'add' && (
                          <Button variant="outline" onClick={undoLast}>
                            <Undo2 className="w-4 h-4 mr-2" /> Desfazer
                          </Button>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="text-sm text-gray-500">Nenhum ponto disponível na vista atual. Tente alternar para vista {bodyView === 'front' ? 'posterior' : 'frontal'}.</div>
                  )}

                  <div className="pt-4">
                    <div className="text-sm font-medium mb-2">Legenda</div>
                    <div className="flex gap-3 text-sm items-center flex-wrap">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-3 h-3 rounded-full bg-green-500/70 inline-block border border-gray-800"></span> Disponível
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-3 h-3 rounded-full bg-yellow-400/80 inline-block border border-gray-800"></span> Recente
                      </span>
                    </div>
                    {prefs.showZones && (
                      <div className="mt-3 text-xs text-gray-600 space-y-1">
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 bg-green-200 border border-green-400"></div>
                          <span>Zona recomendada</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 bg-red-100 border border-red-400"></div>
                          <span>Zona a evitar</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Métricas rápidas</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <div className="bg-white/60 rounded-lg p-3">
                  <p className="text-xs text-gray-600">Total (7d)</p>
                  <p className="text-lg font-bold">{metrics.d7.total}</p>
                </div>
                <div className="bg-white/60 rounded-lg p-3">
                  <p className="text-xs text-gray-600">Total (30d)</p>
                  <p className="text-lg font-bold">{metrics.d30.total}</p>
                </div>
                {Object.entries(injectionPoints).map(([key, area]) => (
                  <div key={key} className="bg-white/60 rounded-lg p-3">
                    <p className="text-xs text-gray-600">{area.name} (30d)</p>
                    <p className="text-lg font-bold">{metrics.d30.byRegion[area.region] || 0}</p>
                  </div>
                ))}
              </div>
              <p className="text-xs text-gray-500 mt-3">
                Este app não fornece aconselhamento médico. Ajuste preferências conforme orientação de seu profissional de saúde.
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {view === 'history' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Histórico</h2>
            <div className="flex gap-2">
              <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
                <Upload className="w-4 h-4" />
                <span className="hidden sm:inline">Importar</span>
                <input type="file" accept="application/json" className="hidden" onChange={e => e.target.files[0] && importHistoryFromFile(e.target.files[0])} />
              </label>
              <Button variant="outline" size="sm" onClick={exportHistory}>
                <Download className="w-4 h-4 mr-2" /> Exportar
              </Button>
              <Button variant="outline" size="sm" onClick={() => setView('main')}>Voltar</Button>
            </div>
          </div>
          <Card>
            <CardContent>
              {history.length === 0 ? (
                <div className="text-sm text-gray-500 py-4">Sem registros ainda.</div>
              ) : (
                <div className="space-y-2">
                  {history.map(h => {
                    const pt = pointById.get(h.pointId);
                    return (
                      <div key={h.id} className="flex items-start justify-between gap-3 border-b pb-2">
                        <div className="flex-1">
                          <div className="font-medium">{pt?.areaName} · {pt?.name} ({h.side === 'left' ? 'Esquerdo' : 'Direito'})</div>
                          <div className="text-xs text-gray-600">{fmtDate(h.ts, 'pt-BR')}</div>
                          {editId === h.id ? (
                            <textarea
                              className="mt-2 w-full border rounded p-2 text-sm"
                              value={editNote}
                              onChange={e=>setEditNote(e.target.value)}
                              placeholder="Observações"
                            />
                          ) : (
                            h.note ? <div className="text-sm mt-1 text-gray-700">{h.note}</div> : null
                          )}
                        </div>
                        <div className="flex gap-2">
                          {editId === h.id ? (
                            <>
                              <Button size="sm" onClick={() => { updateEntry(h.id, { note: editNote }); setEditId(null); }}>
                                <Save className="w-4 h-4" />
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => setEditId(null)}>
                                <X className="w-4 h-4" />
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button size="sm" variant="outline" onClick={() => { setEditId(h.id); setEditNote(h.note || ''); }}>
                                <Edit3 className="w-4 h-4" />
                              </Button>
                              <Button size="sm" variant="outline" onClick={() => deleteEntry(h.id)}>
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {view === 'settings' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Configurações</h2>
            <Button variant="outline" onClick={() => setView('main')}>Voltar</Button>
          </div>
          <Card>
            <CardHeader><CardTitle>Preferências</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Cooldown por ponto (dias)</label>
                  <input
                    type="number"
                    min="1"
                    max="30"
                    className="w-full border rounded px-3 py-2"
                    value={prefs.cooldownDays}
                    onChange={e => setPrefs({ ...prefs, cooldownDays: Math.max(1, Number(e.target.value||1)) })}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium mb-1">Distância mínima entre pontos</label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    className="w-full border rounded px-3 py-2"
                    value={prefs.minDistance}
                    onChange={e => setPrefs({ ...prefs, minDistance: Math.max(1, Number(e.target.value||3)) })}
                  />
                  <p className="text-xs text-gray-500 mt-1">Unidades SVG (recomendado: 3)</p>
                </div>
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={prefs.alternateSide} onChange={e => setPrefs({ ...prefs, alternateSide: e.target.checked })} />
                  <span className="text-sm">Alternar lado automaticamente</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={prefs.alternateRegion} onChange={e => setPrefs({ ...prefs, alternateRegion: e.target.checked })} />
                  <span className="text-sm">Alternar região automaticamente</span>
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={prefs.showZones} onChange={e => setPrefs({ ...prefs, showZones: e.target.checked })} />
                  <span className="text-sm">Mostrar zonas de segurança</span>
                </label>
              </div>

              <div className="mt-4">
                <div className="text-sm font-medium mb-2">Regiões ativas</div>
                <div className="grid grid-cols-2 gap-2">
                  {Object.values(injectionPoints).map(area => (
                    <label key={area.region} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={prefs.enabledRegions[area.region]}
                        onChange={e => setPrefs({ ...prefs, enabledRegions: { ...prefs.enabledRegions, [area.region]: e.target.checked } })}
                      />
                      <span className="text-sm">{area.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
