// Imita o que o painel usa do PostgREST em ouv_estado: filtro, conflito e linhas devolvidas.
// Usado pelos testes e pela verificação do navegador.
const espera = () => new Promise(ok => setTimeout(ok, Math.random() * 4));
// O jsonb do Postgres não guarda a ordem das chaves.
const jsonb = v => (Array.isArray(v) ? v.map(jsonb) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, jsonb(v[k])])) : v);

export function bancoFalso(linha = null) {
  const banco = { linha, perdidas: 0 };
  const grava = l => { banco.linha = { ...banco.linha, ...jsonb(l), atualizado_em: l.atualizado_em.replace('Z', '+00:00') }; };
  banco.fetch = async (url, { method = 'GET', headers = {}, body } = {}) => {
    const q = new URL(url).searchParams, prefer = headers.Prefer || '';
    await espera();
    const resposta = (() => {
      if (method === 'GET') return Response.json(banco.linha ? [structuredClone(banco.linha)] : []);
      if (method === 'PATCH') {
        const quando = q.get('atualizado_em')?.replace(/^eq\./, ''); // "+" sem codificar chega como espaço
        if (q.get('id') !== 'eq.demo' || !/[+Z]/.test(quando)) return Response.json({ code: '22007' }, { status: 400 });
        if (banco.linha?.atualizado_em !== quando) { banco.perdidas++; return Response.json([]); }
        grava(JSON.parse(body));
      } else {
        if (banco.linha && prefer.includes('ignore-duplicates')) { banco.perdidas++; return Response.json([]); }
        grava(JSON.parse(body)[0]);
      }
      return prefer.includes('return=representation') ? Response.json([{ id: 'demo' }]) : new Response(null, { status: 204 });
    })();
    await espera();
    return resposta;
  };
  return banco;
}
