import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const en = read('about/index.html');
const es = read('es/index.html');
const count = (html, pattern) => (html.match(pattern) || []).length;

test('the Spanish About page mirrors the English one', () => {
  for (const pattern of [/<section /g, /<details/g, /<summary>/g, /<li><strong>/g, /<h2 /g]) {
    assert.equal(count(es, pattern), count(en, pattern), `${pattern} differs between /about/ and /es/`);
  }
  const ids = (html) => [...html.matchAll(/<section id="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(ids(es), ids(en));
  assert.match(es, /<html lang="es">/);
  assert.match(en, /<html lang="en">/);
});

test('each About page names both languages and links to the other', () => {
  for (const html of [en, es]) {
    assert.match(html, /<link rel="alternate" hreflang="en" href="https:\/\/hobbyorbit\.neorgon\.com\/about\/">/);
    assert.match(html, /<link rel="alternate" hreflang="es" href="https:\/\/hobbyorbit\.neorgon\.com\/es\/">/);
  }
  assert.match(en, /<a href="\.\.\/es\/" hreflang="es" lang="es">Español<\/a>/);
  assert.match(es, /<a href="\.\.\/about\/" hreflang="en" lang="en">English<\/a>/);
  assert.match(es, /<link rel="canonical" href="https:\/\/hobbyorbit\.neorgon\.com\/es\/">/);
  const sitemap = read('sitemap.xml');
  assert.ok(sitemap.includes('https://hobbyorbit.neorgon.com/es/') && sitemap.includes('https://hobbyorbit.neorgon.com/about/'));
});

/**
 * Spanish swaps "y" for "e" before a word that starts with the sound /i/, and
 * "o" for "u" before the sound /o/. It follows the sound, not the letter:
 * iPhone and iPad start with /ai/ and keep "y"; "hie" and "ie" are a glide and
 * keep "y" too. Returns the offending phrases.
 */
function conjunctionSlips(text) {
  const slips = [];
  const plain = text.replace(/<[^>]+>/g, ' ');
  for (const [phrase, word] of plain.matchAll(/(?<![\p{L}])y\s+([hH]?[iIíÍ][\p{L}]*)/gu)) {
    const brand = /^i[A-Z]/.test(word);           // iPhone, iPad, iOS: /ai/
    const glide = /^h?ie/i.test(word);            // hierro, hielo: /je/
    if (!brand && !glide) slips.push(phrase);
  }
  for (const [phrase] of plain.matchAll(/(?<![\p{L}])e\s+i[A-Z][\p{L}]*/gu)) slips.push(phrase); // "e iPhone" is the overcorrection
  for (const [phrase] of plain.matchAll(/(?<![\p{L}])o\s+[hH]?[oOóÓ][\p{L}]*/gu)) slips.push(phrase);
  return slips;
}

test('the conjunction check follows the sound, not the letter', () => {
  assert.deepEqual(conjunctionSlips('padres y hijos'), ['y hijos']);
  assert.deepEqual(conjunctionSlips('Francia y Italia'), ['y Italia']);
  assert.deepEqual(conjunctionSlips('agua y índices'), ['y índices']);
  assert.deepEqual(conjunctionSlips('siete o ocho'), ['o ocho']);
  assert.deepEqual(conjunctionSlips('Linux e iPhone e iPad'), ['e iPhone', 'e iPad']);
  assert.deepEqual(conjunctionSlips('Linux y iPhone y iPad, y iOS'), []);
  assert.deepEqual(conjunctionSlips('madera y hierro, nieve y hielo'), []);
  assert.deepEqual(conjunctionSlips('padres e hijos, siete u ocho, hoy iremos'), []);
});

test('the Spanish page reads as Spanish', () => {
  assert.deepEqual(conjunctionSlips(es), []);
  // Names of controls in the English-only app are marked as English for screen readers.
  assert.match(es, /<strong lang="en">Settings<\/strong>/);
  assert.match(es, /<strong lang="en">Download backup<\/strong>/);
  assert.match(es, /La app está en inglés por ahora/);
  assert.match(es, /<meta property="og:locale" content="es_LA">/);
  assert.equal(count(es, /\u2014/g), 0);
});

test('a link from the Spanish page to an English page says so', () => {
  const links = [...es.matchAll(/<a\b([^>]*)>(.*?)<\/a>(?=(.{0,24}))/gs)].filter(([, attrs]) => /hreflang="en"/.test(attrs));
  assert.ok(links.length >= 4, 'the Kurukuru links and the language switch');
  for (const [whole, attrs, text, after] of links) {
    const named = /lang="en"/.test(attrs.replace(/hreflang="en"/, ''))   // the "English" switch speaks for itself
      || /inglés/.test(text) || /aria-label="[^"]*inglés[^"]*"/.test(attrs) || /^\s*\((?:página )?en inglés\)/.test(after);
    assert.ok(named, `this link does not say it leads to an English page: ${whole.slice(0, 90)}`);
  }
  // A label that replaces the visible text still starts with it.
  for (const [, label, text] of es.matchAll(/<a\b[^>]*aria-label="([^"]+)"[^>]*>([^<]+)<\/a>/g)) assert.ok(label.startsWith(text), `${label} / ${text}`);
  assert.doesNotMatch(es, /aria-label="[^"]*\b(?:home|pages)\b/i, 'labels on the Spanish page are in Spanish');
});

test('both pages offer the same ways out', () => {
  const footer = (html) => html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
  const targets = (html, own) => [...footer(html).matchAll(/<a href="([^"]+)"/g)].map(match => match[1]).filter(href => href !== own).sort();
  assert.deepEqual(targets(es, '../about/'), targets(en, '../es/'));
});
