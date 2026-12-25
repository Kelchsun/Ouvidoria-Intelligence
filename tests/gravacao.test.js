import test from 'node:test';
import assert from 'node:assert/strict';
import estado from '../api/estado.js';
import { bancoFalso } from './banco-falso.js';

Object.assign(process.env, { SUPABASE_URL: 'https://banco.teste', SUPABASE_SECRET_KEY: 'sb_secret_x' });
const CAT = { produto: 'Auto', natureza: 'Sinistro', motivo: 'Indenização divergente' };
const caso = (id, texto) => ({ id, texto, data: '2026-11-10', canal: 'Bacen', uf: 'RJ', sug: CAT });
const h = (...a) => a.map(x => ({ t: '10:00', a: x }));
const linha = dados => ({ id: 'demo', dados: { ov: {}, log: [], cfg: { th: 80, ap: 80 }, extra: [], ...dados }, atualizado_em: '2026-12-25T10:11:12.123456+00:00' });
let n = 0;
function preparar(t, l) {
  const banco = bancoFalso(l);
  t.mock.method(globalThis, 'fetch', banco.fetch);
  const put = async body => {
    const res = { setHeader() {}, end(b) { this.body = JSON.parse(b); } };
    await estado({ method: 'PUT', body, headers: { host: 'site', 'x-forwarded-for': `g${n++}` } }, res);
    assert.equal(res.statusCode, 200, res.body.message);
    return res.body;
  };
  return { banco, put };
}
const validado = (id, nome = 'Validada') => ({ ov: { [id]: { status: 'Validada', val: CAT, hist: h(nome) } }, log: [{ id, t: '10:00', a: nome }] });

for (const [nome, l] of [['com linha', linha({})], ['tabela vazia', null]])
  test(`10 gravações simultâneas ficam todas salvas (${nome})`, async t => {
    const { banco, put } = preparar(t, l);
    await Promise.all(Array.from({ length: 10 }, (_, i) => put({ mudancas: validado(i + 1) })));
    assert.equal(Object.keys(banco.linha.dados.ov).length, 10);
    assert.equal(banco.linha.dados.log.length, 10);
    assert.ok(banco.perdidas > 0, 'o teste não chegou a disputar a linha');
    assert.equal(banco.linha.dados.cfg.ap, l ? 80 : 70);
  });

test('10 casos criados ao mesmo tempo ganham números diferentes e levam sua classificação', async t => {
  const { banco, put } = preparar(t, linha({}));
  await Promise.all(Array.from({ length: 10 }, (_, i) => put({ mudancas: { extra: [caso(151, 'Caso ' + i)], ov: { 151: { hist: h('Criado ' + i) } }, log: [{ id: 151, t: '10:00', a: 'Criado ' + i }] } })));
  const { extra, ov, log } = banco.linha.dados;
  assert.equal(new Set(extra.map(r => r.id)).size, 10);
  for (const r of extra) {
    const i = r.texto.slice(5);
    assert.equal(ov[r.id].hist[0].a, 'Criado ' + i);
    assert.equal(log.find(l => l.a === 'Criado ' + i).id, r.id);
  }
});

test('reenvio de uma gravação cuja resposta se perdeu não duplica nada', async t => {
  const { banco, put } = preparar(t, linha({ extra: [caso(151, 'De outra aba')] }));
  const m = { mudancas: { extra: [caso(151, 'Meu')], ov: { 151: { hist: h('Criado') } }, log: [{ id: 151, t: '10:00', a: 'Criado' }] } };
  assert.deepEqual((await put(m)).trocas, { 151: 152 });
  assert.deepEqual((await put(m)).trocas, { 151: 152 });
  assert.equal(banco.linha.dados.extra.length, 2);
  assert.equal(banco.linha.dados.log.length, 1);
});

test('resposta da IA não apaga decisão de pessoa feita em outra aba, mas vale quando a pessoa pediu de novo', async t => {
  const { banco, put } = preparar(t, linha(validado(5)));
  const ia = hist => ({ mudancas: { ov: { 5: { ai: { ...CAT, conf: 90 }, hist } } } });
  const r = await put(ia(h('Gemini')));
  assert.equal(banco.linha.dados.ov[5].status, 'Validada');
  assert.equal(r.dados.ov[5].status, 'Validada'); // a aba recebe o que ficou salvo
  assert.equal((await put(ia(h('Validada', 'Gemini')))).dados, undefined);
  assert.equal(banco.linha.dados.ov[5].status, undefined);
});

test('duas pessoas no mesmo caso: vale a última e o histórico guarda as duas', async t => {
  const { banco, put } = preparar(t, linha(validado(5)));
  await put({ mudancas: { ov: { 5: { status: 'Em análise', hist: h('Encaminhada') } } } });
  assert.equal(banco.linha.dados.ov[5].status, 'Em análise');
  assert.deepEqual(banco.linha.dados.ov[5].hist.map(x => x.a), ['Validada', 'Encaminhada']);
});

test('aba com a versão antiga (estado inteiro) não apaga nem volta atrás o que outros gravaram', async t => {
  const { banco, put } = preparar(t, linha({
    ov: { 1: { status: 'Em análise', hist: h('Validada', 'Encaminhada') }, 2: { status: 'Validada', hist: h('Validada') } },
    log: [{ id: 2, t: '10:00', a: 'Validada' }], extra: [caso(151, 'De outra aba')],
  }));
  await put({ dados: { ov: { 1: { status: 'Validada', hist: h('Validada') }, 3: { status: 'Validada', hist: h('Nova') } }, log: [{ id: 3, t: '10:00', a: 'Nova' }], cfg: { th: 70, ap: 70 }, extra: [] } });
  const d = banco.linha.dados;
  assert.equal(d.ov[1].status, 'Em análise');
  assert.deepEqual(Object.keys(d.ov), ['1', '2', '3']);
  assert.equal(d.log.length, 2);
  assert.equal(d.extra.length, 1);
  assert.equal(d.cfg.ap, 80);
});

test('restaurar limpa tudo, na versão nova e na antiga', async t => {
  for (const body of [{ restaurar: true }, { dados: { ov: {}, log: [], cfg: { th: 70, ap: 70 }, extra: [] } }]) {
    const { banco, put } = preparar(t, linha({ ...validado(1), extra: [caso(151, 'x')] }));
    await put(body);
    assert.deepEqual(banco.linha.dados, { ov: {}, log: [], cfg: { th: 70, ap: 70 }, extra: [] });
    t.mock.restoreAll();
  }
});

test('mudança em caso que não existe mais (demonstração restaurada) não deixa resto no banco', async t => {
  const { banco, put } = preparar(t, linha({}));
  const r = await put({ mudancas: { ov: { 160: { status: 'Validada', hist: h('Validada') } } } });
  assert.deepEqual(banco.linha.dados.ov, {});
  assert.ok(r.dados);
});

test('mudanças passam pela mesma limpeza: texto sem telefone, valores fora da lista descartados', async t => {
  const { banco, put } = preparar(t, linha({}));
  await put({ mudancas: { extra: [caso(151, 'Ligue (21) 98765-4321')], ov: { 1: { status: '<img>', hist: h('x') } }, lixo: 1 } });
  const s = JSON.stringify(banco.linha.dados);
  assert.ok(!s.includes('98765') && !s.includes('<img') && !s.includes('lixo'));
});
