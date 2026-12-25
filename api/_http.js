// Comum às funções da API: resposta JSON, erro com status, origem e limite por IP.
export const send = (res, status, body) => {
  res.statusCode = status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(body));
};
export const fail = (message, status) => Object.assign(new Error(message), { status });

// "Origin: null" (iframe isolado, arquivo local) não é URL e também é recusada.
export const origemOk = (req, ...outras) => !req.headers.origin || [req.headers.host, ...outras].includes(URL.parse(req.headers.origin)?.host);

// Limite simples por IP (melhor esforço; a instância pode reiniciar).
export function limite(max) {
  const hits = new Map();
  return req => {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'local';
    const now = Date.now(), win = (hits.get(ip) || []).filter(t => now - t < 60_000);
    win.push(now); hits.set(ip, win);
    if (hits.size > 5000) hits.clear();
    return win.length > max;
  };
}
