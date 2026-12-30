import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8');
const pages = new Map([
  ['/', 'Create a room'],
  ['/how-to-play', 'Property sets'],
  ['/rent-calculator', 'How much rent can I charge?'],
  ['/two-player', 'When should you bank a card?'],
  ['/just-say-no', 'What happens to Double The Rent?'],
]);

test('the sitemap lists every public page once and excludes rooms', () => {
  const routing = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.equal(routing.cleanUrls, true);
  assert.equal(routing.trailingSlash, false);
  const urls = [...read('sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => m[1]);
  assert.deepEqual(urls.sort(), [...pages.keys()].map(path => 'https://mdeal.online' + path).sort());
  assert.match(read('robots.txt'), /Sitemap: https:\/\/mdeal.online\/sitemap.xml/);
});

test('public pages have unique search metadata, readable content and working links before JS', () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const [path, text] of pages) {
    const html = read((path === '/' ? 'index' : path.slice(1)) + '.html');
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    titles.add(title);
    descriptions.add(html.match(/<meta name="description" content="([^"]+)"/)[1]);
    assert.ok(html.includes(`<link rel="canonical" href="https://mdeal.online${path}"`));
    assert.ok(html.includes(`<meta property="og:title" content="${title}"`));
    assert.doesNotMatch(html, /noindex/);
    const head = html.split('</head>')[0];
    assert.equal(/<meta name="google-site-verification" content="[^"]+"/.test(head), path === '/');
    const body = html.split('<noscript>')[0].split('<body>')[1];
    assert.equal(body.match(/<h1>/g)?.length, 1);
    assert.ok(body.includes(text), path);
    if (path === '/') {
      assert.match(body, /id="play"/);
      assert.match(body, /href="\/rent-calculator"/);
    } else {
      assert.match(body, /href="\/#play"/);
    }
    for (const [, href] of body.matchAll(/<a\b[^>]*\shref="(\/[^"]*)"/g)) {
      assert.ok(pages.has(href.split('#')[0]), href);
    }
  }
  assert.equal(titles.size, pages.size);
  assert.equal(descriptions.size, pages.size);
});

test('invitation pages start empty and are excluded from search', () => {
  const invite = read('invite.html');
  assert.match(invite, /<meta name="robots" content="noindex"/);
  assert.match(invite, /<div id="root"><\/div>/);
  assert.doesNotMatch(invite, /rel="canonical"/);
});
