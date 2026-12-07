import {
  normalizeDomain, newSite, siteStatus, statusText, withTimer, allWithTimer, allStatusText, allStatus,
  hostMatches, QUICK_TIMERS, SUGGESTIONS
} from "./lib.js";
import { pixValido } from "./apoio.js";

const $ = (id) => document.getElementById(id);
let currentHost = null; // site da aba aberta agora
let currentDomain = null; // como ele aparece (ou vai aparecer) na lista

// Descobre o site da aba ativa. Na página de bloqueio, usa o site bloqueado.
async function detectCurrent() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = new URL(tab?.url || "");
    if (url.protocol === "chrome-extension:" && url.host === chrome.runtime.id && url.pathname === "/blocked.html") {
      return url.searchParams.get("site");
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return normalizeDomain(url.hostname);
  } catch {
    return null;
  }
}

function renderCurrent(sites, all, now) {
  const box = $("current");
  if (!currentHost) return box.classList.add("hidden");
  const site = sites.find((s) => hostMatches(currentHost, s.domain));
  const st = site ? siteStatus(site, all, now) : null;
  currentDomain = site ? site.domain : currentHost;

  box.classList.remove("hidden");
  box.classList.toggle("blocked", !!st?.blocked);
  $("curDomain").textContent = currentDomain;
  $("curStatus").textContent = site ? statusText(site, all, now) : "fora da lista";
  $("curAdd").classList.toggle("hidden", !!site);
  $("curTimer").classList.toggle("hidden", !!st?.blocked);
  $("curUnlock").classList.toggle("hidden", !st?.blocked);
  $("curTimer").innerHTML = timerOptions("bloquear por…");
}

async function getState() {
  const { sites = [], all = null } = await chrome.storage.local.get(["sites", "all"]);
  return { sites, all };
}

function timerOptions(placeholder) {
  return (
    `<option value="">${placeholder}</option>` +
    QUICK_TIMERS.map((t) => `<option value="${t.minutes}">${t.label}</option>`).join("")
  );
}

async function addSite(domain) {
  const { sites } = await getState();
  if (!sites.some((s) => s.domain === domain)) {
    await chrome.storage.local.set({ sites: [...sites, newSite(domain)] });
  }
}

async function render() {
  const { sites, all } = await getState();
  const now = Date.now();
  const blockedCount = sites.filter((s) => siteStatus(s, all, now).blocked).length;

  $("summary").textContent = blockedCount
    ? `● ${blockedCount} bloqueado${blockedCount > 1 ? "s" : ""}`
    : "○ tudo livre";
  $("summary").classList.toggle("on", blockedCount > 0);

  renderCurrent(sites, all, now);
  $("allStatus").textContent = allStatusText(all, now);
  $("allTimer").innerHTML = timerOptions(allStatus(all, now).blocked ? "estender…" : "todos por…");

  const list = $("list");
  if (!sites.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.innerHTML = "<p>~/bloqueios está vazio. Digite um site abaixo ou comece por:</p>";
    const box = document.createElement("div");
    box.className = "suggestions";
    for (const domain of SUGGESTIONS) {
      const b = document.createElement("button");
      b.className = "chip";
      b.type = "button";
      b.textContent = `+ ${domain}`;
      b.addEventListener("click", () => addSite(domain));
      box.append(b);
    }
    li.append(box);
    list.replaceChildren(li);
    return;
  }

  list.replaceChildren(
    ...sites.map((site) => {
      const st = siteStatus(site, all, now);
      const li = document.createElement("li");
      li.className = "site" + (st.blocked ? " blocked" : "");

      const info = document.createElement("div");
      info.className = "info";
      const domain = document.createElement("span");
      domain.className = "domain";
      domain.textContent = site.domain;
      const status = document.createElement("span");
      status.className = "status";
      status.textContent = statusText(site, all, now);
      info.append(domain, status);

      const actions = document.createElement("div");
      actions.className = "actions";
      if (st.blocked) {
        const unlock = document.createElement("button");
        unlock.className = "btn small yellow";
        unlock.textContent = "desbloquear";
        unlock.title = "Exige acertar 50 perguntas seguidas";
        unlock.addEventListener("click", () => openUnlock(site.domain));
        actions.append(unlock);
      } else {
        const select = document.createElement("select");
        select.setAttribute("aria-label", `Bloquear ${site.domain} por um tempo`);
        select.innerHTML = timerOptions("bloquear por…");
        select.addEventListener("change", () => {
          if (select.value) blockFor(site.domain, Number(select.value));
        });
        const remove = document.createElement("button");
        remove.className = "remove";
        remove.type = "button";
        remove.textContent = "rm";
        remove.title = `Remover ${site.domain}`;
        remove.setAttribute("aria-label", `Remover ${site.domain}`);
        remove.addEventListener("click", () => removeSite(site.domain));
        actions.append(select, remove);
      }
      li.append(info, actions);
      return li;
    })
  );
}

async function blockFor(domain, minutes) {
  const { sites } = await getState();
  await chrome.storage.local.set({ sites: sites.map((s) => (s.domain === domain ? withTimer(s, minutes) : s)) });
}

// Só remove se o site estiver livre (bloqueado, só com as 500 confirmações).
async function removeSite(domain) {
  const { sites, all } = await getState();
  const site = sites.find((s) => s.domain === domain);
  if (!site || siteStatus(site, all).blocked) return;
  await chrome.storage.local.set({ sites: sites.filter((s) => s.domain !== domain) });
}

function openUnlock(domain) {
  chrome.tabs.create({
    url: chrome.runtime.getURL(`blocked.html?site=${encodeURIComponent(domain)}&unlock=1`)
  });
}

// Site atual: bloquear por um tempo (adiciona à lista se ainda não estiver).
$("curTimer").addEventListener("change", async () => {
  const minutes = Number($("curTimer").value);
  if (!minutes || !currentDomain) return;
  const { sites } = await getState();
  const exists = sites.some((s) => s.domain === currentDomain);
  const list = exists ? sites : [...sites, newSite(currentDomain)];
  await chrome.storage.local.set({
    sites: list.map((s) => (s.domain === currentDomain ? withTimer(s, minutes) : s))
  });
});
$("curAdd").addEventListener("click", () => currentDomain && addSite(currentDomain));
$("curUnlock").addEventListener("click", () => currentDomain && openUnlock(currentDomain));

$("allTimer").addEventListener("change", async () => {
  const minutes = Number($("allTimer").value);
  if (!minutes) return;
  const { sites, all } = await getState();
  // Um timer geral novo vale para todos, inclusive os que tinham sido desbloqueados.
  await chrome.storage.local.set({
    all: allWithTimer(all, minutes),
    sites: sites.map((s) => ({ ...s, snoozeUntil: null }))
  });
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

$("openOptions").addEventListener("click", () => chrome.runtime.openOptionsPage());
if (pixValido()) {
  $("openApoio").classList.remove("hidden");
  $("openApoio").addEventListener("click", () => chrome.tabs.create({ url: chrome.runtime.getURL("options.html#apoio") }));
}

chrome.storage.onChanged.addListener(render);
setInterval(render, 20_000);
currentHost = await detectCurrent();
render();
