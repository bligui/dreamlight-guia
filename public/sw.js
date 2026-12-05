// Service worker do Guia do Vale: deixa o site funcionando sem internet.
// Páginas: tenta a rede primeiro e guarda uma cópia; sem rede, usa a cópia.
// Imagens, CSS e JS: usa a cópia na hora e atualiza em segundo plano.
const VERSAO = 'guia-v1';
const BASE = '/dreamlight-guia/';
const ESSENCIAIS = ['', 'receitas/', 'receitas/cozinhar/', 'receitas/ranking/', 'itens/', 'bichinhos/', 'personagens/', 'lista-de-compras/', 'meu-vale/', 'offline/'].map((p) => BASE + p);

self.addEventListener('install', (ev) => {
  ev.waitUntil(caches.open(VERSAO).then((c) => c.addAll(ESSENCIAIS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (ev) => {
  ev.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSAO).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (ev) => {
  const req = ev.request;
  const u = new URL(req.url);
  if (req.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(BASE)) return;

  if (req.mode === 'navigate') {
    ev.respondWith(
      fetch(req).then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
        return r;
      }).catch(async () => (await caches.match(req)) || (await caches.match(BASE + 'offline/')))
    );
    return;
  }

  ev.respondWith(
    caches.match(req).then((guardada) => {
      const rede = fetch(req).then((r) => {
        if (r.ok) { const copia = r.clone(); caches.open(VERSAO).then((c) => c.put(req, copia)); }
        return r;
      }).catch(() => guardada);
      return guardada || rede;
    })
  );
});
