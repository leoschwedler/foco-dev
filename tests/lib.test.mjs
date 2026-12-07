import assert from "node:assert/strict";
import { test } from "node:test";
import * as L from "../extension/lib.js";

// 2026-12-07 é uma segunda-feira
const at = (d, hm) => new Date(`2026-12-${String(d).padStart(2, "0")}T${hm}:00`).getTime();
const MON = 7, TUE = 8, FRI = 11, SAT = 12, SUN = 13;
const site = (extra = {}) => ({ ...L.newSite("youtube.com"), ...extra });
const userExample = site({ schedules: [
  { id: "a", days: [1], start: "05:00", end: "07:00" },
  { id: "b", days: [1], start: "17:00", end: "21:00" } ] });
const workAll = { until: null, schedules: [{ id: "g", days: [1, 2, 3, 4, 5], start: "09:00", end: "18:00" }] };

test("exemplo do usuário: segunda 5h–7h e 17h–21h", () => {
  let st = L.siteStatus(userExample, null, at(MON, "06:00"));
  assert.equal(st.blocked, true); assert.equal(st.until, at(MON, "07:00")); assert.deepEqual(st.reasons, ["schedule"]);
  st = L.siteStatus(userExample, null, at(MON, "08:00"));
  assert.equal(st.blocked, false); assert.equal(st.next, at(MON, "17:00"));
  assert.equal(L.siteStatus(userExample, null, at(MON, "20:59")).until, at(MON, "21:00"));
  st = L.siteStatus(userExample, null, at(MON, "21:00"));
  assert.equal(st.blocked, false); assert.equal(st.next, at(MON + 7, "05:00"));
  assert.equal(L.siteStatus(userExample, null, at(TUE, "06:00")).blocked, false);
  assert.equal(L.siteStatus(userExample, null, at(SUN, "23:00")).next, at(MON + 7, "05:00"));
});

test("janela que atravessa a meia-noite", () => {
  const s = site({ schedules: [{ id: "n", days: [5], start: "22:00", end: "02:00" }] });
  assert.equal(L.siteStatus(s, null, at(FRI, "23:00")).until, at(SAT, "02:00"));
  assert.equal(L.siteStatus(s, null, at(SAT, "01:30")).blocked, true);
  assert.equal(L.siteStatus(s, null, at(SAT, "02:00")).blocked, false);
});

test("janelas encostadas viram um bloqueio só", () => {
  const s = site({ schedules: [
    { id: "1", days: [1], start: "05:00", end: "07:00" },
    { id: "2", days: [1], start: "07:00", end: "08:00" } ] });
  assert.equal(L.siteStatus(s, null, at(MON, "05:30")).until, at(MON, "08:00"));
});

test("timer por site e combinação com a agenda", () => {
  const now = at(MON, "10:00");
  let s = L.withTimer(L.newSite("x.com"), 90, now);
  assert.equal(L.siteStatus(s, null, now).until, at(MON, "11:30"));
  assert.equal(L.siteStatus(s, null, at(MON, "11:30")).blocked, false);
  s = L.withTimer(s, 10, now);
  assert.equal(s.until, at(MON, "11:30"), "timer menor não encurta");
  const t2 = L.withTimer(userExample, 120, at(MON, "06:00"));
  assert.equal(L.siteStatus(t2, null, at(MON, "06:00")).until, at(MON, "08:00"));
});

test("todos os sites: agenda geral vale para cada site", () => {
  const ig = L.newSite("instagram.com");
  let st = L.siteStatus(ig, workAll, at(TUE, "10:00"));
  assert.equal(st.blocked, true); assert.equal(st.until, at(TUE, "18:00")); assert.deepEqual(st.reasons, ["allSchedule"]);
  assert.equal(L.siteStatus(ig, workAll, at(TUE, "19:00")).blocked, false);
  assert.equal(L.siteStatus(ig, workAll, at(SAT, "10:00")).blocked, false);
  // agenda geral + agenda do site se somam: segunda 17h–21h emenda com 9h–18h
  st = L.siteStatus(userExample, workAll, at(MON, "12:00"));
  assert.equal(st.until, at(MON, "21:00"));
  assert.deepEqual(st.reasons, ["allSchedule"]);
  assert.deepEqual(L.siteStatus(userExample, workAll, at(MON, "17:30")).reasons.sort(), ["allSchedule", "schedule"]);
});

test("todos os sites: timer geral", () => {
  const all = L.allWithTimer(null, 60, at(MON, "13:00"));
  const sites = [L.newSite("x.com"), L.newSite("tiktok.com")];
  for (const s of sites) assert.equal(L.siteStatus(s, all, at(MON, "13:30")).until, at(MON, "14:00"));
  assert.equal(L.siteStatus(sites[0], all, at(MON, "14:00")).blocked, false);
  assert.equal(L.allWithTimer(all, 10, at(MON, "13:00")).until, at(MON, "14:00"), "timer geral não encurta");
  assert.equal(L.allStatus(all, at(MON, "13:10")).blocked, true);
  assert.equal(L.allStatusText(all, at(MON, "13:10")), "Todos bloqueados até 14:00");
  assert.equal(L.allStatusText(workAll, at(MON, "08:00")), "Bloqueia todos 09:00");
  assert.equal(L.allStatusText(L.newAll(), at(MON, "08:00")), "Sem regra geral");
});

test("desbloqueio libera só aquele site até o fim do bloqueio atual", () => {
  // agenda do próprio site
  const u = L.unlockSite(userExample, null, at(MON, "06:00"));
  assert.equal(u.snoozeUntil, at(MON, "07:00"));
  let st = L.siteStatus(u, null, at(MON, "06:01"));
  assert.equal(st.blocked, false); assert.equal(st.next, at(MON, "17:00"));
  assert.equal(L.statusText(u, null, at(MON, "06:01")), "Desbloqueado · volta 17:00");
  assert.equal(L.siteStatus(u, null, at(MON, "17:30")).blocked, true);
  // agenda geral: só o site desbloqueado fica livre
  const ig = L.newSite("instagram.com");
  const yt = L.unlockSite(L.newSite("youtube.com"), workAll, at(TUE, "10:00"));
  assert.equal(yt.snoozeUntil, at(TUE, "18:00"));
  assert.equal(L.siteStatus(yt, workAll, at(TUE, "11:00")).blocked, false);
  assert.equal(L.siteStatus(ig, workAll, at(TUE, "11:00")).blocked, true);
  assert.equal(L.siteStatus(yt, workAll, at(TUE + 1, "09:30")).blocked, true, "no dia seguinte volta");
  // timer geral
  const tAll = L.allWithTimer(null, 120, at(MON, "13:00"));
  const x = L.unlockSite(L.newSite("x.com"), tAll, at(MON, "13:10"));
  assert.equal(L.siteStatus(x, tAll, at(MON, "13:20")).blocked, false);
  assert.equal(L.siteStatus(L.newSite("tiktok.com"), tAll, at(MON, "13:20")).blocked, true);
  // um timer novo cancela o desbloqueio
  const again = L.withTimer(yt, 30, at(TUE, "11:00"));
  assert.equal(L.siteStatus(again, workAll, at(TUE, "11:10")).blocked, true);
  // "sempre" e timer do site
  const a = L.unlockSite({ ...L.newSite("x.com"), always: true }, null, at(MON, "10:00"));
  assert.equal(a.always, false); assert.equal(L.siteStatus(a, null, at(MON, "10:01")).blocked, false);
  const t = L.unlockSite(L.withTimer(L.newSite("x.com"), 60, at(MON, "10:00")), null, at(MON, "10:05"));
  assert.equal(L.siteStatus(t, null, at(MON, "10:06")).blocked, false);
});

test("próxima mudança para o alarme", () => {
  assert.equal(L.nextChange([userExample], null, at(MON, "06:00")), at(MON, "07:00"));
  assert.equal(L.nextChange([userExample], workAll, at(MON, "08:00")), at(MON, "09:00"));
  assert.equal(L.nextChange([L.newSite("x.com")], L.allWithTimer(null, 30, at(MON, "16:00")), at(MON, "16:00")), at(MON, "16:30"));
  assert.equal(L.nextChange([L.newSite("x.com")], null, at(MON, "16:00")), null);
});

test("agenda inválida é ignorada", () => {
  const s = site({ schedules: [{ id: "z", days: [], start: "05:00", end: "07:00" }, { id: "y", days: [1], start: "05:00", end: "05:00" }] });
  assert.equal(L.siteStatus(s, null, at(MON, "05:30")).blocked, false);
});

test("domínios e textos", () => {
  assert.equal(L.normalizeDomain("https://www.youtube.com/watch?v=1"), "youtube.com");
  assert.equal(L.normalizeDomain("globo.com.br"), "globo.com.br");
  assert.equal(L.normalizeDomain("não é site"), null);
  assert.equal(L.hostMatches("notyoutube.com", "youtube.com"), false);
  assert.equal(L.statusText(userExample, null, at(SUN, "08:00")), "Livre · bloqueia amanhã 05:00");
  assert.equal(L.scheduleText({ days: [5, 1, 2, 3, 4], start: "09:00", end: "12:00" }), "Seg a Sex · 09:00–12:00");
});
