const mk = (value, group) => ({ id: "d" + String(value).replace(".", "_"), value, cents: Math.round(value * 100), group });
export const DENOMS = [1000, 500, 200, 100, 50, 20].map(v => mk(v, "bills")).concat([10, 5, 1, 0.25].map(v => mk(v, "coins")));

const DRAFT = "mbc-counter-draft-v1", HIST = "mbc-counter-history-v1";
const money = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : 0; };

export function emptyState() {
  const counts = {}; DENOMS.forEach(d => counts[d.id] = 0);
  return { counts, emoney: 0, expense: 0, note: "", updatedAt: 0 };
}
export function normalize(raw) {
  const s = emptyState();
  if (!raw || typeof raw !== "object") return s;
  DENOMS.forEach(d => { const n = Math.floor(Number(raw.counts && raw.counts[d.id])); s.counts[d.id] = n > 0 ? Math.min(n, 999999) : 0; });
  s.emoney = money(raw.emoney); s.expense = money(raw.expense);
  s.note = typeof raw.note === "string" ? raw.note.slice(0, 80) : "";
  s.updatedAt = Number(raw.updatedAt) || 0;
  return s;
}
export function totals(s) {
  let cash = 0; DENOMS.forEach(d => cash += s.counts[d.id] * d.cents);
  const emoney = Math.round(s.emoney * 100), expense = Math.round(s.expense * 100);
  return { cash, emoney, expense, net: cash + emoney - expense };
}
export function peso(cents) {
  const v = Math.abs(cents) / 100;
  return (cents < 0 ? "-" : "") + "₱" + v.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
export function isBlank(s) { return totals(s).cash === 0 && !s.emoney && !s.expense; }

const read = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? fb : v; } catch { return fb; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
export const loadDraft = () => normalize(read(DRAFT, null));
export const saveDraft = s => write(DRAFT, s);
export const loadHistory = () => read(HIST, []).filter(e => e && e.id);
export const saveHistory = h => write(HIST, h);
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(16).slice(2));
