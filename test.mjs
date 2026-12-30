// Prove senza rete: node test.mjs
import assert from 'node:assert/strict';
import { parseFeed, decodeEntities, xText, facebookText, telegramText, freshPreviewUrl, oauthHeader } from './autopost.mjs';

assert.equal(decodeEntities('Bell&#8217;Italia &amp; co'), 'Bell’Italia & co');

const xml = `<rss><channel><item>
<title>Bell&#8217;Italia con Agenda 2027</title><link>https://tuttoinedicola.it/a/</link>
<pubDate>Sat, 31 Oct 2026 07:32:00 +0000</pubDate>
<category><![CDATA[Omaggi in Edicola]]></category><category><![CDATA[Bell'Italia]]></category>
<guid isPermaLink="false">https://tuttoinedicola.it/?p=2142</guid>
<description><![CDATA[<p>È già in edicola l&#8217;Agenda [&#8230;]</p><p>L'articolo <a href="x">y</a></p>]]></description>
</item></channel></rss>`;
const [it] = parseFeed(xml);
assert.equal(it.title, 'Bell’Italia con Agenda 2027');
assert.equal(it.excerpt, 'È già in edicola l’Agenda');
assert.deepEqual(it.categories, ['Omaggi in Edicola', "Bell'Italia"]);
assert.equal(xText(it), 'Bell’Italia con Agenda 2027\n\nhttps://tuttoinedicola.it/a/');
assert.equal(facebookText(it), 'Bell’Italia con Agenda 2027');
assert.equal(telegramText(it), 'Bell’Italia con Agenda 2027\n\nhttps://tuttoinedicola.it/a/');
const long = { ...it, title: 'Titolo '.repeat(60) };
assert.ok(xText(long).replace(long.link, 'x'.repeat(23)).length <= 280);

assert.equal(freshPreviewUrl('https://x.it/a/', 5), 'https://x.it/a/?tgpreview=5');
assert.equal(freshPreviewUrl('https://x.it/?p=1', 5), 'https://x.it/?p=1&tgpreview=5');

// Esempio ufficiale della documentazione X/Twitter (firma OAuth 1.0a)
const h = oauthHeader('POST', 'https://api.twitter.com/1.1/statuses/update.json',
  { include_entities: 'true', status: 'Hello Ladies + Gentlemen, a signed OAuth request!' },
  { consumerKey: 'xvz1evFS4wEEPTGEFPHBog', consumerSecret: 'kAcSOqF21Fu85e7zjz7ZN2U4ZRhfV3WpwPAoE3Z7kBw',
    token: '370773112-GmHxMAgYyLbNEtIKZeRNFsMKPR9EyMZeS9weJAEb', tokenSecret: 'LswwdoUaIvS8ltyTt5jkRh4J50vUPVVHtR2YPi5kE' },
  'kYjzVBB8Y0ZFabxSWbWovY3uYSQ2pTgmZeNu2VS4cg', 1318622958);
assert.ok(h.includes('oauth_signature="hCtSmYh%2BiHYCEqBWrE7C7hYmtUk%3D"'), h);
console.log('Tutte le prove sono passate ✅');

// ---------- Prove sulla logica che decide cosa pubblicare ----------
import { needsPost, findRecentFacebookPost, loadSecrets } from './autopost.mjs';
const MIN = 60e3, ORA = 3600e3, T0 = Date.parse('2026-12-01T10:00:00Z');
const iso = (ms) => new Date(ms).toISOString();
assert.equal(needsPost(undefined, T0, 'facebook'), true, 'articolo mai visto: si pubblica');
assert.equal(needsPost({ facebook: iso(T0 + MIN) }, T0, 'facebook'), false, 'già pubblicato: no');
assert.equal(needsPost({ facebook: iso(T0 - 3 * MIN) }, T0, 'facebook'), false, 'uscito 3 minuti prima della sua data: non è un doppione');
assert.equal(needsPost({ facebook: iso(T0 + MIN) }, T0 + ORA, 'facebook'), true, 'ri-datato un\'ora dopo: si ripubblica');
assert.equal(needsPost({ facebook: iso(T0 + MIN) }, T0 + 5 * MIN, 'facebook'), false, 'ri-datato di soli 5 minuti: no');
assert.equal(needsPost({ facebook: iso(T0 + MIN) }, T0, 'telegram'), true, 'pubblicato su Facebook ma non su Telegram: Telegram sì');
assert.equal(needsPost({ seeded: iso(T0 + ORA) }, T0, 'facebook'), false, 'visto al primo avvio e non ri-datato: no');
assert.equal(needsPost({ seeded: iso(T0) }, T0 + 2 * ORA, 'facebook'), true, 'visto al primo avvio ma ri-datato dopo: sì');
assert.equal(needsPost({ facebook: 'data-rovinata' }, T0, 'facebook'), false, 'data illeggibile: meglio non duplicare');

// ---------- Facebook: se la risposta è persa, riconosce il post già uscito ----------
process.env.SECRETS_JSON = '';
const sec0 = { SF_FB_PAGE_ID: '1', SF_FB_PAGE_TOKEN: 'tok-prova-lungo' };
Object.assign(process.env, sec0);
loadSecrets('SF');
const adesso = iso(Date.now() - 2 * MIN), vecchio = iso(Date.now() - 3 * ORA);
const finto = (data) => async () => ({ json: async () => ({ data }) });
assert.equal(await findRecentFacebookPost('https://www.sito.it/a/b/', finto([{ id: 'X1', link: 'https://sito.it/a/b', created_time: adesso }])), 'X1');
assert.equal(await findRecentFacebookPost('https://www.sito.it/a/b/', finto([{ id: 'X2', link: 'https://sito.it/a/b', created_time: vecchio }])), null, 'post vecchio: non conta');
assert.equal(await findRecentFacebookPost('https://www.sito.it/a/b/', finto([{ id: 'X3', link: 'https://sito.it/altro', created_time: adesso }])), null, 'altro link: non conta');
assert.equal(await findRecentFacebookPost('https://www.sito.it/a/b/', async () => { throw new Error('rete'); }), null, 'controllo non riuscito: si ritenterà');

// ---------- Registro rovinato / mancante (programma intero, con un finto sito) ----------
import { createServer } from 'node:http';
import { spawnSync, spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
const feedXml = `<rss><channel><item><title>Articolo nuovo</title><link>https://sito.test/nuovo/</link><pubDate>${new Date().toUTCString()}</pubDate><guid>https://sito.test/?p=1</guid><description><![CDATA[<p>x</p>]]></description></item></channel></rss>`;
const srv = createServer((q, r) => { r.setHeader('content-type', 'application/xml'); r.end(feedXml); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const porta = srv.address().port;
const avvia = (dir) => new Promise((ok) => {
  const f = spawn(process.execPath, ['autopost.mjs', '--site=tie'], {
    env: { ...process.env, STATE_DIR: dir, FEED_URL: `http://127.0.0.1:${porta}/feed`, NODE_NO_WARNINGS: '1',
      SECRETS_JSON: JSON.stringify({ TIE_TG_BOT_TOKEN: '1:finto-token-lungo', TIE_TG_CHAT_ID: '@finto' }), SF_FB_PAGE_ID: '', SF_FB_PAGE_TOKEN: '' } });
  let out = ''; f.stdout.on('data', (d) => (out += d)); f.stderr.on('data', (d) => (out += d));
  f.on('close', (code) => ok({ code, out }));
});
{
  const dir = mkdtempSync(path.join(tmpdir(), 'reg-'));
  writeFileSync(path.join(dir, 'tie.json'), '{"posted": {"https://sito.test/?p=0": {"faceb');   // file troncato
  const r = await avvia(dir);
  assert.equal(r.code, 1, 'registro rovinato: errore');
  assert.match(r.out, /illeggibile/);
  assert.equal(readFileSync(path.join(dir, 'tie.json'), 'utf8'), '{"posted": {"https://sito.test/?p=0": {"faceb', 'il file rovinato non viene riscritto né "azzerato"');
  assert.ok(!readdirSync(dir).some((n) => n.endsWith('.tmp')), 'nessun file temporaneo lasciato');
}
{
  const dir = mkdtempSync(path.join(tmpdir(), 'reg-'));
  const r = await avvia(dir);                      // file mancante = primo avvio
  assert.match(r.out, /Primo avvio/);
  const st = JSON.parse(readFileSync(path.join(dir, 'tie.json'), 'utf8'));
  assert.ok(st.posted['https://sito.test/?p=1'].seeded, 'primo avvio: gli articoli esistenti sono segnati come già visti');
}
srv.close();
console.log('Prove sulla logica di pubblicazione e sul registro passate ✅');

// ---------- Pubblicazione su Facebook, con risposte finte ----------
import { postFacebook } from './autopost.mjs';
{
  const realFetch = globalThis.fetch;
  const link = 'https://sito.test/articolo/';
  const articolo = { title: 'Titolo di prova', link };
  const risposta = (obj, ok = true, status = 200) => ({ ok, status, json: async () => obj });
  const scenario = (feedRisposta, postsNellaPagina) => {
    const chiamate = [];
    globalThis.fetch = async (url, opt = {}) => {
      const u = String(url); chiamate.push((opt.method || 'GET') + ' ' + u.split('?')[0].replace('https://graph.facebook.com/v21.0', ''));
      if (u.includes('fields=access_token')) return risposta({ access_token: 'tok-pagina-lungo' });
      if (u.endsWith('/v21.0/') && opt.method === 'POST') return risposta({ image: [{ url: 'img' }] });                  // scrape anteprima
      if (u.includes('/posts?')) return risposta({ data: postsNellaPagina });
      if (u.includes('/feed')) { if (feedRisposta instanceof Error) throw feedRisposta; return feedRisposta(); }
      throw new Error('chiamata inattesa: ' + u);
    };
    return chiamate;
  };
  const pronto = () => { Object.assign(process.env, { SF_FB_PAGE_ID: '99', SF_FB_PAGE_TOKEN: 'tok-utente-di-sistema' }); loadSecrets('SF'); };
  const ora = iso(Date.now() - MIN);

  pronto();
  let c = scenario(() => risposta({ id: '99_1' }), []);
  assert.equal(await postFacebook(articolo), '99_1', 'caso normale: pubblica e restituisce l\'id');
  assert.ok(c.some((x) => x.startsWith('POST /99/feed')), 'ha chiamato la pubblicazione');

  c = scenario(new Error('connessione caduta'), [{ id: '99_7', link: 'https://sito.test/articolo', created_time: ora }]);
  assert.equal(await postFacebook(articolo), '99_7', 'risposta persa ma post già uscito: non ripete');

  c = scenario(new Error('connessione caduta'), []);
  await assert.rejects(postFacebook(articolo), /connessione caduta/, 'risposta persa e post non trovato: errore (si riproverà)');

  c = scenario(() => risposta({ error: { message: 'Temporaneo', code: 2, is_transient: true } }, false, 500), [{ id: '99_8', link, created_time: ora }]);
  assert.equal(await postFacebook(articolo), '99_8', 'errore temporaneo ma post già uscito: non ripete');

  c = scenario(() => risposta({ error: { message: 'Token scaduto', code: 190 } }, false, 400), [{ id: '99_9', link, created_time: ora }]);
  await assert.rejects(postFacebook(articolo), (e) => e.info?.http === 400 && e.info?.error?.code === 190, 'errore vero (token): non cerca doppioni e segnala');
  assert.ok(!c.some((x) => x.includes('/posts')), 'con un errore vero non va a cercare i post');
  globalThis.fetch = realFetch;
}
console.log('Prove sulla pubblicazione Facebook passate ✅');
