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
 * "o" for "u" before the sound /o/. It follows the sound, not the letter.
 * Returns the offending phrases.
 *
 * What it reads: the page's prose and the attributes a person hears or sees
 * (content, aria-label, title, alt). Scripts and styles are left out.
 *
 * What it does not flag, on purpose:
 * - i before another vowel ("y hierro", "y ion", "y hiato"): a glide, or a word
 *   where both forms are accepted;
 * - i-then-capital brand names ("y iPhone", "y iOS"), said /ai/.
 *
 * What it cannot know (limits, not rules): a lowercase English word said /ai/
 * ("y ice") is flagged; a capital "Y" or "O" opening a sentence is not looked
 * at; numbers are caught only as digits that read "ocho..." or "once".
 * Also not seen: a word behind punctuation ("y «Italia»", "y (incluso)"),
 * single-quoted attributes, and HTML entities. Elements are joined by a space,
 * so a "y" ending one element before an i-word opening the next is flagged,
 * and a comment holding ">" leaks into the prose. "title" also matches
 * "data-title", and "content" takes in every meta tag, not only descriptions.
 */
function conjunctionSlips(html) {
  const spoken = [...html.matchAll(/\b(?:content|aria-label|title|alt)="([^"]*)"/g)].map(match => match[1]).join(' . ');
  const prose = html.replace(/<(script|style)\b[^>]*>.*?<\/\1>/gs, ' ').replace(/<[^>]+>/g, ' ');
  const text = `${prose} . ${spoken}`;
  const slips = [];
  for (const [phrase, word] of text.matchAll(/(?<![\p{L}\d])y\s+([hH]?[iIíÍ][\p{L}]*)/gu)) {
    const brand = /^i[A-Z]/.test(word);
    const beforeVowel = /^h?i[aeouáéóú]/i.test(word);
    if (!brand && !beforeVowel) slips.push(phrase);
  }
  for (const [phrase] of text.matchAll(/(?<![\p{L}\d])e\s+i[A-Z][\p{L}]*/gu)) slips.push(phrase); // "e iPhone" is the overcorrection
  for (const [phrase] of text.matchAll(/(?<![\p{L}\d])o\s+(?:[hH]?[oOóÓ][\p{L}]*|8\d*|11(?!\d))/gu)) slips.push(phrase);
  return slips;
}

test('the conjunction check follows the sound, not the letter', () => {
  assert.deepEqual(conjunctionSlips('padres y hijos'), ['y hijos']);
  assert.deepEqual(conjunctionSlips('Francia y Italia'), ['y Italia']);
  assert.deepEqual(conjunctionSlips('agua y índices'), ['y índices']);
  assert.deepEqual(conjunctionSlips('siete o ocho'), ['o ocho']);
  assert.deepEqual(conjunctionSlips('ayer o hoy, minutos o horas'), ['o hoy', 'o horas']);
  assert.deepEqual(conjunctionSlips('Linux e iPhone e iPad'), ['e iPhone', 'e iPad']);
  assert.deepEqual(conjunctionSlips('Linux y iPhone y iPad, y iOS'), []);
  assert.deepEqual(conjunctionSlips('madera y hierro, nieve y hielo'), []);
  assert.deepEqual(conjunctionSlips('padres e hijos, siete u ocho, hoy iremos'), []);
});

test('the conjunction check leaves accepted forms alone and reads numbers and attributes', () => {
  assert.deepEqual(conjunctionSlips('un catión y ion, diptongo y hiato, alfa y iota'), [], 'i before a vowel is never flagged');
  assert.deepEqual(conjunctionSlips('7 o 8, 70 o 80, 10 o 11'), ['o 8', 'o 80', 'o 11']);
  assert.deepEqual(conjunctionSlips('7 u 8, 10 u 11, 100 o 110, 2 o 3, 20 o 18'), []);
  assert.deepEqual(conjunctionSlips('<meta name="description" content="Rueda y inicio"><p>Hola</p>'), ['y inicio']);
  assert.deepEqual(conjunctionSlips('<a href="#" aria-label="Abrir y ir">x</a>'), ['y ir']);
  assert.deepEqual(conjunctionSlips('<script>var a = b || y; y inicio()</script><style>.o ocho{}</style><p>Hola</p>'), [], 'code is not prose');
  assert.deepEqual(conjunctionSlips('<a href="y idea.html">Hola</a>'), [], 'an address is not read aloud');
  // Known limits, pinned so a change to them is a decision:
  assert.deepEqual(conjunctionSlips('agua y ice'), ['y ice'], 'a lowercase English /ai/ word is flagged');
  assert.deepEqual(conjunctionSlips('Y Italia también. O ocho.'), [], 'a sentence-opening capital is not looked at');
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

/** This site's pages that exist only in English, as the Spanish page links to them. The wheel itself
 *  ("../") is not here: the page says in a sentence that the app is in English. Other sites are out of scope.
 *  The list is kept by hand: the checks do not open a target to read its language. They see only
 *  double-quoted, relative addresses, so the same page linked as "/kurukuru/" or by its full
 *  address goes unexamined. */
const ENGLISH_PAGES = /^\.\.\/(?:about|kurukuru)\//;

/** Links to this site's English pages that lack hreflang="en". */
function unmarkedEnglishLinks(html) {
  return [...html.matchAll(/<a\b[^>]*>/g)].map(match => match[0])
    .filter(tag => ENGLISH_PAGES.test(tag.match(/href="([^"]*)"/)?.[1] ?? '') && !/hreflang="en"/.test(tag));
}

/** Links marked hreflang="en" that never tell the reader, in words, that the page is in English.
 *  It looks for the phrase, not its meaning: "no está en inglés" would count as the notice, and a
 *  link whose own text is marked lang="en" is taken to speak for itself whatever it says. */
function unannouncedEnglishLinks(html) {
  return [...html.matchAll(/<a\b([^>]*)>(.*?)<\/a>(?=(.{0,24}))/gs)]
    .filter(([, attrs]) => /hreflang="en"/.test(attrs))
    .filter(([, attrs, text, after]) => !(
      /(?<!href)lang="en"/.test(attrs)                         // text that is itself English, like the "English" switch
      || /\ben inglés\b/.test(text) || /aria-label="[^"]*\ben inglés\b[^"]*"/.test(attrs)
      || /^\s*\((?:página )?en inglés\)/.test(after)))
    .map(([whole]) => whole);
}

test('the English-link checks catch what they claim to', () => {
  assert.deepEqual(unmarkedEnglishLinks('<a href="../kurukuru/">App</a> <a href="../about/">English</a> <a href="../">Rueda</a>'),
    ['<a href="../kurukuru/">', '<a href="../about/">']);
  assert.deepEqual(unmarkedEnglishLinks('<a href="../kurukuru/privacy/" hreflang="en">x</a> <a class="a" href="../" data-x>y</a>'), []);
  const silent = '<a href="../kurukuru/" hreflang="en">Kurukuru</a>, con widgets';
  assert.deepEqual(unannouncedEnglishLinks(silent), ['<a href="../kurukuru/" hreflang="en">Kurukuru</a>']);
  assert.equal(unannouncedEnglishLinks('<a href="../kurukuru/" hreflang="en">Kurukuru, sin inglés alguno</a>').length, 1, 'the word alone is not the notice');
  assert.equal(unannouncedEnglishLinks('<a href="../kurukuru/" hreflang="en">Kurukuru</a> es genial (en inglés)').length, 1, 'a notice far from the link does not count');
  assert.deepEqual(unannouncedEnglishLinks('<a href="../kurukuru/" hreflang="en">Kurukuru</a> (página en inglés), con'), []);
  assert.deepEqual(unannouncedEnglishLinks('<a href="../kurukuru/" hreflang="en">Kurukuru (en inglés)</a>'), []);
  assert.deepEqual(unannouncedEnglishLinks('<a href="../kurukuru/" hreflang="en" aria-label="App (página en inglés)">App</a>'), []);
  assert.deepEqual(unannouncedEnglishLinks('<a href="../about/" hreflang="en" lang="en">English</a>'), []);
});

test('a link from the Spanish page to one of this site\'s English pages is marked and says so', () => {
  assert.deepEqual(unmarkedEnglishLinks(es), []);
  assert.deepEqual(unannouncedEnglishLinks(es), []);
  // Anchors only: the <link rel="alternate" hreflang="en"> in the head is not a link a reader follows.
  const marked = (html) => count(html, /<a\b[^>]*\bhreflang="en"/g);
  assert.equal(marked('<link rel="alternate" hreflang="en" href="x"><a href="../about/" hreflang="en" lang="en">English</a>'), 1);
  assert.equal(marked(es), 5, 'three Kurukuru links, the privacy link and the language switch');
  // A label that replaces the visible text still starts with it.
  for (const [, label, text] of es.matchAll(/<a\b[^>]*aria-label="([^"]+)"[^>]*>([^<]+)<\/a>/g)) assert.ok(label.startsWith(text), `${label} / ${text}`);
  assert.doesNotMatch(es, /aria-label="[^"]*\b(?:home|pages)\b/i, 'labels on the Spanish page are in Spanish');
});

test('both pages offer the same ways out', () => {
  const footer = (html) => html.slice(html.indexOf('<footer'), html.indexOf('</footer>'));
  const targets = (html, own) => [...footer(html).matchAll(/<a href="([^"]+)"/g)].map(match => match[1]).filter(href => href !== own).sort();
  assert.deepEqual(targets(es, '../about/'), targets(en, '../es/'));
});
