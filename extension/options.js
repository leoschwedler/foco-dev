import {
  DAYS, QUICK_TIMERS, normalizeDomain, newSite, newAll, siteStatus, statusText, allStatus, allStatusText,
  withTimer, allWithTimer, validSchedule, SUGGESTIONS
} from "./lib.js";
import { pixValido, pixSvg, PIX_COPIA_E_COLA } from "./apoio.js";

const $ = (id) => document.getElementById(id);
const ALL = "*"; // o cartão "Todos os sites"
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Seg → Dom
const drafts = new Map(); // horário sendo montado em cada cartão (sobrevive a re-render)
let lastSignature = "";

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

async function getState() {
  const { sites = [], all = null } = await chrome.storage.local.get(["sites", "all"]);
  return { sites, all: all || newAll() };
}

// Aplica `fn` no site (ou em "Todos os sites", quando domain === ALL) e salva.
async function updateTarget(domain, fn) {
  const { sites, all } = await getState();
  if (domain === ALL) await chrome.storage.local.set({ all: fn(structuredClone(all)) });
  else await chrome.storage.local.set({ sites: sites.map((s) => (s.domain === domain ? fn(structuredClone(s)) : s)) });
}

async function isLocked(domain) {
  const { sites, all } = await getState();
  if (domain === ALL) return allStatus(all).blocked;
  const site = sites.find((s) => s.domain === domain);
  return !!site && siteStatus(site, all).blocked;
}

function draftFor(domain) {
  if (!drafts.has(domain)) {
    drafts.set(domain, domain === ALL
      ? { days: [1, 2, 3, 4, 5], start: "09:00", end: "18:00" }
      : { days: [1], start: "17:00", end: "21:00" });
  }
  return drafts.get(domain);
}

// ---------- Render ----------

function dayButtons(days, act, locked) {
  return WEEK.map(
    (d) =>
      `<button type="button" class="day ${days.includes(d) ? "on" : ""}" data-act="${act}" data-day="${d}"
        aria-pressed="${days.includes(d)}" ${locked ? "disabled" : ""}>${DAYS[d]}</button>`
  ).join("");
}

function ruleRow(rule, locked) {
  const dis = locked ? "disabled" : "";
  return `<li class="rule ${locked ? "locked" : ""}" data-id="${esc(rule.id)}">
    <div class="days">${dayButtons(rule.days, "rule-day", locked)}</div>
    <div class="times">
      <input type="time" value="${esc(rule.start)}" data-act="rule-start" aria-label="Início" ${dis}>
      <span>até</span>
      <input type="time" value="${esc(rule.end)}" data-act="rule-end" aria-label="Fim" ${dis}>
      <button type="button" class="btn small x" data-act="rule-del" aria-label="Remover horário" ${dis}>×</button>
    </div>
  </li>`;
}

function timerSection(title) {
  return `<section>
      <h3>${title}</h3>
      <div class="chips">
        ${QUICK_TIMERS.map((t) => `<button type="button" class="btn small" data-act="timer" data-min="${t.minutes}">${t.label}</button>`).join("")}
      </div>
      <div class="custom">
        <input type="number" min="1" max="10080" placeholder="minutos" data-field="custom" aria-label="Minutos personalizados">
        <button type="button" class="btn small" data-act="timer-custom">bloquear</button>
      </div>`;
}

function scheduleSection(title, rules, locked, domain) {
  const d = draftFor(domain);
  return `<section>
      <h3>${title}</h3>
      ${rules.length ? `<ul class="rules">${rules.map((r) => ruleRow(r, locked)).join("")}</ul>` : ""}
      <div class="composer">
        <span class="composer-label">novo horário</span>
        <div class="days">${dayButtons(d.days, "draft-day", false)}</div>
        <div class="times">
          <input type="time" value="${esc(d.start)}" data-act="draft-start" aria-label="Início do novo horário">
          <span>até</span>
          <input type="time" value="${esc(d.end)}" data-act="draft-end" aria-label="Fim do novo horário">
          <button type="button" class="btn small red" data-act="add-rule">adicionar</button>
        </div>
      </div>
      <p class="error hidden" data-error></p>
    </section>`;
}

function allCard(all, sitesCount, now) {
  const locked = allStatus(all, now).blocked;
  return `<article class="card all ${locked ? "blocked" : ""}" data-domain="${ALL}">
    <header class="card-head">
      <h2 class="display">Todos os sites</h2>
      <span class="pill ${locked ? "on" : ""}" data-status>${esc(allStatusText(all, now))}</span>
    </header>
    <p class="all-note">
      Vale para cada site da lista (${sitesCount}), inclusive os que você adicionar depois,
      e soma com a agenda de cada um. Desbloquear continua sendo site por site, pelo quiz.
    </p>
    <div class="all-grid">
      ${timerSection("Bloquear todos agora por")}</section>
      ${scheduleSection("Agenda de todos os sites", all.schedules || [], locked, ALL)}
    </div>
    ${locked ? '<p class="lock-note">bloqueio geral em andamento: os horários gerais atuais ficam travados</p>' : ""}
  </article>`;
}

function siteCard(site, all, now) {
  const st = siteStatus(site, all, now);
  const locked = st.blocked;
  return `<article class="card ${locked ? "blocked" : ""}" data-domain="${esc(site.domain)}">
    <header class="card-head">
      <h2 class="display">${esc(site.domain)}</h2>
      <span class="pill ${locked ? "on" : ""}" data-status>${esc(statusText(site, all, now))}</span>
    </header>
    ${timerSection("Bloquear agora por")}
      <label class="check">
        <input type="checkbox" data-act="always" ${site.always ? "checked" : ""} ${locked && site.always ? "disabled" : ""}>
        Bloquear sempre
      </label>
    </section>
    ${scheduleSection("Agenda deste site", site.schedules || [], locked, site.domain)}
    <footer>
      ${
        locked
          ? `<button type="button" class="btn yellow" data-act="unlock">desbloquear · quiz (50 seguidas)</button>
             <span class="lock-note">bloqueado agora: horários atuais travados</span>`
          : `<button type="button" class="btn small" data-act="remove">rm site</button>`
      }
    </footer>
  </article>`;
}

function signature(sites, all, now) {
  return `${allStatus(all, now).blocked}|` + sites.map((s) => `${s.domain}:${siteStatus(s, all, now).blocked}`).join("|");
}

async function render() {
  const { sites, all } = await getState();
  const now = Date.now();
  lastSignature = signature(sites, all, now);
  const empty = `<div class="empty">
      <p>~/bloqueios está vazio. Digite um site acima ou comece por:</p>
      <div class="chips center">${SUGGESTIONS.map((d) => `<button type="button" class="chip" data-suggest="${d}">+ ${d}</button>`).join("")}</div>
    </div>`;
  $("cards").innerHTML = allCard(all, sites.length, now) + (sites.length ? sites.map((s) => siteCard(s, all, now)).join("") : empty);
}

// A cada 15 s: atualiza os textos; se algo trocou de estado, redesenha tudo.
async function refresh() {
  const { sites, all } = await getState();
  const now = Date.now();
  if (signature(sites, all, now) !== lastSignature) return render();
  const pill = (d) => document.querySelector(`.card[data-domain="${CSS.escape(d)}"] [data-status]`);
  if (pill(ALL)) pill(ALL).textContent = allStatusText(all, now);
  for (const s of sites) if (pill(s.domain)) pill(s.domain).textContent = statusText(s, all, now);
}

function showError(cardEl, msg) {
  const el = cardEl.querySelector("[data-error]");
  el.textContent = msg;
  el.classList.remove("hidden");
}

async function addSite(domain) {
  const { sites } = await getState();
  if (!sites.some((s) => s.domain === domain)) await chrome.storage.local.set({ sites: [...sites, newSite(domain)] });
}

async function applyTimer(domain, minutes) {
  if (domain !== ALL) return updateTarget(domain, (s) => withTimer(s, minutes));
  const { sites, all } = await getState();
  // Timer geral novo vale para todos, inclusive os que tinham sido desbloqueados.
  await chrome.storage.local.set({ all: allWithTimer(all, minutes), sites: sites.map((s) => ({ ...s, snoozeUntil: null })) });
}

// ---------- Ações ----------

$("cards").addEventListener("click", async (e) => {
  const suggest = e.target.closest("button[data-suggest]");
  if (suggest) return addSite(suggest.dataset.suggest);

  const btn = e.target.closest("button[data-act]");
  if (!btn || btn.disabled) return;
  const cardEl = btn.closest(".card");
  const domain = cardEl.dataset.domain;
  const act = btn.dataset.act;

  if (act === "timer") {
    await applyTimer(domain, Number(btn.dataset.min));
  } else if (act === "timer-custom") {
    const min = Number(cardEl.querySelector('[data-field="custom"]').value);
    if (!Number.isFinite(min) || min < 1 || min > 10080) return showError(cardEl, "Use de 1 a 10080 minutos (7 dias).");
    await applyTimer(domain, Math.round(min));
  } else if (act === "draft-day") {
    const d = draftFor(domain);
    const day = Number(btn.dataset.day);
    d.days = d.days.includes(day) ? d.days.filter((x) => x !== day) : [...d.days, day];
    btn.classList.toggle("on", d.days.includes(day));
    btn.setAttribute("aria-pressed", d.days.includes(day));
  } else if (act === "add-rule") {
    // Adicionar horário pode sempre: é apertar o cerco.
    const d = draftFor(domain);
    const rule = { id: crypto.randomUUID(), days: [...d.days], start: d.start, end: d.end };
    if (!rule.days.length) return showError(cardEl, "Escolha pelo menos um dia.");
    if (!validSchedule(rule)) return showError(cardEl, "O início e o fim precisam ser horários diferentes.");
    await updateTarget(domain, (t) => ({ ...t, schedules: [...(t.schedules || []), rule] }));
  } else if (act === "rule-day") {
    if (await isLocked(domain)) return;
    const id = btn.closest(".rule").dataset.id;
    const day = Number(btn.dataset.day);
    await updateTarget(domain, (t) => ({
      ...t,
      schedules: t.schedules.map((r) => {
        if (r.id !== id) return r;
        const days = r.days.includes(day) ? r.days.filter((x) => x !== day) : [...r.days, day];
        return days.length ? { ...r, days } : r; // nunca fica sem dia
      })
    }));
  } else if (act === "rule-del") {
    if (await isLocked(domain)) return;
    const id = btn.closest(".rule").dataset.id;
    await updateTarget(domain, (t) => ({ ...t, schedules: t.schedules.filter((r) => r.id !== id) }));
  } else if (act === "remove") {
    if (await isLocked(domain)) return;
    const { sites } = await getState();
    await chrome.storage.local.set({ sites: sites.filter((s) => s.domain !== domain) });
  } else if (act === "unlock") {
    chrome.tabs.create({
      url: chrome.runtime.getURL(`blocked.html?site=${encodeURIComponent(domain)}&unlock=1`)
    });
  }
});

$("cards").addEventListener("change", async (e) => {
  const el = e.target;
  const act = el.dataset.act;
  if (!act) return;
  const cardEl = el.closest(".card");
  const domain = cardEl.dataset.domain;

  if (act === "draft-start" || act === "draft-end") {
    draftFor(domain)[act === "draft-start" ? "start" : "end"] = el.value;
  } else if (act === "rule-start" || act === "rule-end") {
    const id = el.closest(".rule").dataset.id;
    const key = act === "rule-start" ? "start" : "end";
    const { sites, all } = await getState();
    const target = domain === ALL ? all : sites.find((s) => s.domain === domain);
    const rule = target?.schedules.find((r) => r.id === id);
    if (!rule || (await isLocked(domain)) || !validSchedule({ ...rule, [key]: el.value })) {
      showError(cardEl, "O início e o fim precisam ser horários diferentes.");
      if (rule) el.value = rule[key];
      return;
    }
    await updateTarget(domain, (t) => ({
      ...t,
      schedules: t.schedules.map((r) => (r.id === id ? { ...r, [key]: el.value } : r))
    }));
  } else if (act === "always") {
    // Ligar "sempre" pode a qualquer hora; desligar só se o site não estiver bloqueado.
    if (!el.checked && (await isLocked(domain))) {
      el.checked = true;
      return;
    }
    await updateTarget(domain, (s) => ({ ...s, always: el.checked }));
  }
});

$("addForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const domain = normalizeDomain($("siteInput").value);
  const err = $("error");
  if (!domain) {
    err.textContent = "Isso não parece um endereço de site.";
    err.classList.remove("hidden");
    return;
  }
  err.classList.add("hidden");
  await addSite(domain);
  $("siteInput").value = "";
});

// relógio da barra de menus
const fmtDate = (d) =>
  d.toLocaleString("pt-BR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(/\./g, "");
const clock = () => ($("clock").textContent = fmtDate(new Date()));
clock();
setInterval(clock, 30_000);

// ajude o dev cansado: só aparece com um código Pix válido em apoio.js
if (pixValido()) {
  $("qr").innerHTML = pixSvg();
  $("apoio").classList.remove("hidden");
  $("copyPix").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(PIX_COPIA_E_COLA.trim());
      $("copied").classList.remove("hidden");
      setTimeout(() => $("copied").classList.add("hidden"), 2500);
    } catch {
      $("copied").textContent = "não consegui copiar; use o QR code";
      $("copied").classList.remove("hidden");
    }
  });
  if (location.hash === "#apoio") requestAnimationFrame(() => $("apoio").scrollIntoView({ block: "center" }));
}
chrome.storage.onChanged.addListener(render);
setInterval(refresh, 15_000);
render();
