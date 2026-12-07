// Quiz de AI Engineering para desbloquear um site.
// Regra: acertar STREAK_TO_UNLOCK perguntas seguidas. Errou, a contagem volta a zero.
// As perguntas já vistas ficam guardadas para não repetirem tão cedo.

import { GLOSSARY } from "./quiz-glossary.js";
import { QUESTIONS_1 } from "./quiz-questions-1.js";
import { QUESTIONS_2 } from "./quiz-questions-2.js";

export const STREAK_TO_UNLOCK = 50;
const SEEN_KEY = "quizSeen";

const CATEGORY = {
  fundamentos: "Fundamentos de LLMs",
  amostragem: "Amostragem",
  prompting: "Prompt engineering",
  embeddings: "Embeddings e busca",
  rag: "RAG",
  vetores: "Bancos vetoriais",
  agentes: "Agentes",
  contexto: "Engenharia de contexto",
  mcp: "MCP",
  seguranca: "Segurança",
  avaliacao: "Avaliação",
  observabilidade: "Observabilidade",
  ecossistema: "Ferramentas e ecossistema",
  multimodal: "IA multimodal",
  inferencia: "Inferência e fine-tuning"
};

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Cada item do banco tem um id estável, usado para lembrar o que já caiu.
export const POOL = [
  ...GLOSSARY.flatMap((g) => [
    { id: `gd:${g.t}`, kind: "def", g },
    { id: `gt:${g.t}`, kind: "term", g }
  ]),
  ...[...QUESTIONS_1, ...QUESTIONS_2].map((q) => ({ id: `q:${q.q}`, kind: "q", q }))
];

const byCategory = GLOSSARY.reduce((acc, g) => ((acc[g.c] ||= []).push(g), acc), {});

// Monta a pergunta pronta para mostrar: { id, topic, question, options[4], answer, explain }
export function materialize(item) {
  if (item.kind === "q") {
    const { t, q, a, e } = item.q;
    const options = shuffle(a);
    return { id: item.id, topic: t, question: q, options, answer: options.indexOf(a[0]), explain: e };
  }
  const g = item.g;
  const others = shuffle(byCategory[g.c].filter((x) => x !== g)).slice(0, 3);
  const asDef = item.kind === "def";
  const correct = asDef ? g.d : g.t;
  const options = shuffle([correct, ...others.map((x) => (asDef ? x.d : x.t))]);
  return {
    id: item.id,
    topic: CATEGORY[g.c] || g.c,
    question: asDef ? `O que é "${g.t}"?` : `Qual termo corresponde a esta definição?\n"${g.d}"`,
    options,
    answer: options.indexOf(correct),
    explain: `${g.t}: ${g.d}`
  };
}

// Sorteia o próximo item: nunca repete na mesma tentativa e prefere os nunca vistos.
export class QuestionPicker {
  constructor(seenIds = []) {
    this.seen = new Set(seenIds);
    this.session = new Set();
  }
  next() {
    let candidates = POOL.filter((it) => !this.seen.has(it.id) && !this.session.has(it.id));
    if (!candidates.length) {
      this.seen.clear(); // passou por todas: recomeça o ciclo
      candidates = POOL.filter((it) => !this.session.has(it.id));
    }
    if (!candidates.length) {
      this.session.clear();
      candidates = POOL;
    }
    const item = candidates[Math.floor(Math.random() * candidates.length)];
    this.seen.add(item.id);
    this.session.add(item.id);
    return materialize(item);
  }
  seenIds() {
    return [...this.seen];
  }
}

export async function loadPicker() {
  const { [SEEN_KEY]: seen = [] } = await chrome.storage.local.get(SEEN_KEY);
  return new QuestionPicker(seen);
}

export function savePicker(picker) {
  return chrome.storage.local.set({ [SEEN_KEY]: picker.seenIds() });
}
