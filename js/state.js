// Estado compartilhado do app + persistência local
import { STORAGE_KEY, STORAGE_CICLO_KEY } from "./config.js";
import { roundCents, toCents, formatDateBR, dedupKey } from "./utils.js";
import { CATEGORY_CAPS, CATEGORY_COLORS } from "./config.js";

function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}

const savedEntries = readJSON(STORAGE_KEY, []);

export const state = {
  addedEntries: Array.isArray(savedEntries) ? savedEntries : [],
  remoteEntries: null,
  ciclo: readJSON(STORAGE_CICLO_KEY, null), // { atual, chave, proximo, fechaEm, pendente }
  recorrentes: [],
  guardado: [],
  historico: [],
  tab: "fatura",
  isSavingGuardado: false,
  guardadoMsg: "",
  selectedCategory: null,
  pendingRide: null,
  closeConfirm: false,
  isClosing: false,
  isListening: false,
  isSendingAI: false,
  isPulling: false,
  recognition: null,
  syncState: "syncing",
  lastSyncTime: "",
  feedbackText: 'Fale ou digite: "42,50 mercado", "estorno 15 mercado" ou "Uber 32"',
  feedbackTone: "muted"
};

let renderer = () => {};
export function setRenderer(fn) { renderer = fn; }
export function render() { renderer(); }

export function setFeedback(text, tone) {
  state.feedbackText = text;
  state.feedbackTone = tone;
}

export function saveLocal() { writeJSON(STORAGE_KEY, state.addedEntries); }
export function saveCiclo() { writeJSON(STORAGE_CICLO_KEY, state.ciclo); }

export function getAllEntries() {
  const remote = Array.isArray(state.remoteEntries) ? state.remoteEntries.slice().reverse() : [];
  const norm = it => Object.assign({}, it, { data: formatDateBR(it.data), valor: roundCents(it.valor) });
  const valid = it => it && toCents(it.valor) !== 0;

  // A planilha é a fonte da verdade: lançamentos idênticos dela (ex.: duas passagens de R$ 5,40 no mesmo dia) são todos reais.
  const remoteNorm = remote.filter(valid).map(norm);
  const remoteKeys = new Set(remoteNorm.map(dedupKey));
  const remoteIds = new Set(remoteNorm.map(it => String(it.id || "").trim()).filter(Boolean));

  // Só os lançamentos locais (ainda não sincronizados) são conferidos contra a planilha para evitar duplicar
  const local = state.addedEntries.filter(valid).map(norm).filter(it => {
    const id = String(it.id || "").trim();
    return !(id && remoteIds.has(id)) && !remoteKeys.has(dedupKey(it));
  });

  return local.concat(remoteNorm);
}

export function groupCategories(entries) {
  const map = {};
  for (const it of entries) {
    const cat = it.categoria || "Compras / Presentes";
    if (!map[cat]) {
      map[cat] = {
        name: cat,
        total: 0,
        count: 0,
        items: [],
        color: CATEGORY_COLORS[cat] || "#10b981",
        cap: CATEGORY_CAPS[cat] || 300
      };
    }
    map[cat].total = roundCents(map[cat].total + it.valor);
    map[cat].count += 1;
    map[cat].items.push(it);
  }
  return Object.values(map).sort((a, b) => b.total - a.total);
}
