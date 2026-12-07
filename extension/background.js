// Service worker do FocoDev. A fonte da verdade é chrome.storage.local { sites }.
// A cada mudança (ou quando uma janela da agenda abre/fecha), recalcula quais
// sites estão bloqueados e reescreve as regras do declarativeNetRequest.

import { siteStatus, nextChange, newAll, unlockSite, hostMatches } from "./lib.js";
const recentlyUnlocked = new Set();

chrome.runtime.onInstalled.addListener(async () => {
  const { sites, all } = await chrome.storage.local.get(["sites", "all"]);
  // Começa com a lista vazia: o usuário escolhe os próprios sites.
  if (!sites) await chrome.storage.local.set({ sites: [] });
  if (!all) await chrome.storage.local.set({ all: newAll() });
  chrome.alarms.create("tick", { periodInMinutes: 1 });
  sync();
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create("tick", { periodInMinutes: 1 });
  sync();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && (changes.sites || changes.all)) sync();
});

// "tick" (a cada minuto) é a rede de segurança; "next-change" acerta o horário exato.
chrome.alarms.onAlarm.addListener(() => sync());

// A página de bloqueio pede o desbloqueio depois das 500 confirmações.
chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== "unlock") return;
  unlock(msg.domain).then(
    () => sendResponse({ ok: true }),
    (err) => sendResponse({ ok: false, error: String(err) })
  );
  return true;
});

async function unlock(domain) {
  const { sites = [], all = null } = await chrome.storage.local.get(["sites", "all"]);
  recentlyUnlocked.add(domain);
  await chrome.storage.local.set({
    sites: sites.map((s) => (s.domain === domain ? unlockSite(s, all) : s))
  });
  await sync();
}

// Encadeia as atualizações para duas chamadas ao mesmo tempo não brigarem pelos IDs.
let queue = Promise.resolve();
function sync() {
  queue = queue.then(apply).catch((err) => console.error("FocoDev:", err));
  return queue;
}

async function apply() {
  const { sites = [], all = null } = await chrome.storage.local.get(["sites", "all"]);
  const now = Date.now();
  const blocked = sites.filter((s) => siteStatus(s, all, now).blocked).map((s) => s.domain);

  const existing = await chrome.declarativeNetRequest.getDynamicRules();
  const before = new Set(existing.map((r) => r.condition.requestDomains?.[0]).filter(Boolean));

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: existing.map((r) => r.id),
    addRules: blocked.map((domain, i) => ({
      id: i + 1,
      priority: 1,
      action: {
        type: "redirect",
        redirect: { extensionPath: `/blocked.html?site=${encodeURIComponent(domain)}` }
      },
      condition: { requestDomains: [domain], resourceTypes: ["main_frame"] }
    }))
  });

  const newly = blocked.filter((d) => !before.has(d));
  if (newly.length) redirectOpenTabs(newly);

  // Avisa quando um bloqueio termina sozinho (não quando foi desbloqueado na marra).
  for (const d of before) {
    if (blocked.includes(d) || !sites.some((s) => s.domain === d)) continue;
    if (recentlyUnlocked.delete(d)) continue;
    chrome.notifications.create(`free-${d}-${now}`, {
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: "Bloqueio encerrado",
      message: `${d} está liberado. Bom trabalho!`
    });
  }

  await chrome.action.setBadgeText({ text: blocked.length ? String(blocked.length) : "" });
  // Contador verde do prompt com número escuro, igual ao tema terminal.
  await chrome.action.setBadgeBackgroundColor({ color: "#7EE2A0" });
  await chrome.action.setBadgeTextColor?.({ color: "#12141F" });

  await chrome.alarms.clear("next-change");
  const next = nextChange(sites, all, now);
  if (next) await chrome.alarms.create("next-change", { when: next + 500 });
}

async function redirectOpenTabs(domains) {
  const tabs = await chrome.tabs.query({});
  for (const tab of tabs) {
    let host;
    try {
      host = new URL(tab.url || "").hostname;
    } catch {
      continue;
    }
    const match = domains.find((d) => hostMatches(host, d));
    if (match) {
      chrome.tabs.update(tab.id, {
        url: chrome.runtime.getURL(`blocked.html?site=${encodeURIComponent(match)}`)
      });
    }
  }
}
