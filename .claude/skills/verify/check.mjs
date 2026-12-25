// Verificação de ponta a ponta. Uso e limites: SKILL.md nesta pasta.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const RAIZ = new URL('../../../', import.meta.url);
Object.assign(process.env, { GEMINI_API_KEY: 'teste', SUPABASE_URL: 'https://banco.teste', SUPABASE_SECRET_KEY: 'sb_secret_teste' });
delete process.env.GEMINI_MODEL;

// Serviços externos simulados.
let linha = null, geminiFora = false;
const enviados = [];
globalThis.fetch = async (url, opt = {}) => {
  url = String(url);
  if (url.startsWith('https://banco.teste/rest/v1/ouv_estado')) {
    if (opt.method !== 'POST') return Response.json(linha ? [linha] : []);
    [linha] = JSON.parse(opt.body);
    return new Response(null, { status: 204 });
  }
  if (url.startsWith('https://generativelanguage.googleapis.com/')) {
    enviados.push(opt.body);
    if (geminiFora) return Response.json({}, { status: 429 });
    const sugestao = { produto: 'RE', natureza: 'Apólice', motivo: 'Documento ou dados desatualizados', confianca: 55, ambiguo: true, justificativa: 'O texto cita endereço errado na apólice.', evidencias: ['endereço errado'], alternativa: 'Pode ser falha do aplicativo.' };
    return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(sugestao) }] } }] });
  }
  throw new Error('Chamada externa inesperada: ' + url);
};

const servidor = createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost');
  const api = pathname.match(/^\/api\/(classify|estado|agente)$/);
  if (api) {
    const partes = [];
    for await (const p of req) partes.push(p);
    req.query = Object.fromEntries(searchParams);
    req.body = partes.length ? JSON.parse(Buffer.concat(partes)) : undefined;
    return (await import(new URL(`api/${api[1]}.js`, RAIZ))).default(req, res);
  }
  if (pathname !== '/') { res.statusCode = 404; return res.end(); }
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(await readFile(new URL('index.html', RAIZ)));
});
await new Promise(ok => servidor.listen(0, '127.0.0.1', ok));
const site = `http://127.0.0.1:${servidor.address().port}`;

if (process.argv.includes('--servir')) console.log(`Painel com serviços simulados em ${site} (Ctrl+C encerra)`);
else {
  const { chromium } = createRequire(import.meta.url)('playwright');
  const fotos = await mkdtemp(join(tmpdir(), 'verify-ouvidoria-'));
  const navegador = await chromium.launch();
  try {
    const page = await navegador.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(8000);
    const erros = [];
    page.on('pageerror', e => erros.push(e.message));
    await page.route(u => u.origin !== site, r => r.abort()); // fontes externas
    const passo = async (nome, fn) => { await fn(); console.log('ok  ' + nome); };
    const menu = nome => page.locator('#nav button', { hasText: nome }).click();
    const caso = page.locator('.qi', { hasText: 'M-151' });

    await passo('painel abre e conecta ao banco', async () => {
      await page.goto(site);
      await menu('Configurações');
      await page.locator('#dbst', { hasText: 'Conectado' }).waitFor();
    });
    await passo('painel abre mesmo com o servidor de fontes travado', async () => {
      const p = await navegador.newPage();
      await p.route(u => u.origin !== site, () => {}); // nunca responde
      p.goto(site).catch(() => {});
      await p.locator('#main .c').first().waitFor({ timeout: 4000 });
      await p.close();
    });
    await passo('todas as páginas do menu abrem', async () => {
      const botoes = page.locator('#nav button');
      for (let i = 0; i < await botoes.count(); i++) {
        await botoes.nth(i).click();
        assert.ok((await page.locator('#main').innerText()).length > 100, `página ${i + 1} vazia`);
      }
    });
    await passo('manifestação nova é classificada sem dados pessoais e vai para revisão', async () => {
      await menu('Classificação Inteligente');
      await page.locator('[data-a="new"]').first().click();
      await page.fill('#nt', 'A apólice veio com endereço errado. CPF 123.456.789-09, ana@exemplo.com, (21) 98765-4321.');
      await page.locator('[data-a="newsub"]').click();
      await caso.waitFor();
      assert.match(await caso.innerText(), /Aguardando revisão/);
      for (const dado of ['123.456.789-09', 'ana@exemplo.com', '98765-4321']) {
        assert.ok(!enviados.at(-1).includes(dado), `${dado} foi enviado ao Gemini`);
        assert.ok(!(await page.locator('.quote').innerText()).includes(dado), `${dado} ficou na tela`);
      }
      await page.screenshot({ path: join(fotos, 'revisao.png') });
    });
    await passo('validação humana fica salva depois de recarregar', async () => {
      await page.locator('.rvw [data-a="val"]').click();
      await page.waitForResponse(r => r.url().endsWith('/api/estado') && r.request().method() === 'PUT' && r.ok());
      assert.ok(!JSON.stringify(linha).includes('ana@exemplo.com'), 'e-mail gravado no banco');
      await page.reload();
      await menu('Classificação Inteligente');
      await page.locator('.tabs button', { hasText: 'Todas' }).click();
      await caso.filter({ hasText: 'Validada' }).waitFor();
    });
    await passo('nada é gravado antes de os dados salvos chegarem', async () => {
      let soltar;
      const espera = new Promise(ok => { soltar = ok; });
      await page.route('**/api/estado', async r => { await espera; await r.continue(); });
      await page.reload();
      await menu('Classificação Inteligente');
      const antes = JSON.stringify(linha);
      await page.locator('.rvw [data-a="val"]').click();
      await page.locator('#toast', { hasText: 'Carregando os dados salvos' }).waitFor();
      soltar();
      await page.waitForFunction(() => BANCO.on === true);
      await page.unroute('**/api/estado');
      assert.equal(JSON.stringify(linha), antes);
    });
    await passo('editar um caso não leva as categorias para outro', async () => {
      const abrir = i => page.locator('.qi').nth(i).click();
      await abrir(0);
      await page.locator('.rvw [data-a="edit"]').click();
      await abrir(1);
      await page.locator('.rvw [data-a="val"]').waitFor();
      assert.equal(await page.locator('.rvw [data-a="save"]').count(), 0, 'o segundo caso abriu em edição');
    });
    await passo('resposta da IA não apaga a validação feita por uma pessoa', async () => {
      const id = await page.evaluate(async () => {
        const r = ALL.find(x => x.status === 'Aguardando revisão'), ia = aiOne(r.id, true);
        (st.ov[r.id] ??= {}).status = 'Validada'; // uma pessoa valida enquanto a IA responde
        await ia;
        return r.id;
      });
      assert.equal(await page.evaluate(i => st.ov[i].status, id), 'Validada');
    });
    await passo('cota esgotada do Gemini mostra aviso e não valida nada', async () => {
      geminiFora = true;
      await page.locator('.rvw [data-a="ai"]').click();
      await page.locator('#toast', { hasText: 'Cota do Gemini' }).waitFor();
      geminiFora = false;
    });
    await passo('dados hostis no banco aparecem como texto, em todas as telas', async () => {
      const x = `"><img src=x onerror="window.invadido=1">'`, cat = { produto: x, natureza: x, motivo: x };
      const dados = {
        ov: { 1: { status: x, val: cat, ai: { ...cat, conf: x, just: x, evid: [x], alt: x, modelo: x, t: x }, hist: [{ t: x, a: x }] } },
        log: [{ id: x, t: x, a: x }], cfg: { th: x, ap: x },
        extra: [{ id: 151, texto: x, data: '2026-11-01' + x, canal: x, uf: x, origem: x, tipo_origem: x, municipio: x, dificuldade: x, sug: cat, conf: x, just: x }],
      };
      // Entrega direto à página, sem a limpeza do servidor, para testar só a tela.
      await page.route('**/api/estado', r => r.fulfill({ json: { dados, atualizado_em: null } }));
      await page.reload();
      const botoes = page.locator('#nav button');
      for (let i = 0; i < await botoes.count(); i++) await botoes.nth(i).click();
      await menu('Classificação Inteligente');
      await page.locator('.tabs button', { hasText: 'Todas' }).click();
      for (const id of ['M-001', 'M-151']) await page.locator('.qi', { hasText: id }).click();
      await page.locator('[data-a="hist"]').click();
      await page.locator('.dr [data-a="cd"]').click();
      await menu('Manifestações');
      await page.locator('tr.cl[data-v="1"]').click();
      await page.locator('.dr').waitFor();
      assert.equal(await page.locator('img[src="x"]').count(), 0, 'HTML do banco virou elemento');
      assert.equal(await page.evaluate(() => window.invadido), undefined, 'script do banco executou');
      await page.unroute('**/api/estado');
    });
    await passo('celular (390 px) sem rolagem lateral', async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.reload();
      await page.locator('#mn').click();
      await menu('Classificação Inteligente');
      await page.locator('.rvw').waitFor();
      await page.screenshot({ path: join(fotos, 'celular.png') });
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a página rola para o lado');
    });
    assert.deepEqual(erros, [], 'erros de JavaScript na página');
    console.log('\nTudo certo. Capturas em ' + fotos);
  } finally {
    await navegador.close();
    servidor.close();
  }
}
