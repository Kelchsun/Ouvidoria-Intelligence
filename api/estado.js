// Persistência da demonstração no Supabase (Postgres).
// O navegador nunca fala com o banco: só esta função, com a chave secreta guardada na Vercel.
// Guarda validações, edições, histórico, parâmetros e manifestações novas numa linha da tabela ouv_estado.
// O painel envia só o que mudou; aqui as mudanças se juntam ao que outras abas já gravaram.
import { PRODUTOS, NATUREZAS, MOTIVOS, redact } from './classify.js';
import { send, fail, origemOk, limite } from './_http.js';

const ID = 'demo';
const MAX_BYTES = 900_000;
const MAX_LOG = 1000;
const MAX_EXTRA = 300;
const MAX_HIST = 100;
const MAX_ID = 999_999;
const BASE = 150; // ids da base fixa, que fica no index.html
const STATUS = ['Aguardando revisão', 'Classificada', 'Validada', 'Em análise'];
const CANAIS = ['Proconsumidor', 'Canais Internos', 'Bacen', 'Consumidor.gov'];

const leituras = limite(90), gravacoes = limite(90);
const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);

const num = (v, d) => (Number.isFinite(+v) ? Math.max(0, Math.min(100, Math.round(+v))) : d);
// O Postgres recusa em jsonb o caractere nulo e o emoji cortado ao meio, e a aba tentaria gravar para sempre.
const str = (v, max) => (typeof v === 'string' ? v.slice(0, max).replaceAll('\0', '').toWellFormed() : '');
const inteiro = v => (Number.isSafeInteger(v) && v >= 0 ? v : 0);
const lista = v => (Array.isArray(v) ? v : []);
const categorias = v => (isObj(v) && PRODUTOS.includes(v.produto) && NATUREZAS.includes(v.natureza) && MOTIVOS.includes(v.motivo)
  ? { produto: v.produto, natureza: v.natureza, motivo: v.motivo } : null);

function ajuste(o) {
  const out = {}, val = categorias(o.val), ai = categorias(o.ai);
  if (STATUS.includes(o.status)) out.status = o.status;
  if (val) out.val = val;
  if (ai) out.ai = { ...ai, conf: num(o.ai.conf, 0), amb: !!o.ai.amb, just: str(o.ai.just, 600), evid: lista(o.ai.evid).slice(0, 3).map(e => str(e, 160)), alt: str(o.ai.alt, 300), modelo: str(o.ai.modelo, 100), ms: inteiro(o.ai.ms), t: str(o.ai.t, 40) };
  if (Array.isArray(o.hist)) out.hist = o.hist.filter(isObj).slice(-MAX_HIST).map(h => ({ t: str(h.t, 40), a: str(h.a, 400) }));
  return out;
}

function novaManifestacao(r) {
  const sug = categorias(isObj(r) && r.sug);
  if (!sug || !(inteiro(r.id) > BASE && r.id <= MAX_ID) || typeof r.data !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.data) || !CANAIS.includes(r.canal) || typeof r.uf !== 'string' || !/^[A-Z]{2}$/.test(r.uf)) return [];
  return [{ id: r.id, texto: redact(str(r.texto, 1600)).text, data: r.data, canal: r.canal, uf: r.uf, origem: 'Não informada', tipo_origem: 'Não informada', municipio: 'Não informado', dificuldade: 'Não informada', sug, conf: num(r.conf, 0), amb: !!r.amb, just: str(r.just, 600), nova: true }];
}

// Qualquer visitante grava aqui: remonta os dados só com campos e valores conhecidos e descarta o resto.
export function sanitize(dados) {
  if (!isObj(dados)) throw fail('Formato inválido.', 400);
  const { ov = {}, log = [], cfg = {}, extra = [] } = dados;
  if (!isObj(ov) || !Array.isArray(log) || !isObj(cfg) || !Array.isArray(extra)) throw fail('Formato inválido.', 400);
  const out = {
    ov: Object.fromEntries(Object.entries(ov).filter(([id, o]) => /^[1-9]\d{0,5}$/.test(id) && isObj(o)).map(([id, o]) => [id, ajuste(o)])),
    log: log.filter(isObj).slice(0, MAX_LOG).map(l => ({ id: inteiro(l.id), t: str(l.t, 40), a: str(l.a, 400) })),
    cfg: { th: num(cfg.th, 70), ap: num(cfg.ap, 70) },
    extra: extra.slice(-MAX_EXTRA).flatMap(novaManifestacao),
  };
  if (Buffer.byteLength(JSON.stringify(out)) > MAX_BYTES) throw fail('Dados grandes demais. Use "Restaurar base inicial".', 413);
  return out;
}

const VAZIO = '{"ov":{},"log":[],"cfg":{"th":70,"ap":70},"extra":[]}'; // o que a versão antiga do painel envia ao restaurar
const TENTATIVAS = 20;
const texto = v => JSON.stringify(v);

// O histórico mostra o que cada lado viu. Decisão de pessoa que a aba não viu vale mais que resposta da IA.
function juntarCaso(atual, novo, id) {
  const vistos = (novo.hist || []).map(texto);
  let gravados = (atual?.hist || []).map(texto);
  // Nenhuma ação em comum num caso criado aqui: depois de restaurar, o número passou a ser de outro caso.
  if (id > BASE && gravados.length && !gravados.some(h => vistos.includes(h))) return atual;
  // Histórico cheio perde as ações mais antigas: elas não contam como "não vistas".
  if (vistos.length >= MAX_HIST) gravados = gravados.slice(Math.max(0, gravados.lastIndexOf(vistos[0])));
  const ineditos = (novo.hist || []).filter(h => !gravados.includes(texto(h)));
  if (gravados.every(h => vistos.includes(h))) return novo;
  if (!ineditos.length || (atual.status && !novo.status)) return atual;
  return { ...atual, ...novo, hist: [...atual.hist, ...ineditos] };
}

// Recebe os dois lados já limpos por sanitize. "trocas" diz que número novo ganhou um caso criado em duas abas ao mesmo tempo.
export function juntar(atual, m) {
  const conteudo = r => texto({ ...r, id: 0 }), trocas = {}, extra = [...atual.extra];
  const salvos = new Map(atual.extra.map(r => [conteudo(r), r.id])), maior = Math.max(BASE, ...atual.extra.map(r => r.id));
  const teto = maior + m.extra.length; // número muito à frente esgotaria a numeração
  let ultimo = Math.max(maior, ...m.extra.map(r => r.id).filter(id => id <= teto));
  for (const n of m.extra) {
    const dono = extra.find(r => r.id === n.id);
    if (!dono && n.id <= teto) { extra.push(n); continue; }
    if (dono && conteudo(dono) === conteudo(n)) continue;
    const jaGravado = salvos.get(conteudo(n)); // repetição de um envio cuja resposta se perdeu
    trocas[n.id] = jaGravado ?? ++ultimo;
    if (!jaGravado) extra.push({ ...n, id: ultimo });
  }
  extra.splice(0, extra.length - MAX_EXTRA);
  const existe = id => +id >= 1 && (+id <= BASE || extra.some(r => r.id === +id));
  const ov = { ...atual.ov };
  let conflito = Object.keys(trocas).length > 0;
  for (const [de, novo] of Object.entries(m.ov)) {
    const id = trocas[de] ?? de;
    ov[id] = juntarCaso(ov[id], novo, +id);
    if (!existe(id) || texto(ov[id]) !== texto(novo)) conflito = true;
  }
  const gravadas = new Set(atual.log.map(texto));
  const log = m.log.map(l => ({ ...l, id: trocas[l.id] ?? l.id })).filter(l => !gravadas.has(texto(l)));
  return { conflito, trocas, dados: { ov: Object.fromEntries(Object.entries(ov).filter(([id]) => existe(id))), log: [...log, ...atual.log], cfg: m.cfg || atual.cfg, extra } };
}

export function database(env = process.env, fetcher = fetch) {
  const base = env.SUPABASE_URL?.replace(/\/$/, '');
  const key = env.SUPABASE_SECRET_KEY;
  if (!base || !key) throw fail('Banco não configurado: cadastre SUPABASE_URL e SUPABASE_SECRET_KEY na Vercel.', 503);
  const headers = { apikey: key, 'content-type': 'application/json' };
  if (!key.startsWith('sb_')) headers.Authorization = 'Bearer ' + key; // chave antiga service_role (JWT)
  async function request(path, opt = {}) {
    let r;
    try {
      r = await fetcher(base + '/rest/v1/' + path, { ...opt, headers: { ...headers, ...opt.headers }, signal: AbortSignal.timeout(15_000), cache: 'no-store' });
    } catch { throw fail('Não foi possível conectar ao Supabase. Tente novamente.', 503); }
    const body = r.status === 204 ? null : await r.json().catch(() => null);
    if (!r.ok) {
      if (body?.code === '42P01' || body?.code === 'PGRST205') throw fail('Execute supabase/01-ouvidoria.sql no SQL Editor do Supabase.', 503);
      throw fail('O banco não concluiu a operação. Confira as variáveis e o SQL no Supabase.', 503);
    }
    return body;
  }
  return {
    async load() {
      const rows = await request(`ouv_estado?id=eq.${ID}&select=dados,atualizado_em`);
      return rows?.[0] || null;
    },
    // Só grava se ninguém gravou desde a leitura; se gravou, lê e junta de novo.
    async merge(m) {
      for (let i = 0; i < TENTATIVAS; i++) {
        const row = await this.load(), r = juntar(sanitize(row?.dados || {}), m), dados = sanitize(r.dados);
        // Sempre maior que o anterior, mesmo com relógios diferentes entre instâncias: é a versão da linha.
        const atualizado_em = new Date(Math.max(Date.now(), (Date.parse(row?.atualizado_em) || 0) + 1)).toISOString();
        const gravou = row
          ? await request(`ouv_estado?id=eq.${ID}&atualizado_em=eq.${encodeURIComponent(row.atualizado_em)}&select=id`, { method: 'PATCH', headers: { Prefer: 'return=representation' }, body: texto({ dados, atualizado_em }) })
          : await request('ouv_estado?on_conflict=id&select=id', { method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=representation' }, body: texto([{ id: ID, dados, atualizado_em }]) });
        if (gravou?.length) return { atualizado_em, ...(r.conflito && { dados, trocas: r.trocas }) };
        await new Promise(ok => setTimeout(ok, Math.random() * 100));
      }
      throw fail('Muitas gravações ao mesmo tempo. Tente novamente.', 503);
    },
    async save(dados) {
      const atualizado_em = new Date().toISOString();
      await request('ouv_estado?on_conflict=id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify([{ id: ID, dados, atualizado_em }]),
      });
      return { atualizado_em };
    },
  };
}

export default async function handler(req, res) {
  if (!origemOk(req)) return send(res, 403, { message: 'Origem não permitida.' });
  if ((req.method === 'GET' ? leituras : gravacoes)(req)) return send(res, 429, { message: 'Muitos acessos seguidos. Aguarde um minuto.' });
  try {
    const db = database();
    if (req.method === 'GET') {
      const row = await db.load();
      return send(res, 200, { dados: row?.dados ? sanitize(row.dados) : null, atualizado_em: row?.atualizado_em || null });
    }
    if (req.method === 'PUT') {
      const { mudancas, dados, restaurar } = req.body || {};
      if (restaurar === true || texto(dados) === VAZIO) return send(res, 200, await db.save(sanitize({})));
      // "dados" vem de aba aberta antes da atualização: traz tudo, então os parâmetros podem estar velhos e ficam de fora.
      const m = sanitize(mudancas ?? dados);
      return send(res, 200, await db.merge({ ...m, cfg: isObj(mudancas?.cfg) ? m.cfg : null }));
    }
    return send(res, 405, { message: 'Use GET ou PUT.' });
  } catch (e) {
    return send(res, e.status || 500, { message: e.status ? e.message : 'Erro inesperado no banco.' });
  }
}
