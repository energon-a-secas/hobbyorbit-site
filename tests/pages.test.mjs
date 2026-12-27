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

test('the Spanish page reads as Spanish', () => {
  // "y" becomes "e" before a word that starts with the sound i.
  assert.doesNotMatch(es, / y i(?!e)[a-zñ]/i, 'use "e" before a word starting with i');
  // Names of controls in the English-only app are marked as English for screen readers.
  assert.match(es, /<strong lang="en">Settings<\/strong>/);
  assert.match(es, /<strong lang="en">Download backup<\/strong>/);
  assert.match(es, /La app está en inglés por ahora/);
  // Only an install label confirmed against the vendor's Spanish documentation is quoted.
  assert.doesNotMatch(es, /Agregar a inicio/);
  assert.equal(count(es, /\u2014/g), 0);
});
