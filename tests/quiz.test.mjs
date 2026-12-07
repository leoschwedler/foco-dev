import assert from "node:assert/strict";
import { test } from "node:test";
import { GLOSSARY } from "../extension/quiz-glossary.js";
import { QUESTIONS_1 } from "../extension/quiz-questions-1.js";
import { QUESTIONS_2 } from "../extension/quiz-questions-2.js";
import { POOL, materialize, QuestionPicker, STREAK_TO_UNLOCK } from "../extension/quiz.js";

test("tamanho do banco", () => {
  console.log(`glossário: ${GLOSSARY.length} termos → ${GLOSSARY.length * 2} perguntas | cenário: ${QUESTIONS_1.length + QUESTIONS_2.length} | total: ${POOL.length}`);
  assert.ok(POOL.length >= 500, `só ${POOL.length} perguntas`);
  assert.equal(STREAK_TO_UNLOCK, 50);
});

test("ids únicos", () => {
  const ids = POOL.map((p) => p.id);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  assert.deepEqual(dup, []);
});

test("perguntas de cenário bem formadas", () => {
  for (const q of [...QUESTIONS_1, ...QUESTIONS_2]) {
    assert.equal(q.a.length, 4, q.q);
    assert.equal(new Set(q.a.map((s) => s.toLowerCase())).size, 4, `alternativas repetidas: ${q.q}`);
    assert.ok(q.t && q.q && q.e, `campos faltando: ${q.q}`);
  }
});

test("glossário: categorias com 4+ termos, termos únicos e definição que não entrega o termo", () => {
  const cats = {};
  for (const g of GLOSSARY) (cats[g.c] ||= []).push(g);
  for (const [c, list] of Object.entries(cats)) assert.ok(list.length >= 4, `categoria ${c} tem só ${list.length}`);
  const terms = GLOSSARY.map((g) => g.t.toLowerCase());
  assert.equal(new Set(terms).size, terms.length, "termo repetido");
  const defs = GLOSSARY.map((g) => g.d.toLowerCase());
  assert.equal(new Set(defs).size, defs.length, "definição repetida");
  const leaks = GLOSSARY.filter((g) => {
    const main = g.t.split(/[ (]/)[0].toLowerCase();
    const generic = ["modelo", "busca", "prompt", "context"]; // palavras comuns a várias definições da mesma categoria
    return main.length > 3 && !generic.includes(main) && g.d.toLowerCase().includes(main);
  }).map((g) => g.t);
  assert.deepEqual(leaks, [], "definições que contêm o próprio termo");
});

test("materialize: 4 alternativas, resposta certa no lugar certo", () => {
  for (const item of POOL) {
    const m = materialize(item);
    assert.equal(m.options.length, 4, m.question);
    assert.equal(new Set(m.options).size, 4, `alternativas iguais em ${m.id}`);
    assert.ok(m.answer >= 0 && m.answer < 4);
    const expected = item.kind === "q" ? item.q.a[0] : item.kind === "def" ? item.g.d : item.g.t;
    assert.equal(m.options[m.answer], expected);
  }
});

test("sorteio não repete numa tentativa e prioriza não vistas", () => {
  const p = new QuestionPicker();
  const seen = new Set();
  for (let i = 0; i < POOL.length; i++) {
    const q = p.next();
    assert.ok(!seen.has(q.id), `repetiu ${q.id} na pergunta ${i}`);
    seen.add(q.id);
  }
  assert.equal(seen.size, POOL.length, "não passou por todas antes de repetir");
  // nova tentativa com as vistas salvas: começa um novo ciclo sem quebrar
  const p2 = new QuestionPicker(p.seenIds());
  assert.ok(p2.next().id);
  // 10 tentativas de 50: só repete depois de esgotar o banco
  const p3 = new QuestionPicker();
  const ids = [];
  for (let t = 0; t < 10; t++) { p3.session.clear(); for (let i = 0; i < 50; i++) ids.push(p3.next().id); }
  const firstRepeat = ids.findIndex((id, i) => ids.indexOf(id) !== i);
  console.log(`primeira repetição só na pergunta nº ${firstRepeat + 1} (banco de ${POOL.length})`);
  assert.ok(firstRepeat === -1 || firstRepeat >= POOL.length);
});
