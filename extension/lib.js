// Regras de bloqueio do FocoDev: timer por site, agenda semanal e desbloqueio.
// Funções puras (sem chrome.*), usadas pelo service worker e pelas páginas.

export const DAYS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const DAY_INITIALS = ["D", "S", "T", "Q", "Q", "S", "S"];
export const UNLOCK_CLICKS = 500;
export const QUICK_TIMERS = [
  { label: "15 min", minutes: 15 },
  { label: "30 min", minutes: 30 },
  { label: "1 h", minutes: 60 },
  { label: "2 h", minutes: 120 },
  { label: "4 h", minutes: 240 },
  { label: "8 h", minutes: 480 },
  { label: "24 h", minutes: 1440 }
];

const DAY_MS = 86_400_000;
const HORIZON = 8 * DAY_MS;

// ---------- Sites ----------

// Aceita "https://www.youtube.com/watch?v=..." e devolve "youtube.com".
export function normalizeDomain(input) {
  let s = String(input || "").trim().toLowerCase();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(s)) s = "http://" + s;
  try {
    const host = new URL(s).hostname.replace(/^www\./, "");
    return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null;
  } catch {
    return null;
  }
}

export function newSite(domain) {
  return { domain, always: false, until: null, snoozeUntil: null, schedules: [] };
}

export function newSchedule() {
  return { id: crypto.randomUUID(), days: [1, 2, 3, 4, 5], start: "09:00", end: "12:00" };
}

export function hostMatches(host, domain) {
  return host === domain || host.endsWith("." + domain);
}

// ---------- Agenda ----------

export function validSchedule(s) {
  return (
    s &&
    Array.isArray(s.days) &&
    s.days.length > 0 &&
    /^\d{2}:\d{2}$/.test(s.start) &&
    /^\d{2}:\d{2}$/.test(s.end) &&
    s.start !== s.end
  );
}

// Intervalos [início, fim] (ms) das janelas da agenda que encostam em [from, to].
// Uma janela com fim menor que o início atravessa a meia-noite (ex.: Sex 22:00–02:00).
export function scheduleIntervals(schedules = [], from, to) {
  const out = [];
  const base = new Date(from);
  base.setHours(0, 0, 0, 0);
  const days = Math.ceil((to - base.getTime()) / DAY_MS) + 1;
  for (let k = -1; k <= days; k++) {
    const day = new Date(base);
    day.setDate(base.getDate() + k);
    for (const s of schedules) {
      if (!validSchedule(s) || !s.days.includes(day.getDay())) continue;
      const [sh, sm] = s.start.split(":").map(Number);
      const [eh, em] = s.end.split(":").map(Number);
      const start = new Date(day);
      start.setHours(sh, sm, 0, 0);
      const end = new Date(day);
      end.setHours(eh, em, 0, 0);
      if (end <= start) end.setDate(end.getDate() + 1);
      if (end.getTime() > from && start.getTime() < to) out.push([start.getTime(), end.getTime()]);
    }
  }
  return out.sort((a, b) => a[0] - b[0]);
}

// Empurra `end` enquanto houver intervalo começando antes dele e terminando depois.
function extend(end, intervals) {
  let changed = true;
  while (changed) {
    changed = false;
    for (const [s, e] of intervals) {
      if (s <= end && e > end) {
        end = e;
        changed = true;
      }
    }
  }
  return end;
}

// ---------- Regras de "Todos os sites" ----------
// `all` = { until, schedules }: timer e agenda que valem para cada site da lista,
// somados às regras do próprio site (inclusive sites adicionados depois).

export function newAll() {
  return { until: null, schedules: [] };
}

// Intervalos que podem bloquear o site: [início, fim, motivo].
function intervalsFor(site, all, now) {
  const from = now - DAY_MS;
  const to = now + HORIZON;
  const out = [
    ...scheduleIntervals(site.schedules, from, to).map(([s, e]) => [s, e, "schedule"]),
    ...scheduleIntervals(all?.schedules, from, to).map(([s, e]) => [s, e, "allSchedule"])
  ].filter(([, e]) => e > now);
  if (site.until && site.until > now) out.push([now, site.until, "timer"]);
  if (all?.until && all.until > now) out.push([now, all.until, "allTimer"]);
  return out.sort((a, b) => a[0] - b[0]);
}

// Estado ignorando o desbloqueio (soneca).
function rawStatus(site, all, now) {
  if (site.always) return { blocked: true, reasons: ["always"], until: null, next: null };
  const intervals = intervalsFor(site, all, now);
  const active = intervals.filter(([s, e]) => s <= now && now < e);
  if (!active.length) {
    return { blocked: false, reasons: [], until: null, next: intervals.find(([s]) => s > now)?.[0] ?? null };
  }
  return { blocked: true, reasons: [...new Set(active.map((i) => i[2]))], until: extend(now, intervals), next: null };
}

// { blocked, reasons: ["schedule" | "allSchedule" | "timer" | "allTimer" | "always"], until, next, snoozed }
export function siteStatus(site, all = null, now = Date.now()) {
  // Depois das 500 confirmações o site fica livre até `snoozeUntil`.
  if (!site.always && site.snoozeUntil && site.snoozeUntil > now) {
    const later = rawStatus(site, all, site.snoozeUntil);
    return { blocked: false, reasons: [], until: null, snoozed: true, next: later.blocked ? site.snoozeUntil : later.next };
  }
  return rawStatus(site, all, now);
}

// Estado só das regras de "Todos os sites".
export function allStatus(all, now = Date.now()) {
  return rawStatus({ schedules: [], always: false, until: null }, all, now);
}

// Bloquear agora por N minutos. Só aumenta: um timer nunca encurta outro.
// Um timer novo também cancela um desbloqueio anterior desse site.
export function withTimer(site, minutes, now = Date.now()) {
  const until = now + minutes * 60_000;
  return { ...site, until: Math.max(site.until || 0, until), snoozeUntil: null };
}

export function allWithTimer(all, minutes, now = Date.now()) {
  const base = all || newAll();
  return { ...base, until: Math.max(base.until || 0, now + minutes * 60_000) };
}

// O que acontece depois das 500 confirmações: o bloqueio atual desse site some.
// O timer e o "sempre" do site são desligados, e o site fica livre até o fim
// do bloqueio que estava em andamento (inclusive o de "Todos os sites").
// Depois disso, a agenda volta a valer normalmente.
export function unlockSite(site, all = null, now = Date.now()) {
  const cleared = { ...site, always: false, until: null, snoozeUntil: null };
  const st = rawStatus(cleared, all, now);
  return { ...cleared, snoozeUntil: st.blocked ? st.until : null };
}

// Próximo instante em que o estado de algum site pode mudar.
export function nextChange(sites, all = null, now = Date.now()) {
  let next = Infinity;
  const consider = (t) => {
    if (t && t > now) next = Math.min(next, t);
  };
  const windows = (schedules) => {
    for (const [s, e] of scheduleIntervals(schedules, now - DAY_MS, now + HORIZON)) {
      consider(s);
      consider(e);
    }
  };
  consider(all?.until);
  windows(all?.schedules);
  for (const site of sites) {
    consider(site.until);
    consider(site.snoozeUntil);
    windows(site.schedules);
  }
  return next === Infinity ? null : next;
}

// ---------- Textos ----------

export function fmtClock(ts) {
  return new Date(ts).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

export function fmtWhen(ts, now = Date.now()) {
  const d = new Date(ts);
  const n = new Date(now);
  const tomorrow = new Date(n);
  tomorrow.setDate(n.getDate() + 1);
  if (d.toDateString() === n.toDateString()) return fmtClock(ts);
  if (d.toDateString() === tomorrow.toDateString()) return `amanhã ${fmtClock(ts)}`;
  return `${DAYS[d.getDay()].toLowerCase()} ${fmtClock(ts)}`;
}

export function fmtCountdown(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

function describe(st, now) {
  if (st.blocked) return st.until ? `Bloqueado até ${fmtWhen(st.until, now)}` : "Bloqueado sempre";
  if (st.snoozed && st.next) return `Desbloqueado · volta ${fmtWhen(st.next, now)}`;
  if (st.next) return `Livre · bloqueia ${fmtWhen(st.next, now)}`;
  return "Livre";
}

export function statusText(site, all = null, now = Date.now()) {
  return describe(siteStatus(site, all, now), now);
}

export function allStatusText(all, now = Date.now()) {
  const st = allStatus(all, now);
  if (st.blocked) return `Todos bloqueados até ${fmtWhen(st.until, now)}`;
  if (st.next) return `Bloqueia todos ${fmtWhen(st.next, now)}`;
  return "Sem regra geral";
}

export const REASON_TEXT = {
  schedule: "agenda do site",
  allSchedule: "agenda de todos os sites",
  timer: "timer do site",
  allTimer: "timer de todos os sites",
  always: "bloquear sempre"
};

export const SUGGESTIONS = ["youtube.com", "instagram.com", "tiktok.com", "x.com", "reddit.com", "facebook.com"];

export function scheduleText(s) {
  const days = [...s.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  const names =
    days.length === 7
      ? "Todo dia"
      : days.join(",") === "1,2,3,4,5"
        ? "Seg a Sex"
        : days.map((d) => DAYS[d]).join(", ");
  return `${names} · ${s.start}–${s.end}`;
}
