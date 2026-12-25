import test from 'node:test';
import assert from 'node:assert/strict';
import classify from '../api/classify.js';
import estado, { sanitize } from '../api/estado.js';
import agente from '../api/agente.js';
import { bancoFalso } from './banco-falso.js';

const CAT = { produto: 'Auto', natureza: 'Sinistro', motivo: 'Indenização divergente' };
const NOVA = { id: 151, texto: 'Caso fictício', data: '2026-11-10', canal: 'Bacen', uf: 'RJ', sug: CAT };
Object.assign(process.env, { GEMINI_API_KEY: 'k', SUPABASE_URL: 'https://banco.teste', SUPABASE_SECRET_KEY: 'sb_secret_x' });
let n = 0;
async function chamar(fn, method, body, headers = {}) {
  const res = { setHeader() {}, end(b) { this.body = JSON.parse(b); } };
  await fn({ method, body, query: {}, headers: { host: 'site', 'x-forwarded-for': `ip${n++}`, ...headers } }, res);
  return res;
}

test('as três funções recusam outra origem, inclusive "null"', async () => {
  for (const [fn, method] of [[classify, 'POST'], [estado, 'GET'], [estado, 'PUT'], [agente, 'POST']])
    for (const origin of ['https://outro.site', 'null']) assert.equal((await chamar(fn, method, {}, { origin })).statusCode, 403);
});

test('as três funções limitam chamadas por IP', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json([]));
  for (const [fn, method, max] of [[classify, 'POST', 20], [estado, 'GET', 90], [agente, 'POST', 10]]) {
    let r;
    for (let i = 0; i <= max; i++) r = await chamar(fn, method, {}, { 'x-forwarded-for': 'mesmo' });
    assert.equal(r.statusCode, 429);
  }
});

test('texto fora do tamanho não chega ao Gemini', async t => {
  const f = t.mock.method(globalThis, 'fetch', async () => { throw new Error('não devia chamar'); });
  for (const texto of ['curto', 'x'.repeat(1501), undefined]) assert.equal((await chamar(classify, 'POST', { texto })).statusCode, 422);
  assert.equal((await chamar(agente, 'POST', { agente: 'vendas', pergunta: 'oi' })).statusCode, 422);
  assert.equal(f.mock.callCount(), 0);
});

test('CPF, e-mail e telefone não saem do servidor', async t => {
  let corpo;
  t.mock.method(globalThis, 'fetch', async (url, opt) => { corpo = opt.body; return Response.json({}, { status: 500 }); });
  const pii = ['123.456.789-09', '123 456 789 09', 'ana@exemplo.com', '(21) 98765-4321', '98765-4321', '21 9 8765-4321'];
  const texto = 'Salão da Ana, contatos: ' + pii.join(' ; ');
  for (const [fn, body] of [[classify, { texto }], [agente, { agente: 'layout', pergunta: texto }]]) {
    await chamar(fn, 'POST', body);
    for (const p of pii) assert.ok(!corpo.includes(p), p);
  }
  const salvo = sanitize({ extra: [{ ...NOVA, texto }] }).extra[0].texto;
  for (const p of pii) assert.ok(!salvo.includes(p), p);
});

test('gravação passa pela limpeza e recusa listas no lugar de texto', async t => {
  const banco = bancoFalso();
  t.mock.method(globalThis, 'fetch', banco.fetch);
  const r = await chamar(estado, 'PUT', { dados: { lixo: 1, extra: [NOVA, { ...NOVA, uf: ['RJ'] }, { ...NOVA, data: ['2026-11-10'] }] } });
  assert.equal(r.statusCode, 200);
  const salvo = banco.linha.dados;
  assert.equal(salvo.extra.length, 1);
  assert.equal(salvo.lixo, undefined);
});
