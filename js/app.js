import { DENOMS, emptyState, normalize, totals, peso, isBlank, loadDraft, saveDraft, loadHistory, saveHistory, newId } from "./store.js";

const $ = s => document.querySelector(s);
const esc = t => String(t).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
let state = loadDraft(), localHist = loadHistory(), cloudHist = [], user = null, cloud = null, unsubs = [], timer, uploaded = false;

function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2600);
}

// Build the denomination rows
for (const d of DENOMS) {
  const row = document.createElement("div");
  row.className = "row " + (d.group === "coins" ? "coin" : "bill");
  row.innerHTML = `<span class="tag">${d.value}</span>
    <div class="step"><button type="button" class="ghost" data-step="-1" data-id="${d.id}" aria-label="Minus one ${d.value}">-</button>
    <input inputmode="numeric" autocomplete="off" data-q="${d.id}" aria-label="Number of ${d.value}" value="0">
    <button type="button" class="ghost" data-step="1" data-id="${d.id}" aria-label="Plus one ${d.value}">+</button></div>
    <span class="amt zero" data-a="${d.id}">₱0.00</span>`;
  $(d.group === "coins" ? "#coins" : "#bills").appendChild(row);
}

function paintTotals() {
  const t = totals(state);
  DENOMS.forEach(d => {
    const el = document.querySelector(`[data-a="${d.id}"]`), c = state.counts[d.id] * d.cents;
    el.textContent = peso(c); el.classList.toggle("zero", c === 0);
  });
  $("#tCash").textContent = peso(t.cash); $("#tEm").textContent = peso(t.emoney);
  $("#tEx").textContent = t.expense ? "-" + peso(t.expense) : peso(0);
  $("#tNet").textContent = $("#barNet").textContent = peso(t.net);
}
function paintInputs() {
  DENOMS.forEach(d => document.querySelector(`[data-q="${d.id}"]`).value = state.counts[d.id]);
  $("#emoney").value = state.emoney || ""; $("#expense").value = state.expense || ""; $("#note").value = state.note;
  paintTotals();
}
function change(fn) {
  fn(state); state.updatedAt = Date.now(); saveDraft(state); paintTotals();
  if (user && cloud) { clearTimeout(timer); timer = setTimeout(() => cloud.saveDraft(user.uid, state).catch(() => {}), 600); }
}
const qty = v => Math.min(999999, Math.max(0, parseInt(String(v).replace(/\D/g, ""), 10) || 0));
const amount = v => Math.max(0, Math.round((parseFloat(String(v).replace(/,/g, "")) || 0) * 100) / 100);

document.addEventListener("focusin", e => { if (e.target.matches("[data-q],#emoney,#expense")) e.target.select(); });
document.addEventListener("input", e => {
  const el = e.target;
  if (el.dataset.q) change(s => s.counts[el.dataset.q] = qty(el.value));
  else if (el.id === "emoney") change(s => s.emoney = amount(el.value));
  else if (el.id === "expense") change(s => s.expense = amount(el.value));
  else if (el.id === "note") change(s => s.note = el.value.slice(0, 80));
});
document.addEventListener("focusout", e => { if (e.target.dataset && e.target.dataset.q) e.target.value = state.counts[e.target.dataset.q]; });
document.addEventListener("click", e => {
  const b = e.target.closest("[data-step]"); if (!b) return;
  const id = b.dataset.id; change(s => s.counts[id] = Math.max(0, s.counts[id] + Number(b.dataset.step)));
  document.querySelector(`[data-q="${id}"]`).value = state.counts[id];
});

// Save, clear, history
$("#clearBtn").onclick = () => {
  if (isBlank(state) || confirm("Clear the current count?")) { state = emptyState(); change(() => {}); paintInputs(); }
};
$("#saveBtn").onclick = () => {
  if (isBlank(state)) return toast("Nothing to save yet.");
  const entry = { id: newId(), savedAt: Date.now(), counts: { ...state.counts }, emoney: state.emoney, expense: state.expense, note: state.note };
  localHist = [entry, ...localHist]; saveHistory(localHist);
  if (user && cloud) cloud.saveEntry(user.uid, entry).catch(() => toast("Saved here. Cloud sync will retry when online."));
  paintHistory(); toast("Count saved.");
};
function paintHistory() {
  const list = user ? cloudHist : localHist, ul = $("#history");
  if (!list.length) { ul.innerHTML = '<li class="empty">No saved counts yet. Count your cash and tap Save count.</li>'; return; }
  ul.innerHTML = list.map(e => {
    const s = normalize(e), t = totals(s);
    return `<li><div class="h-top"><span>${esc(new Date(e.savedAt).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" }))}${s.note ? " - " + esc(s.note) : ""}</span><b>${peso(t.net)}</b></div>
    <div class="h-sub">Cash ${peso(t.cash)}, E-money ${peso(t.emoney)}, Expenses ${peso(t.expense)}</div>
    <div class="h-btns"><button class="ghost small" data-load="${esc(e.id)}" type="button">Load</button><button class="ghost small danger" data-del="${esc(e.id)}" type="button">Delete</button></div></li>`;
  }).join("");
}
$("#history").addEventListener("click", e => {
  const ld = e.target.dataset.load, dl = e.target.dataset.del;
  const list = user ? cloudHist : localHist;
  if (ld) {
    const f = list.find(x => x.id === ld); if (!f) return;
    if (!isBlank(state) && !confirm("Replace the current count with this one?")) return;
    state = normalize(f); change(() => {}); paintInputs(); window.scrollTo({ top: 0, behavior: "smooth" });
  } else if (dl) {
    if (!confirm("Delete this saved count?")) return;
    localHist = localHist.filter(x => x.id !== dl); saveHistory(localHist);
    if (user && cloud) { cloud.deleteEntry(user.uid, dl).catch(() => {}); cloudHist = cloudHist.filter(x => x.id !== dl); }
    paintHistory();
  }
});

// Optional Google sync. The app works without it.
const setSync = (msg) => $("#sync").textContent = msg;
function stopWatching() { unsubs.forEach(u => u()); unsubs = []; uploaded = false; cloudHist = []; }
function startSync(u) {
  user = u; $("#authBtn").textContent = "Sign out";
  setSync("Syncing with Google as " + (u.email || u.displayName || "your account") + ".");
  unsubs.push(cloud.watchDraft(u.uid, ({ exists, data, pending }) => {
    if (pending) return;
    if (exists && normalize(data).updatedAt > state.updatedAt) { state = normalize(data); saveDraft(state); paintInputs(); }
    else if (!exists || normalize(data).updatedAt < state.updatedAt) cloud.saveDraft(u.uid, state).catch(() => {});
  }));
  unsubs.push(cloud.watchHistory(u.uid, ({ entries, fromCache }) => {
    cloudHist = entries;
    if (!uploaded && !fromCache) {
      uploaded = true;
      const have = new Set(entries.map(x => x.id));
      localHist.filter(x => !have.has(x.id)).forEach(x => cloud.saveEntry(u.uid, x).catch(() => {}));
    }
    paintHistory();
  }));
  paintHistory();
}
$("#authBtn").onclick = async () => {
  if (!cloud) return toast("Sync is still loading. Try again in a moment.");
  try {
    if (user) { await cloud.signOut(); } else { await cloud.signIn(); }
  } catch (e) {
    toast(e.code === "auth/unauthorized-domain" ? "Add this website to Authorized domains in Firebase Authentication." : "Sign in failed (" + (e.code || "unknown") + ").");
  }
};
import("./cloud.js").then(m => {
  cloud = m.cloud;
  cloud.onAuth(u => {
    stopWatching();
    if (u) startSync(u);
    else { user = null; $("#authBtn").textContent = "Sign in with Google"; setSync("Saved on this device. Sign in with Google to sync across devices."); paintHistory(); }
  });
}).catch(() => setSync("Saved on this device. Google sync could not load (check your internet)."));

paintInputs(); paintHistory();
