import { siteStatus, fmtWhen, fmtCountdown, REASON_TEXT } from "./lib.js";
import { loadPicker, savePicker, STREAK_TO_UNLOCK } from "./quiz.js";

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const domain = params.get("site") || "";

const FORTUNES = [
  "Foco é o melhor otimizador que existe. Não precisa nem de GPU.",
  "O feed vai estar lá depois. O seu deploy, não se fizer sozinho.",
  "Cada aba fechada é um contexto a menos para o seu cérebro carregar.",
  "Trocar de contexto custa caro até para quem não é um LLM.",
  "Commits pequenos, sessões curtas de foco, progresso de verdade.",
  "Você não precisa terminar tudo agora. Só o próximo passo.",
  "Esse impulso passa em alguns segundos. Respira e volta.",
  "Seu eu do futuro já agradeceu por você ter voltado.",
  "Bug difícil é só um bug que ainda não recebeu atenção total.",
  "Ninguém fica sênior rolando o feed."
];

let tick = null;
let picker = null;
let current = null;
let streak = 0;
let locked = false; // trava enquanto mostra o resultado de uma resposta
let finishing = false;

$("site").textContent = domain || "este site";
$("mSite").textContent = domain || "este site";
$("fortune").textContent = FORTUNES[Math.floor(Math.random() * FORTUNES.length)];

const fmtDate = (d) =>
  d.toLocaleString("pt-BR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).replace(/\./g, "");
$("loginLine").textContent = `Tentativa de acesso: ${fmtDate(new Date())} em ttys001`;
const clock = () => ($("clock").textContent = fmtDate(new Date()));
clock();
setInterval(clock, 30_000);

async function getState() {
  const { sites = [], all = null } = await chrome.storage.local.get(["sites", "all"]);
  return { site: sites.find((s) => s.domain === domain), all };
}

// ---------- estado da página ----------

async function render() {
  if (finishing) return;
  const { site, all } = await getState();
  const st = site ? siteStatus(site, all) : { blocked: false };
  clearInterval(tick);

  const free = !st.blocked;
  $("statusLine").textContent = free ? `✔ liberado: ${domain} está livre agora` : "✖ acesso negado: site bloqueado";
  $("statusLine").classList.toggle("free", free);
  for (const id of ["timerBox", "reason", "unlock", "unlock2"]) $(id).classList.toggle("hidden", free);
  const unlockDesc = $("unlock").nextElementSibling;
  unlockDesc.classList.toggle("hidden", free);
  $("goSite").classList.toggle("hidden", !free);
  $("goSiteDesc").classList.toggle("hidden", !free);
  if (free) {
    $("goSite").href = `https://${domain}`;
    $("goSite").textContent = `abrir ${domain}`;
    closeQuiz();
    return;
  }

  $("reason").textContent = "motivo: " + st.reasons.map((r) => REASON_TEXT[r]).join(" + ");
  if (st.until) {
    const when = fmtWhen(st.until);
    $("untilLabel").textContent = when.includes(" ") ? when : `às ${when}`;
    const update = () => {
      const left = st.until - Date.now();
      $("countdown").textContent = fmtCountdown(left);
      if (left <= 0) render();
    };
    update();
    tick = setInterval(update, 1000);
  } else {
    $("untilLabel").textContent = "nunca (bloquear sempre)";
    $("countdown").textContent = "∞";
  }
}

// ---------- o quiz ----------

function bar(n) {
  const cells = 25;
  const full = Math.round((n / STREAK_TO_UNLOCK) * cells);
  return `[<b>${"█".repeat(full)}</b>${"·".repeat(cells - full)}]`;
}

function setStreak() {
  $("qStreak").textContent = `${streak}/${STREAK_TO_UNLOCK}`;
  $("qBar").innerHTML = bar(streak);
}

async function openQuiz() {
  if (finishing) return;
  picker = picker || (await loadPicker());
  streak = 0;
  setStreak();
  $("modal").classList.remove("hidden");
  ask();
}

function closeQuiz() {
  streak = 0;
  locked = false;
  $("modal").classList.add("hidden");
}

function ask() {
  locked = false;
  current = picker.next();
  savePicker(picker);
  $("qTopic").textContent = current.topic;
  $("qQuestion").textContent = current.question;
  $("qFeedback").className = "feedback hidden";
  $("qNext").classList.add("hidden");
  const list = $("qOptions");
  list.replaceChildren(
    ...current.options.map((text, i) => {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      const key = document.createElement("span");
      key.className = "key";
      key.textContent = `${i + 1})`;
      const label = document.createElement("span");
      label.textContent = text;
      b.append(key, label);
      b.addEventListener("click", () => answer(i));
      li.append(b);
      return li;
    })
  );
}

function answer(i) {
  if (locked || finishing || !current) return;
  locked = true;
  const buttons = [...$("qOptions").querySelectorAll("button")];
  buttons.forEach((b) => (b.disabled = true));
  buttons[current.answer].classList.add("right");
  const fb = $("qFeedback");

  if (i === current.answer) {
    streak++;
    setStreak();
    if (streak >= STREAK_TO_UNLOCK) return finish();
    fb.className = "feedback ok green";
    fb.textContent = `✔ correto · ${STREAK_TO_UNLOCK - streak} para liberar`;
    setTimeout(ask, 550);
  } else {
    buttons[i].classList.add("wrong");
    const lost = streak;
    streak = 0;
    setStreak();
    fb.className = "feedback bad";
    fb.innerHTML = "";
    const head = document.createElement("div");
    head.className = "red b";
    head.textContent = `✖ errado. resposta certa: ${current.answer + 1}) ${current.options[current.answer]}`;
    const why = document.createElement("div");
    why.className = "dim";
    why.textContent = current.explain;
    const reset = document.createElement("div");
    reset.className = "muted";
    reset.textContent = `sequência de ${lost} perdida · contagem zerada: 0/${STREAK_TO_UNLOCK}`;
    fb.append(head, why, reset);
    $("qNext").classList.remove("hidden");
    $("qNext").focus();
  }
}

async function finish() {
  finishing = true;
  const fb = $("qFeedback");
  fb.className = "feedback ok green b";
  fb.textContent = `✔ ${STREAK_TO_UNLOCK}/${STREAK_TO_UNLOCK} · você provou que sabe. desbloqueando ${domain}…`;
  const res = await chrome.runtime.sendMessage({ type: "unlock", domain });
  if (res?.ok) location.replace(`https://${domain}`);
  else fb.textContent = "Não consegui desbloquear agora. Recarregue a página e tente de novo.";
}

// ---------- eventos ----------

const goBack = async () => {
  const tab = await chrome.tabs.getCurrent();
  if (tab) chrome.tabs.remove(tab.id);
};
$("back").addEventListener("click", goBack);
$("back2").addEventListener("click", goBack);
$("unlock").addEventListener("click", openQuiz);
$("unlock2").addEventListener("click", openQuiz);
$("mBack").addEventListener("click", closeQuiz);
$("qNext").addEventListener("click", ask);

document.addEventListener("keydown", (e) => {
  if ($("modal").classList.contains("hidden") || finishing) return;
  if (e.key === "Escape") return closeQuiz();
  if (!locked && /^[1-4]$/.test(e.key)) return answer(Number(e.key) - 1);
  if (locked && e.key === "Enter" && !$("qNext").classList.contains("hidden")) {
    e.preventDefault();
    ask();
  }
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.sites || changes.all) render();
});

await render();
if (params.get("unlock") === "1" && !$("unlock").classList.contains("hidden")) openQuiz();
